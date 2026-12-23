const mongoose = require('mongoose');

const taskCycleSchema = new mongoose.Schema(
  {
    cycleId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    task: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      required: true,
      index: true,
    },
    taskId: {
      type: String,
      required: true,
      index: true,
    },
    cycleNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    cycleStart: {
      type: Date,
      required: true,
    },
    dueDate: {
      type: Date,
      required: true,
      index: true,
    },
    dueTime: {
      type: String,
      default: '18:00',
    },
    status: {
      type: String,
      enum: ['upcoming', 'pending', 'completed', 'overdue', 'escalated', 'cancelled'],
      default: 'pending',
      index: true,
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
    completedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    ticketId: {
      type: String,
      trim: true,
      default: '',
    },
    proofReference: {
      type: String,
      trim: true,
      default: '',
    },
    proofVerificationMethod: {
      type: String,
      enum: ['none', 'ticket_format_validated', 'employee_confirmed', 'whatsapp_mcp_verified'],
      default: 'none',
    },
    employeeComments: {
      type: String,
      trim: true,
      default: '',
    },
    nextCycleId: {
      type: String,
      default: '',
    },
    overdueSince: {
      type: Date,
      default: null,
    },
    lastNotificationAt: {
      type: Date,
      default: null,
    },
    managerAcknowledged: {
      type: Boolean,
      default: false,
    },
    managerAcknowledgedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    managerAcknowledgedAt: {
      type: Date,
      default: null,
    },
    managerComments: {
      type: String,
      default: '',
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    followupNote: {
      type: String,
      default: '',
    },
    calendarEventIds: {
      employeeReminderEventId: { type: String, default: '' },
      deadlineEventId: { type: String, default: '' },
      managerFollowupEventId: { type: String, default: '' },
      leadershipEscalationEventId: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

// Prevent duplicate cycle numbers for the same task
taskCycleSchema.index({ task: 1, cycleNumber: 1 }, { unique: true });

module.exports = mongoose.model('TaskCycle', taskCycleSchema);
