const { google } = require('googleapis');
const config = require('../../config/env');
const IntegrationConfig = require('../../models/IntegrationConfig');
const SynchronizationRecord = require('../../models/SynchronizationRecord');
const Task = require('../../models/Task');
const TaskCycle = require('../../models/TaskCycle');
const User = require('../../models/User');
const Notification = require('../../models/Notification');
const Escalation = require('../../models/Escalation');
const AuditLog = require('../../models/AuditLog');
const { generateId } = require('../../utils/idGenerator');
const { formatDateInTZ } = require('../../utils/dateUtils');

const SHEET_HEADERS = {
  Task_Master: [
    'Task_ID',
    'Task_Name',
    'Description',
    'Assigned_Employee_ID',
    'Employee_Name',
    'Frequency_Days',
    'Recurrence_Type',
    'Initial_Due_Date',
    'Due_Time',
    'Proof_Type',
    'Priority',
    'Active_Status',
    'Manager_ID',
  ],
  Task_Cycles: [
    'Cycle_ID',
    'Task_ID',
    'Cycle_Number',
    'Cycle_Start',
    'Due_Date',
    'Due_Time',
    'Status',
    'Completed_By',
    'Completed_At',
    'Ticket_ID',
    'Proof_Reference',
    'Employee_Comments',
    'Next_Cycle_ID',
  ],
  Employees: [
    'Employee_ID',
    'Name',
    'Email',
    'Phone',
    'Role',
    'Manager_ID',
    'Active_Status',
  ],
  Alert_Log: [
    'Alert_ID',
    'Cycle_ID',
    'Alert_Type',
    'Recipient',
    'Channel',
    'Sent_At',
    'Delivery_Status',
    'Idempotency_Key',
    'Acknowledgement_Status',
  ],
  Escalation_Log: [
    'Escalation_ID',
    'Cycle_ID',
    'Employee_ID',
    'Manager_ID',
    'Leadership_Recipient',
    'Escalation_Stage',
    'Escalation_Date',
    'Manager_Acknowledged',
    'Resolution_Status',
    'Resolved_At',
  ],
  Audit_Log: [
    'Event_ID',
    'User_ID',
    'Action',
    'Entity_Type',
    'Entity_ID',
    'Timestamp',
    'Previous_Value',
    'New_Value',
  ],
};

class GoogleSheetsService {
  async getSettings() {
    let settings = await IntegrationConfig.findOne({ key: 'global_settings' });
    if (!settings) {
      settings = await IntegrationConfig.create({ key: 'global_settings' });
    }
    return settings;
  }

  getAuthClient() {
    if (!config.google.serviceAccountEmail || !config.google.serviceAccountPrivateKey) {
      return null;
    }
    return new google.auth.JWT({
      email: config.google.serviceAccountEmail,
      key: config.google.serviceAccountPrivateKey,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
  }

  async getConnectionStatus() {
    const settings = await this.getSettings();
    const spreadsheetId = settings.googleSheets?.spreadsheetId || config.google.spreadsheetId;
    const hasCreds = Boolean(config.google.serviceAccountEmail && config.google.serviceAccountPrivateKey);
    const pendingSyncCount = await SynchronizationRecord.countDocuments({
      targetSystem: 'google_sheets',
      status: { $in: ['pending', 'failed'] },
    });

    return {
      configured: Boolean(hasCreds && spreadsheetId),
      hasServiceAccountCredentials: hasCreds,
      spreadsheetId: spreadsheetId || '',
      lastSyncAt: settings.googleSheets?.lastSyncAt || null,
      lastSyncStatus: hasCreds && spreadsheetId ? settings.googleSheets?.lastSyncStatus || 'ready' : 'not_configured',
      lastSyncError: settings.googleSheets?.lastSyncError || '',
      pendingSyncCount,
      tabs: Object.keys(SHEET_HEADERS),
    };
  }

  async ensureTabsAndHeaders(sheets, spreadsheetId) {
    const meta = await sheets.spreadsheets.get({ spreadsheetId });
    const existingTitles = new Set((meta.data.sheets || []).map((s) => s.properties.title));
    const requests = [];

    for (const title of Object.keys(SHEET_HEADERS)) {
      if (!existingTitles.has(title)) {
        requests.push({ addSheet: { properties: { title } } });
      }
    }

    if (requests.length > 0) {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: { requests },
      });
    }

    for (const [title, headers] of Object.entries(SHEET_HEADERS)) {
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `${title}!A1`,
        valueInputOption: 'RAW',
        requestBody: { values: [headers] },
      });
    }
  }

  async recordSyncAttempt({ sheetName, entityType, entityId, operation = 'upsert', status, errorDetail = '', payload = {} }) {
    return SynchronizationRecord.create({
      syncId: generateId('SYNC'),
      targetSystem: 'google_sheets',
      sheetName,
      entityType,
      entityId,
      operation,
      status,
      lastAttemptAt: new Date(),
      syncedAt: status === 'synced' ? new Date() : null,
      payload,
      errorDetail,
    });
  }

  async syncAllToSheets() {
    const settings = await this.getSettings();
    const spreadsheetId = settings.googleSheets?.spreadsheetId || config.google.spreadsheetId;
    const auth = this.getAuthClient();

    if (!auth || !spreadsheetId) {
      await this.recordSyncAttempt({
        sheetName: 'ALL',
        entityType: 'FullSync',
        entityId: 'ALL',
        operation: 'full_sync',
        status: 'not_configured',
        errorDetail: 'Google Sheets service account credentials or Spreadsheet ID not configured',
      });
      await IntegrationConfig.updateOne(
        { key: 'global_settings' },
        {
          $set: {
            'googleSheets.lastSyncStatus': 'not_configured',
            'googleSheets.lastSyncError': 'Missing GOOGLE_SERVICE_ACCOUNT_EMAIL/PRIVATE_KEY or GOOGLE_SHEETS_SPREADSHEET_ID',
          },
        }
      );
      return {
        ok: false,
        status: 'not_configured',
        message: 'Google Sheets is not configured. Add service account credentials and Spreadsheet ID.',
      };
    }

    try {
      const sheets = google.sheets({ version: 'v4', auth });
      await this.ensureTabsAndHeaders(sheets, spreadsheetId);

      const [tasks, cycles, users, alerts, escalations, audits] = await Promise.all([
        Task.find().populate('assignedEmployee manager').lean(),
        TaskCycle.find().populate('completedBy').lean(),
        User.find().populate('manager').lean(),
        Notification.find().sort({ sentAt: -1 }).limit(500).lean(),
        Escalation.find().populate('employee manager leadershipRecipients').lean(),
        AuditLog.find().sort({ timestamp: -1 }).limit(500).lean(),
      ]);

      const tabRows = {
        Task_Master: tasks.map((t) => [
          t.taskId,
          t.taskName,
          t.description || '',
          t.assignedEmployee?.employeeId || '',
          t.assignedEmployee?.name || '',
          t.frequencyDays,
          t.recurrenceAnchor,
          formatDateInTZ(t.initialDueDate),
          t.dueTime,
          t.proofType,
          t.priority,
          t.activeStatus ? 'ACTIVE' : 'INACTIVE',
          t.manager?.employeeId || '',
        ]),
        Task_Cycles: cycles.map((c) => [
          c.cycleId,
          c.taskId,
          c.cycleNumber,
          formatDateInTZ(c.cycleStart),
          formatDateInTZ(c.dueDate),
          c.dueTime,
          c.status.toUpperCase(),
          c.completedBy?.employeeId || '',
          c.completedAt ? new Date(c.completedAt).toISOString() : '',
          c.ticketId || '',
          c.proofReference || '',
          c.employeeComments || '',
          c.nextCycleId || '',
        ]),
        Employees: users.map((u) => [
          u.employeeId,
          u.name,
          u.email,
          u.phone || '',
          u.role,
          u.manager?.employeeId || '',
          u.activeStatus ? 'ACTIVE' : 'INACTIVE',
        ]),
        Alert_Log: alerts.map((a) => [
          a.alertId,
          a.cycleId,
          a.alertType,
          a.recipientAddress || a.recipientName || '',
          a.channel,
          a.sentAt ? new Date(a.sentAt).toISOString() : '',
          a.deliveryStatus,
          a.idempotencyKey,
          a.acknowledgementStatus,
        ]),
        Escalation_Log: escalations.map((e) => [
          e.escalationId,
          e.cycleId,
          e.employee?.employeeId || '',
          e.manager?.employeeId || '',
          (e.leadershipRecipients || []).map((l) => l.employeeId).join(', '),
          e.escalationStage,
          e.escalationDate ? new Date(e.escalationDate).toISOString() : '',
          e.managerAcknowledged ? 'YES' : 'NO',
          e.resolutionStatus,
          e.resolvedAt ? new Date(e.resolvedAt).toISOString() : '',
        ]),
        Audit_Log: audits.map((l) => [
          l.eventId,
          l.userId,
          l.action,
          l.entityType,
          l.entityId,
          l.timestamp ? new Date(l.timestamp).toISOString() : '',
          l.previousValue ? JSON.stringify(l.previousValue) : '',
          l.newValue ? JSON.stringify(l.newValue) : '',
        ]),
      };

      for (const [title, rows] of Object.entries(tabRows)) {
        await sheets.spreadsheets.values.clear({
          spreadsheetId,
          range: `${title}!A2:Z10000`,
        });
        if (rows.length > 0) {
          await sheets.spreadsheets.values.update({
            spreadsheetId,
            range: `${title}!A2`,
            valueInputOption: 'RAW',
            requestBody: { values: rows },
          });
        }
      }

      await SynchronizationRecord.updateMany(
        { targetSystem: 'google_sheets', status: { $in: ['pending', 'failed'] } },
        { $set: { status: 'synced', syncedAt: new Date(), errorDetail: '' } }
      );

      await this.recordSyncAttempt({
        sheetName: 'ALL',
        entityType: 'FullSync',
        entityId: 'ALL',
        operation: 'full_sync',
        status: 'synced',
      });

      await IntegrationConfig.updateOne(
        { key: 'global_settings' },
        {
          $set: {
            'googleSheets.enabled': true,
            'googleSheets.lastSyncAt': new Date(),
            'googleSheets.lastSyncStatus': 'synced',
            'googleSheets.lastSyncError': '',
            'googleSheets.pendingSyncCount': 0,
          },
        }
      );

      return {
        ok: true,
        status: 'synced',
        counts: {
          tasks: tasks.length,
          cycles: cycles.length,
          employees: users.length,
          alerts: alerts.length,
          escalations: escalations.length,
          audits: audits.length,
        },
      };
    } catch (err) {
      await this.recordSyncAttempt({
        sheetName: 'ALL',
        entityType: 'FullSync',
        entityId: 'ALL',
        operation: 'full_sync',
        status: 'failed',
        errorDetail: err.message,
      });
      await IntegrationConfig.updateOne(
        { key: 'global_settings' },
        {
          $set: {
            'googleSheets.lastSyncStatus': 'failed',
            'googleSheets.lastSyncError': err.message,
          },
        }
      );
      return { ok: false, status: 'failed', error: err.message };
    }
  }

  /**
   * Queue an incremental sync (attempts live sync if configured, else marks pending for reconciliation).
   */
  async syncEntity(sheetName, entityType, entityId, payload = {}) {
    const status = await this.getConnectionStatus();
    if (!status.configured) {
      await this.recordSyncAttempt({
        sheetName,
        entityType,
        entityId,
        operation: 'upsert',
        status: 'pending',
        payload,
        errorDetail: 'Queued locally: Google Sheets credentials not configured',
      });
      return { ok: false, status: 'pending_not_configured' };
    }
    return this.syncAllToSheets();
  }
}

module.exports = {
  sheetsService: new GoogleSheetsService(),
  SHEET_HEADERS,
};
