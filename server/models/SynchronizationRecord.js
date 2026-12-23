const mongoose = require('mongoose');

const synchronizationRecordSchema = new mongoose.Schema(
  {
    syncId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    targetSystem: {
      type: String,
      enum: ['google_sheets', 'google_calendar_mcp', 'whatsapp_mcp'],
      required: true,
      index: true,
    },
    sheetName: {
      type: String,
      default: '',
    },
    entityType: {
      type: String,
      required: true,
    },
    entityId: {
      type: String,
      required: true,
      index: true,
    },
    operation: {
      type: String,
      enum: ['upsert', 'create', 'update', 'delete', 'full_sync'],
      default: 'upsert',
    },
    status: {
      type: String,
      enum: ['pending', 'synced', 'failed', 'not_configured'],
      default: 'pending',
      index: true,
    },
    retryCount: {
      type: Number,
      default: 0,
    },
    lastAttemptAt: {
      type: Date,
      default: Date.now,
    },
    syncedAt: {
      type: Date,
      default: null,
    },
    payload: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    errorDetail: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SynchronizationRecord', synchronizationRecordSchema);
