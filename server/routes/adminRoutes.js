const express = require('express');
const User = require('../models/User');
const IntegrationConfig = require('../models/IntegrationConfig');
const AuditLog = require('../models/AuditLog');
const JobExecution = require('../models/JobExecution');
const TaskCycle = require('../models/TaskCycle');
const { requireAuth, requireRole } = require('../middleware/auth');
const { generateId } = require('../utils/idGenerator');
const { recordAudit } = require('../services/auditService');
const { sheetsService } = require('../services/googleSheets/sheetsService');
const calendarService = require('../services/calendar/calendarService');
const whatsappService = require('../services/whatsapp/whatsappService');
const emailService = require('../services/email/emailService');
const opsScheduler = require('../schedulers/opsScheduler');
const config = require('../config/env');

const router = express.Router();
router.use(requireAuth);

router.get('/users', requireRole('admin', 'manager', 'leadership'), async (_req, res, next) => {
  try {
    const users = await User.find().populate('manager', 'employeeId name').sort({ employeeId: 1 }).lean();
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

router.post('/users', requireRole('admin'), async (req, res, next) => {
  try {
    const { name, email, phone, password, role, managerId, department, designation } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'name, email, and password are required' });
    }
    const passwordHash = await User.hashPassword(password);
    const user = await User.create({
      employeeId: generateId('EMP'),
      name,
      email: email.toLowerCase().trim(),
      phone: phone || '',
      passwordHash,
      role: role || 'employee',
      manager: managerId || null,
      department: department || 'Operations',
      designation: designation || 'Operations Specialist',
    });

    await recordAudit({
      user: req.user,
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: user.employeeId,
      newValue: { name: user.name, role: user.role },
    });

    const out = user.toObject();
    delete out.passwordHash;
    res.status(201).json({ user: out });
  } catch (err) {
    next(err);
  }
});

router.patch('/users/:id', requireRole('admin'), async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const updatable = ['name', 'phone', 'role', 'manager', 'department', 'designation', 'activeStatus'];
    for (const k of updatable) {
      if (req.body[k] !== undefined) user[k] = req.body[k];
    }
    await user.save();

    await recordAudit({
      user: req.user,
      action: 'USER_UPDATED',
      entityType: 'User',
      entityId: user.employeeId,
    });
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

router.get('/settings', requireRole('admin', 'manager', 'leadership'), async (_req, res, next) => {
  try {
    let settings = await IntegrationConfig.findOne({ key: 'global_settings' });
    if (!settings) settings = await IntegrationConfig.create({ key: 'global_settings' });
    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

router.put('/settings', requireRole('admin'), async (req, res, next) => {
  try {
    let settings = await IntegrationConfig.findOne({ key: 'global_settings' });
    if (!settings) settings = await IntegrationConfig.create({ key: 'global_settings' });

    const allowed = [
      'timezone',
      'workingDays',
      'holidays',
      'slaDefaults',
      'simulationMode',
      'aiAgent',
      'googleSheets',
      'googleCalendarMcp',
      'whatsappMcp',
      'emailNotifications',
    ];
    for (const k of allowed) {
      if (req.body[k] !== undefined) {
        settings[k] = req.body[k];
      }
    }
    await settings.save();

    await recordAudit({
      user: req.user,
      action: 'SETTINGS_UPDATED',
      entityType: 'IntegrationConfig',
      entityId: 'global_settings',
    });

    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

router.get('/integrations/status', async (_req, res, next) => {
  try {
    const [sheets, calendar, whatsapp, upcomingCycles] = await Promise.all([
      sheetsService.getConnectionStatus(),
      calendarService.getStatus(),
      whatsappService.getStatus(),
      TaskCycle.find({ status: { $in: ['pending', 'overdue', 'escalated'] } })
        .populate('task', 'taskId taskName')
        .sort({ dueDate: 1 })
        .limit(10)
        .lean(),
    ]);

    const email = emailService.getStatus();
    const settings = await IntegrationConfig.findOne({ key: 'global_settings' });
    const ai = {
      provider: settings?.aiAgent?.provider || config.ai.provider,
      model: settings?.aiAgent?.model || config.ai.model,
      llmConnected: Boolean(
        (settings?.aiAgent?.provider === 'gemini' || config.ai.provider === 'gemini') &&
          config.ai.geminiApiKey
      ),
      mode: config.ai.geminiApiKey ? 'gemini-llm' : 'live-tool-router',
    };

    res.json({
      sheets,
      calendar,
      whatsapp,
      email,
      ai,
      upcomingCalendarReminders: upcomingCycles.map((c) => ({
        cycleId: c.cycleId,
        taskName: c.task?.taskName,
        dueDate: c.dueDate,
        dueTime: c.dueTime,
        calendarEventIds: c.calendarEventIds,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/integrations/sheets/sync', requireRole('admin', 'manager'), async (req, res, next) => {
  try {
    const result = await sheetsService.syncAllToSheets();
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/integrations/calendar/sync', requireRole('admin', 'manager'), async (req, res, next) => {
  try {
    const cycles = await TaskCycle.find({ status: { $in: ['pending', 'overdue', 'escalated'] } }).populate('task');
    const results = [];
    for (const c of cycles) {
      if (c.task) {
        const r = await calendarService.syncCycleReminders(c, c.task);
        results.push({ cycleId: c.cycleId, results: r });
      }
    }
    res.json({ syncedCycles: results.length, results });
  } catch (err) {
    next(err);
  }
});

router.post('/scheduler/run', requireRole('admin', 'manager'), async (req, res, next) => {
  try {
    const now = req.body.simulatedNow ? new Date(req.body.simulatedNow) : new Date();
    const summary = await opsScheduler.runAllNow(req.body.simulatedNow ? 'simulation' : 'manual', now);
    res.json({ ok: true, executedAt: now, summary });
  } catch (err) {
    next(err);
  }
});

router.get('/audit-logs', requireRole('admin', 'manager', 'leadership'), async (req, res, next) => {
  try {
    const logs = await AuditLog.find().sort({ timestamp: -1 }).limit(150).lean();
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

router.get('/jobs', requireRole('admin', 'manager'), async (_req, res, next) => {
  try {
    const jobs = await JobExecution.find().sort({ startedAt: -1 }).limit(50).lean();
    res.json({ jobs });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
