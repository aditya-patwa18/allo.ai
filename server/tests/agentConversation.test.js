const { it } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const AgentConversation = require('../models/AgentConversation');

it('does not create a pending action for ordinary assistant messages', () => {
  const conversation = new AgentConversation({
    conversationId: 'CONV-TEST',
    user: new mongoose.Types.ObjectId(),
    messages: [
      { role: 'assistant', content: 'There are no overdue tasks.' },
      {
        role: 'assistant',
        content: 'Please confirm this change.',
        pendingAction: {
          actionId: 'ACT-TEST',
          toolName: 'update_task',
          args: { taskId: 'TASK-001' },
          description: 'Update task',
        },
      },
    ],
  });

  assert.equal(conversation.messages[0].pendingAction, null);
  assert.equal(conversation.messages[1].pendingAction.actionId, 'ACT-TEST');
});
