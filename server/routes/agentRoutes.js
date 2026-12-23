const express = require('express');
const AgentConversation = require('../models/AgentConversation');
const aiAgentService = require('../services/aiAgent/aiAgentService');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/conversations', async (req, res, next) => {
  try {
    const conversations = await AgentConversation.find({ user: req.user._id })
      .sort({ updatedAt: -1 })
      .limit(20)
      .lean();
    res.json({ conversations });
  } catch (err) {
    next(err);
  }
});

router.post('/chat', async (req, res, next) => {
  try {
    const { conversationId, message } = req.body;
    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'message is required' });
    }
    const result = await aiAgentService.chat({
      user: req.user,
      conversationId,
      message: message.trim(),
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/confirm', async (req, res, next) => {
  try {
    const { conversationId, actionId, approve } = req.body;
    if (!conversationId || !actionId) {
      return res.status(400).json({ error: 'conversationId and actionId are required' });
    }
    const result = await aiAgentService.confirmAction({
      user: req.user,
      conversationId,
      actionId,
      approve: Boolean(approve),
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
