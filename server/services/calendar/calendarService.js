const { google } = require('googleapis');
const config = require('../../config/env');
const mcpClientManager = require('../../mcp/mcpClientManager');
const IntegrationConfig = require('../../models/IntegrationConfig');
const SynchronizationRecord = require('../../models/SynchronizationRecord');
const TaskCycle = require('../../models/TaskCycle');
const { generateId } = require('../../utils/idGenerator');
const { addDays, formatDateInTZ } = require('../../utils/dateUtils');

class CalendarService {
  async initMcp() {
    if (config.mcp.calendar.enabled) {
      return mcpClientManager.connect('google-calendar', config.mcp.calendar);
    }
    return mcpClientManager.getStatus('google-calendar');
  }

  getGoogleCalendarClient() {
    if (!config.google.serviceAccountEmail || !config.google.serviceAccountPrivateKey) {
      return null;
    }
    const auth = new google.auth.JWT({
      email: config.google.serviceAccountEmail,
      key: config.google.serviceAccountPrivateKey,
      scopes: ['https://www.googleapis.com/auth/calendar'],
    });
    return google.calendar({ version: 'v3', auth });
  }

  async getStatus() {
    const mcpStatus = mcpClientManager.getStatus('google-calendar');
    const settings = await IntegrationConfig.findOne({ key: 'global_settings' });
    const hasServiceAccount = Boolean(
      config.google.serviceAccountEmail && config.google.serviceAccountPrivateKey
    );
    const failedEventsCount = await SynchronizationRecord.countDocuments({
      targetSystem: 'google_calendar_mcp',
      status: 'failed',
    });

    const connected = mcpStatus.connected || hasServiceAccount;
    return {
      connected,
      connectionStatus: mcpStatus.connected
        ? 'mcp_connected'
        : hasServiceAccount
          ? 'api_connected'
          : 'not_configured',
      connectedAccount:
        settings?.googleCalendarMcp?.connectedAccount ||
        config.google.serviceAccountEmail ||
        '',
      calendarId: (settings?.googleCalendarMcp?.calendarId && settings.googleCalendarMcp.calendarId !== 'primary'
        ? settings.googleCalendarMcp.calendarId
        : null) || config.google.calendarId || 'primary',
      lastSyncAt: settings?.googleCalendarMcp?.lastSyncAt || null,
      failedEventsCount,
      mcpTools: mcpStatus.tools || [],
      mcpError: mcpStatus.error || '',
    };
  }

  async createOrUpdateEvent({ eventId, summary, description, startDateTime, endDateTime, attendees = [] }) {
    const settings = await IntegrationConfig.findOne({ key: 'global_settings' });
    const dbCalId = settings?.googleCalendarMcp?.calendarId;
    const calendarId = (dbCalId && dbCalId !== 'primary' ? dbCalId : null) || config.google.calendarId || 'primary';
    const timeZone = settings?.timezone || config.timezone;

    // 1. Prefer Google Calendar MCP if connected
    const mcpStatus = mcpClientManager.getStatus('google-calendar');
    let mcpError = '';
    if (mcpStatus.connected) {
      const createTool = mcpStatus.tools.find((t) =>
        ['create-event', 'create_event', 'calendar_create_event'].includes(t.name)
      );
      const updateTool = mcpStatus.tools.find((t) =>
        ['update-event', 'update_event', 'calendar_update_event'].includes(t.name)
      );

      if (eventId && updateTool) {
        const resp = await mcpClientManager.callTool('google-calendar', updateTool.name, {
          calendarId,
          eventId,
          summary,
          description,
          start: startDateTime.toISOString(),
          end: endDateTime.toISOString(),
          timeZone,
        });
        if (resp.ok) {
          return { ok: true, provider: 'mcp', eventId };
        }
        mcpError = resp.error || resp.status || 'Calendar MCP could not update the event.';
      }

      if (!eventId && createTool) {
        const resp = await mcpClientManager.callTool('google-calendar', createTool.name, {
          calendarId,
          summary,
          description,
          start: startDateTime.toISOString(),
          end: endDateTime.toISOString(),
          timeZone,
          attendees,
        });
        if (resp.ok) {
          const newId = resp.result?.id || resp.result?.eventId || generateId('CAL');
          return { ok: true, provider: 'mcp', eventId: newId };
        }
        mcpError = resp.error || resp.status || 'Calendar MCP could not create the event.';
      }

      if ((!eventId && !createTool) || (eventId && !updateTool)) {
        mcpError = 'Calendar MCP is connected but does not provide the required event tool.';
      }
    }

    // 2. Fallback to Google Calendar API if service account is configured
    const cal = this.getGoogleCalendarClient();
    if (cal) {
      try {
        const resource = {
          summary,
          description,
          start: { dateTime: startDateTime.toISOString(), timeZone },
          end: { dateTime: endDateTime.toISOString(), timeZone },
        };
        if (eventId) {
          const updated = await cal.events.patch({ calendarId, eventId, resource });
          return { ok: true, provider: 'google_api', eventId: updated.data.id };
        }
        const created = await cal.events.insert({ calendarId, resource });
        return { ok: true, provider: 'google_api', eventId: created.data.id };
      } catch (err) {
        return { ok: false, status: 'failed', error: err.message };
      }
    }

    return {
      ok: false,
      status: mcpError ? 'failed' : 'not_configured',
      error: mcpError || 'Google Calendar MCP server and Google Service Account are not configured.',
    };
  }

  async cancelEvent(eventId) {
    if (!eventId) return { ok: true, skipped: true };
    const settings = await IntegrationConfig.findOne({ key: 'global_settings' });
    const dbCalId = settings?.googleCalendarMcp?.calendarId;
    const calendarId = (dbCalId && dbCalId !== 'primary' ? dbCalId : null) || config.google.calendarId || 'primary';

    const mcpStatus = mcpClientManager.getStatus('google-calendar');
    if (mcpStatus.connected) {
      const delTool = mcpStatus.tools.find((t) =>
        ['delete-event', 'delete_event', 'calendar_delete_event'].includes(t.name)
      );
      if (delTool) {
        return mcpClientManager.callTool('google-calendar', delTool.name, { calendarId, eventId });
      }
    }

    const cal = this.getGoogleCalendarClient();
    if (cal) {
      try {
        await cal.events.delete({ calendarId, eventId });
        return { ok: true, provider: 'google_api' };
      } catch (err) {
        return { ok: false, status: 'failed', error: err.message };
      }
    }
    return { ok: false, status: 'not_configured', error: 'Calendar integration not configured' };
  }

  /**
   * Synchronize reminders for a given TaskCycle without creating duplicates.
   */
  async syncCycleReminders(cycleDoc, taskDoc) {
    const due = new Date(cycleDoc.dueDate);
    const reminderHours = taskDoc.escalationConfig?.preDeadlineReminderHours ?? 24;
    const reminderStart = new Date(due.getTime() - reminderHours * 3600 * 1000);
    const reminderEnd = new Date(reminderStart.getTime() + 30 * 60 * 1000);
    const deadlineEnd = new Date(due.getTime() + 30 * 60 * 1000);

    const existing = cycleDoc.calendarEventIds || {};
    const updates = {};
    const results = [];

    // Pre-deadline employee reminder
    if (!existing.employeeReminderEventId) {
      const r1 = await this.createOrUpdateEvent({
        summary: `[Allo AI Reminder] ${taskDoc.taskName} (${cycleDoc.cycleId})`,
        description: `Upcoming operational task due on ${formatDateInTZ(due)} at ${cycleDoc.dueTime}.\nProof required: ${taskDoc.proofType}`,
        startDateTime: reminderStart,
        endDateTime: reminderEnd,
      });
      if (r1.ok) updates['calendarEventIds.employeeReminderEventId'] = r1.eventId;
      results.push({ type: 'employee_reminder', ...r1 });
    }

    // Deadline event
    if (!existing.deadlineEventId) {
      const r2 = await this.createOrUpdateEvent({
        summary: `[Allo AI Deadline] ${taskDoc.taskName} (${cycleDoc.cycleId})`,
        description: `Task deadline for ${taskDoc.taskName}.\nCycle: ${cycleDoc.cycleId}`,
        startDateTime: due,
        endDateTime: deadlineEnd,
      });
      if (r2.ok) updates['calendarEventIds.deadlineEventId'] = r2.eventId;
      results.push({ type: 'deadline', ...r2 });
    }

    if (Object.keys(updates).length > 0) {
      await TaskCycle.updateOne({ _id: cycleDoc._id }, { $set: updates });
      await IntegrationConfig.updateOne(
        { key: 'global_settings' },
        { $set: { 'googleCalendarMcp.lastSyncAt': new Date() } }
      );
    }

    return results;
  }

  async createOverdueManagerReminder(cycleDoc, taskDoc) {
    if (cycleDoc.calendarEventIds?.managerFollowupEventId) {
      return { ok: true, skipped: true, eventId: cycleDoc.calendarEventIds.managerFollowupEventId };
    }
    const start = addDays(new Date(), 0);
    const end = new Date(start.getTime() + 30 * 60 * 1000);
    const res = await this.createOrUpdateEvent({
      summary: `[Manager Follow-up] Overdue: ${taskDoc.taskName} (${cycleDoc.cycleId})`,
      description: `Task ${taskDoc.taskName} is overdue. Please review and acknowledge in Allo AI.`,
      startDateTime: start,
      endDateTime: end,
    });
    if (res.ok) {
      await TaskCycle.updateOne(
        { _id: cycleDoc._id },
        { $set: { 'calendarEventIds.managerFollowupEventId': res.eventId } }
      );
    }
    return res;
  }

  async createLeadershipEscalationReminder(cycleDoc, taskDoc) {
    if (cycleDoc.calendarEventIds?.leadershipEscalationEventId) {
      return { ok: true, skipped: true, eventId: cycleDoc.calendarEventIds.leadershipEscalationEventId };
    }
    const start = new Date();
    const end = new Date(start.getTime() + 30 * 60 * 1000);
    const res = await this.createOrUpdateEvent({
      summary: `[Leadership Escalation] ${taskDoc.taskName} (${cycleDoc.cycleId})`,
      description: `Unresolved operational escalation requiring leadership review.`,
      startDateTime: start,
      endDateTime: end,
    });
    if (res.ok) {
      await TaskCycle.updateOne(
        { _id: cycleDoc._id },
        { $set: { 'calendarEventIds.leadershipEscalationEventId': res.eventId } }
      );
    }
    return res;
  }
}

module.exports = new CalendarService();
