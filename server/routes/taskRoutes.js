const express = require('express');
const Task = require('../models/Task');
const TaskCycle = require('../models/TaskCycle');
const User = require('../models/User');
const { requireAuth, requireRole } = require('../middleware/auth');
const taskEngine = require('../services/taskEngine/taskEngineService');
const { recordAudit } = require('../services/auditService');
const { formatDurationOverdue } = require('../utils/dateUtils');

const router = express.Router();

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const filter = {};
    if (req.user.role === 'employee') {
      filter.assignedEmployee = req.user._id;
    }
    const tasks = await Task.find(filter)
      .populate('assignedEmployee manager', 'employeeId name email phone role')
      .sort({ taskId: 1 })
      .lean();
    res.json({ tasks });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireRole('admin', 'manager'), async (req, res, next) => {
  try {
    const {
      taskName,
      description,
      assignedEmployeeId,
      managerId,
      frequencyType,
      frequencyDays,
      recurrenceAnchor,
      initialDueDate,
      dueTime,
      proofType,
      priority,
      escalationConfig,
    } = req.body;

    if (!taskName || !assignedEmployeeId || !frequencyDays) {
      return res.status(400).json({ error: 'taskName, assignedEmployeeId, and frequencyDays are required' });
    }

    const emp = await User.findById(assignedEmployeeId);
    if (!emp) return res.status(404).json({ error: 'Assigned employee not found' });

    const mgrId = managerId || emp.manager || req.user._id;
    const { task, cycle } = await taskEngine.createTaskWithInitialCycle(
      {
        taskName,
        description,
        assignedEmployee: emp._id,
        manager: mgrId,
        frequencyType: frequencyType || 'custom',
        frequencyDays: Number(frequencyDays),
        recurrenceAnchor,
        initialDueDate,
        dueTime,
        proofType,
        priority,
        escalationConfig,
      },
      req.user
    );

    res.status(201).json({ task, initialCycle: cycle });
  } catch (err) {
    next(err);
  }
});

router.patch('/:taskId', requireRole('admin'), async (req, res, next) => {
  try {
    const task = await Task.findOne({ taskId: req.params.taskId });
    if (!task) return res.status(404).json({ error: 'Task not found' });

    const prev = task.toObject();
    const updatable = [
      'taskName',
      'description',
      'assignedEmployee',
      'manager',
      'frequencyType',
      'frequencyDays',
      'recurrenceAnchor',
      'dueTime',
      'proofType',
      'priority',
      'activeStatus',
      'workingDays',
      'holidays',
      'escalationConfig',
    ];
    for (const key of updatable) {
      if (req.body[key] !== undefined) {
        task[key] = req.body[key];
      }
    }
    await task.save();

    await recordAudit({
      user: req.user,
      action: 'TASK_UPDATED',
      entityType: 'Task',
      entityId: task.taskId,
      previousValue: { activeStatus: prev.activeStatus, frequencyDays: prev.frequencyDays },
      newValue: { activeStatus: task.activeStatus, frequencyDays: task.frequencyDays },
    });

    res.json({ task });
  } catch (err) {
    next(err);
  }
});

router.get('/cycles', async (req, res, next) => {
  try {
    const filter = {};
    if (req.user.role === 'employee') {
      filter.assignedEmployee = req.user._id;
    } else if (req.query.employeeId) {
      filter.assignedEmployee = req.query.employeeId;
    }
    if (req.query.status) {
      filter.status = { $in: req.query.status.split(',') };
    }
    if (req.query.taskId) {
      filter.taskId = req.query.taskId;
    }

    const now = new Date();
    const cycles = await TaskCycle.find(filter)
      .populate('task', 'taskId taskName description frequencyType frequencyDays proofType priority activeStatus')
      .populate('assignedEmployee manager completedBy managerAcknowledgedBy', 'employeeId name email role')
      .sort({ dueDate: 1 })
      .lean();

    const enriched = cycles.map((c) => ({
      ...c,
      overdueDuration: ['overdue', 'escalated'].includes(c.status)
        ? formatDurationOverdue(c.overdueSince || c.dueDate, now)
        : null,
    }));

    res.json({ cycles: enriched });
  } catch (err) {
    next(err);
  }
});

router.post('/cycles/:cycleId/complete', async (req, res, next) => {
  try {
    const { ticketId, proofReference, employeeComments } = req.body;
    const result = await taskEngine.completeTaskCycle({
      cycleId: req.params.cycleId,
      actorUser: req.user,
      ticketId: ticketId || '',
      proofReference: proofReference || '',
      employeeComments: employeeComments || '',
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/cycles/:cycleId/review', requireRole('manager', 'admin'), async (req, res, next) => {
  try {
    const { managerComments, followupNote } = req.body;
    const cycle = await TaskCycle.findOneAndUpdate(
      { cycleId: req.params.cycleId },
      {
        $set: {
          reviewedBy: req.user._id,
          reviewedAt: new Date(),
          ...(managerComments !== undefined ? { managerComments } : {}),
          ...(followupNote !== undefined ? { followupNote } : {}),
        },
      },
      { new: true }
    );
    if (!cycle) return res.status(404).json({ error: 'Cycle not found' });

    await recordAudit({
      user: req.user,
      action: 'CYCLE_REVIEWED',
      entityType: 'TaskCycle',
      entityId: cycle.cycleId,
      newValue: { managerComments, followupNote },
    });

    res.json({ cycle });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
