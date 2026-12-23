const mongoose = require('mongoose');

const pendingActionSchema = new mongoose.Schema(
  {
    actionId: String,
    toolName: String,
    args: mongoose.Schema.Types.Mixed,
    description: String,
    confirmed: { type: Boolean, default: false },
  },
  { _id: false }
);

const agentMessageSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      enum: ['user', 'assistant', 'system'],
      required: true,
    },
    content: {
      type: String,
      default: '',
    },
    toolCalls: [
      {
        toolName: String,
        args: mongoose.Schema.Types.Mixed,
        status: { type: String, enum: ['executed', 'failed', 'requires_confirmation'] },
        resultSummary: String,
        data: mongoose.Schema.Types.Mixed,
      },
    ],
    pendingAction: { type: pendingActionSchema, default: null },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const agentConversationSchema = new mongoose.Schema(
  {
    conversationId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      default: 'Operations Assistant Session',
    },
    messages: [agentMessageSchema],
  },
  { timestamps: true }
);

module.exports = mongoose.model('AgentConversation', agentConversationSchema);
