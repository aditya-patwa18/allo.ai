const mongoose = require('mongoose');

const taskSchema = new mongoose.Schema(
  {
    taskId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    taskName: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    assignedEmployee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    manager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    frequencyType: {
      type: String,
      enum: ['daily', 'weekly_7', 'biweekly_15', 'monthly_30', 'custom'],
      required: true,
    },
    frequencyDays: {
      type: Number,
      required: true,
      min: 1,
    },
    recurrenceAnchor: {
      type: String,
      enum: ['completion_date', 'schedule_date'],
      default: 'completion_date',
    },
    workingDays: {
      type: [Number], // 0 = Sun, 1 = Mon ... 6 = Sat
      default: [1, 2, 3, 4, 5, 6],
    },
    holidays: {
      type: [String], // YYYY-MM-DD
      default: [],
    },
    initialDueDate: {
      type: Date,
      required: true,
    },
    dueTime: {
      type: String,
      default: '18:00',
      match: /^\d{2}:\d{2}$/,
    },
    proofType: {
      type: String,
      enum: ['ticket_id', 'whatsapp_confirmation', 'comment_only'],
      default: 'ticket_id',
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium',
    },
    activeStatus: {
      type: Boolean,
      default: true,
      index: true,
    },
    escalationConfig: {
      managerAlertDelayMinutes: { type: Number, default: 0 },
      managerAckSlaMinutes: { type: Number, default: 240 }, // 4 business hours
      leadershipEscalationDelayMinutes: { type: Number, default: 1440 }, // 1 working day
      preDeadlineReminderHours: { type: Number, default: 24 },
      notifyChannels: {
        email: { type: Boolean, default: true },
        whatsapp: { type: Boolean, default: true },
        calendar: { type: Boolean, default: true },
      },
    },
    isDummy: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Task', taskSchema);
