const mongoose = require('mongoose');

const escalationSchema = new mongoose.Schema(
  {
    escalationId: {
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
    task: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      required: true,
    },
    taskId: {
      type: String,
      required: true,
    },
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    manager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    leadershipRecipients: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    escalationStage: {
      type: String,
      enum: ['stage_4_leadership_escalation', 'stage_5_resolved'],
      default: 'stage_4_leadership_escalation',
    },
    triggerReason: {
      type: String,
      enum: ['unresolved_after_sla', 'manager_ack_sla_breach', 'manual'],
      required: true,
    },
    escalationDate: {
      type: Date,
      default: Date.now,
    },
    firstOverdueAt: {
      type: Date,
      required: true,
    },
    managerAcknowledged: {
      type: Boolean,
      default: false,
    },
    managerAcknowledgedAt: {
      type: Date,
      default: null,
    },
    resolutionStatus: {
      type: String,
      enum: ['open', 'under_review', 'resolved'],
      default: 'open',
      index: true,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    leadershipComments: [
      {
        author: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        authorName: { type: String },
        text: { type: String, required: true },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    idempotencyKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Escalation', escalationSchema);
