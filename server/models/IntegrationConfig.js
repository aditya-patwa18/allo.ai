const mongoose = require('mongoose');

const integrationConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'global_settings',
      unique: true,
    },
    timezone: {
      type: String,
      default: 'Asia/Kolkata',
    },
    workingDays: {
      type: [Number], // 1..6 (Mon..Sat)
      default: [1, 2, 3, 4, 5, 6],
    },
    holidays: {
      type: [String], // YYYY-MM-DD
      default: [],
    },
    slaDefaults: {
      managerAlertDelayMinutes: { type: Number, default: 0 },
      managerAckSlaMinutes: { type: Number, default: 240 },
      leadershipEscalationDelayMinutes: { type: Number, default: 1440 },
      preDeadlineReminderHours: { type: Number, default: 24 },
    },
    simulationMode: {
      enabled: { type: Boolean, default: false },
      managerAckSlaMinutesOverride: { type: Number, default: 2 },
      leadershipEscalationDelayMinutesOverride: { type: Number, default: 5 },
    },
    aiAgent: {
      provider: { type: String, enum: ['gemini', 'openai', 'mock-fallback'], default: 'gemini' },
      model: { type: String, default: 'gemini-2.5-flash' },
      temperature: { type: Number, default: 0.2 },
    },
    googleSheets: {
      enabled: { type: Boolean, default: false },
      spreadsheetId: { type: String, default: '' },
      lastSyncAt: { type: Date, default: null },
      lastSyncStatus: { type: String, default: 'not_configured' },
      lastSyncError: { type: String, default: '' },
      pendingSyncCount: { type: Number, default: 0 },
    },
    googleCalendarMcp: {
      enabled: { type: Boolean, default: false },
      connectionStatus: { type: String, default: 'not_configured' },
      connectedAccount: { type: String, default: '' },
      calendarId: { type: String, default: '' },
      lastSyncAt: { type: Date, default: null },
      failedEventsCount: { type: Number, default: 0 },
    },
    whatsappMcp: {
      enabled: { type: Boolean, default: false },
      connectionStatus: { type: String, default: 'not_configured' },
      operationsGroupId: { type: String, default: '' },
      operationsGroupName: { type: String, default: 'Allo Daily Operations' },
      authorizedEmployeePhones: { type: [String], default: [] },
      managerPhone: { type: String, default: '' },
      leadershipPhones: { type: [String], default: [] },
      templates: {
        taskDue: { type: String, default: 'Reminder: Task "{{taskName}}" ({{cycleId}}) is due on {{dueDate}} at {{dueTime}}.' },
        taskOverdue: { type: String, default: 'OVERDUE: Task "{{taskName}}" assigned to {{employeeName}} was due on {{dueDate}}.' },
        managerAlert: { type: String, default: '[MANAGER ALERT] {{employeeName}} missed deadline for "{{taskName}}" ({{cycleId}}).' },
        leadershipEscalation: { type: String, default: '[ESCALATION] Unresolved task "{{taskName}}" ({{cycleId}}) escalated to Leadership.' },
      },
    },
    emailNotifications: {
      enabled: { type: Boolean, default: false },
      provider: { type: String, default: 'smtp' },
      fromAddress: { type: String, default: 'Allo AI Operations <ops@allo-innoware.example>' },
      connectionStatus: { type: String, default: 'not_configured' },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('IntegrationConfig', integrationConfigSchema);
