const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    alertId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    cycle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TaskCycle',
      required: true,
      index: true,
    },
    cycleId: {
      type: String,
      required: true,
      index: true,
    },
    taskId: {
      type: String,
      required: true,
      index: true,
    },
    alertType: {
      type: String,
      enum: [
        'employee_reminder',
        'employee_due',
        'employee_overdue',
        'manager_alert',
        'manager_followup',
        'leadership_escalation',
      ],
      required: true,
    },
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    recipientName: {
      type: String,
      default: '',
    },
    recipientAddress: {
      type: String,
      default: '',
    },
    channel: {
      type: String,
      enum: ['email', 'whatsapp', 'calendar', 'in_app'],
      required: true,
    },
    subject: {
      type: String,
      default: '',
    },
    message: {
      type: String,
      required: true,
    },
    sentAt: {
      type: Date,
      default: Date.now,
    },
    deliveryStatus: {
      type: String,
      enum: ['pending', 'sent', 'failed', 'not_configured'],
      default: 'pending',
    },
    externalMessageId: {
      type: String,
      default: '',
    },
    errorDetail: {
      type: String,
      default: '',
    },
    retryCount: {
      type: Number,
      default: 0,
    },
    idempotencyKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    acknowledgementStatus: {
      type: String,
      enum: ['not_required', 'pending', 'acknowledged'],
      default: 'not_required',
    },
    acknowledgedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    acknowledgedAt: {
      type: Date,
      default: null,
    },
    managerComments: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Notification', notificationSchema);
