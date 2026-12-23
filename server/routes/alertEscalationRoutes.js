const express = require('express');
const Notification = require('../models/Notification');
const Escalation = require('../models/Escalation');
const { requireAuth, requireRole } = require('../middleware/auth');
const { acknowledgeAlert } = require('../services/notification/notificationService');
const { recordAudit } = require('../services/auditService');
const { formatDurationOverdue } = require('../utils/dateUtils');

const router = express.Router();
router.use(requireAuth);

router.get('/alerts', requireRole('manager', 'admin', 'leadership'), async (req, res, next) => {
  try {
    const query = {};
    if (req.query.status) query.acknowledgementStatus = req.query.status;
    if (req.query.channel) query.channel = req.query.channel;

    const alerts = await Notification.find(query)
      .populate('recipient acknowledgedBy', 'employeeId name email role')
      .sort({ sentAt: -1 })
      .limit(200)
      .lean();
    res.json({ alerts });
  } catch (err) {
    next(err);
  }
});

router.post('/alerts/:alertId/acknowledge', requireRole('manager', 'admin'), async (req, res, next) => {
  try {
    const result = await acknowledgeAlert({
      alertId: req.params.alertId,
      managerUser: req.user,
      comments: req.body.comments || '',
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/alerts/cycles/:cycleId/acknowledge', requireRole('manager', 'admin'), async (req, res, next) => {
  try {
    const result = await acknowledgeAlert({
      cycleId: req.params.cycleId,
      managerUser: req.user,
      comments: req.body.comments || '',
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/escalations', requireRole('manager', 'admin', 'leadership'), async (req, res, next) => {
  try {
    const query = {};
    if (req.query.status) query.resolutionStatus = req.query.status;

    const now = new Date();
    const escalations = await Escalation.find(query)
      .populate('task', 'taskId taskName priority frequencyDays')
      .populate('employee manager resolvedBy', 'employeeId name email role')
      .populate('cycle', 'cycleId dueDate status completedAt')
      .sort({ escalationDate: -1 })
      .lean();

    const enriched = escalations.map((e) => ({
      ...e,
      timeSinceFirstOverdue: formatDurationOverdue(e.firstOverdueAt, e.resolvedAt || now),
    }));

    res.json({ escalations: enriched });
  } catch (err) {
    next(err);
  }
});

router.post('/escalations/:escalationId/comment', requireRole('leadership', 'manager', 'admin'), async (req, res, next) => {
  try {
    const { text } = req.body;
    if (!text || !text.trim()) {
      return res.status(400).json({ error: 'Comment text is required' });
    }
    const esc = await Escalation.findOne({ escalationId: req.params.escalationId });
    if (!esc) return res.status(404).json({ error: 'Escalation not found' });

    esc.leadershipComments.push({
      author: req.user._id,
      authorName: req.user.name,
      text: text.trim(),
      createdAt: new Date(),
    });
    await esc.save();

    await recordAudit({
      user: req.user,
      action: 'ESCALATION_COMMENT_ADDED',
      entityType: 'Escalation',
      entityId: esc.escalationId,
      newValue: { comment: text.trim() },
    });

    res.json({ escalation: esc });
  } catch (err) {
    next(err);
  }
});

router.patch('/escalations/:escalationId/status', requireRole('leadership', 'admin'), async (req, res, next) => {
  try {
    const { resolutionStatus } = req.body;
    if (!['open', 'under_review', 'resolved'].includes(resolutionStatus)) {
      return res.status(400).json({ error: 'Invalid resolutionStatus' });
    }
    const esc = await Escalation.findOne({ escalationId: req.params.escalationId });
    if (!esc) return res.status(404).json({ error: 'Escalation not found' });

    const prev = esc.resolutionStatus;
    esc.resolutionStatus = resolutionStatus;
    if (resolutionStatus === 'resolved') {
      esc.escalationStage = 'stage_5_resolved';
      esc.resolvedAt = new Date();
      esc.resolvedBy = req.user._id;
    }
    await esc.save();

    await recordAudit({
      user: req.user,
      action: 'ESCALATION_STATUS_UPDATED',
      entityType: 'Escalation',
      entityId: esc.escalationId,
      previousValue: { resolutionStatus: prev },
      newValue: { resolutionStatus },
    });

    res.json({ escalation: esc });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
