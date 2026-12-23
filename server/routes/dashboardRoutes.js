const express = require('express');
const Task = require('../models/Task');
const TaskCycle = require('../models/TaskCycle');
const Notification = require('../models/Notification');
const Escalation = require('../models/Escalation');
const AuditLog = require('../models/AuditLog');
const User = require('../models/User');
const { requireAuth, requireRole } = require('../middleware/auth');
const { formatDateInTZ } = require('../utils/dateUtils');

const router = express.Router();
router.use(requireAuth);

router.get('/overview', async (req, res, next) => {
  try {
    const isEmp = req.user.role === 'employee';
    const cycleFilter = isEmp ? { assignedEmployee: req.user._id } : {};
    const taskFilter = isEmp ? { assignedEmployee: req.user._id } : {};

    const [tasks, cycles, openEscalations, unackAlerts, recentAudits] = await Promise.all([
      Task.find(taskFilter).lean(),
      TaskCycle.find(cycleFilter)
        .populate('task', 'taskId taskName frequencyDays proofType priority')
        .populate('assignedEmployee', 'employeeId name')
        .lean(),
      Escalation.find({ resolutionStatus: { $ne: 'resolved' } })
        .populate('employee manager', 'employeeId name')
        .populate('task', 'taskId taskName')
        .lean(),
      Notification.countDocuments({ alertType: 'manager_alert', acknowledgementStatus: 'pending' }),
      AuditLog.find(isEmp ? { user: req.user._id } : {})
        .sort({ timestamp: -1 })
        .limit(12)
        .lean(),
    ]);

    const todayYmd = formatDateInTZ(new Date());
    const completed = cycles.filter((c) => c.status === 'completed').length;
    const pending = cycles.filter((c) => c.status === 'pending').length;
    const overdue = cycles.filter((c) => ['overdue', 'escalated'].includes(c.status)).length;
    const dueToday = cycles.filter(
      (c) => ['pending', 'overdue', 'escalated'].includes(c.status) && formatDateInTZ(c.dueDate) === todayYmd
    ).length;

    const statusDistribution = [
      { name: 'Completed', value: completed, color: '#10b981' },
      { name: 'Pending', value: pending, color: '#f59e0b' },
      { name: 'Overdue / Escalated', value: overdue, color: '#ef4444' },
    ];

    let employeePerformance = [];
    if (!isEmp) {
      const employees = await User.find({ role: 'employee', activeStatus: true }).lean();
      employeePerformance = employees.map((emp) => {
        const empCycles = cycles.filter((c) => String(c.assignedEmployee?._id) === String(emp._id));
        const empComp = empCycles.filter((c) => c.status === 'completed').length;
        const empPend = empCycles.filter((c) => c.status === 'pending').length;
        const empOver = empCycles.filter((c) => ['overdue', 'escalated'].includes(c.status)).length;
        return {
          _id: emp._id,
          employeeId: emp.employeeId,
          name: emp.name,
          total: empCycles.length,
          completed: empComp,
          pending: empPend,
          overdue: empOver,
          completionRate: empCycles.length ? Math.round((empComp / empCycles.length) * 100) : 0,
        };
      });
    }

    res.json({
      metrics: {
        totalTasks: tasks.length,
        totalCycles: cycles.length,
        completed,
        pending,
        overdue,
        dueToday,
        escalations: openEscalations.length,
        unacknowledgedAlerts: unackAlerts,
      },
      statusDistribution,
      employeePerformance,
      openEscalations,
      recentAudits,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/reports', requireRole('manager', 'admin', 'leadership'), async (req, res, next) => {
  try {
    const { employeeId, status, priority, from, to, format } = req.query;
    const cycleQuery = {};
    if (employeeId) cycleQuery.assignedEmployee = employeeId;
    if (status) cycleQuery.status = status;
    if (from || to) {
      cycleQuery.dueDate = {};
      if (from) cycleQuery.dueDate.$gte = new Date(from);
      if (to) cycleQuery.dueDate.$lte = new Date(to);
    }

    let cycles = await TaskCycle.find(cycleQuery)
      .populate('task', 'taskId taskName frequencyDays priority')
      .populate('assignedEmployee', 'employeeId name')
      .lean();

    if (priority) {
      cycles = cycles.filter((c) => c.task?.priority === priority);
    }

    const total = cycles.length;
    const completedCycles = cycles.filter((c) => c.status === 'completed');
    const overdueCount = cycles.filter((c) => ['overdue', 'escalated'].includes(c.status)).length;

    const avgCompletionHours = completedCycles.length
      ? Math.round(
          (completedCycles.reduce(
            (acc, c) => acc + Math.max(0, new Date(c.completedAt) - new Date(c.cycleStart)) / 3600000,
            0
          ) /
            completedCycles.length) *
            10
        ) / 10
      : 0;

    const ackAlerts = await Notification.find({
      alertType: 'manager_alert',
      acknowledgementStatus: 'acknowledged',
    }).lean();
    const avgAckMinutes = ackAlerts.length
      ? Math.round(
          ackAlerts.reduce(
            (acc, a) => acc + Math.max(0, new Date(a.acknowledgedAt) - new Date(a.sentAt)) / 60000,
            0
          ) / ackAlerts.length
        )
      : 0;

    const escalationsCount = await Escalation.countDocuments();

    if (format === 'csv') {
      const header = 'Cycle_ID,Task_ID,Task_Name,Employee,Due_Date,Status,Completed_At,Ticket_ID\n';
      const rows = cycles
        .map((c) =>
          [
            c.cycleId,
            c.taskId,
            `"${(c.task?.taskName || '').replace(/"/g, '""')}"`,
            `"${(c.assignedEmployee?.name || '').replace(/"/g, '""')}"`,
            formatDateInTZ(c.dueDate),
            c.status,
            c.completedAt ? new Date(c.completedAt).toISOString() : '',
            c.ticketId || '',
          ].join(',')
        )
        .join('\n');
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="allo-ai-operations-report.csv"');
      return res.send(header + rows);
    }

    const employees = await User.find({ role: 'employee', activeStatus: true }).lean();
    const employeeBreakdown = employees.map((e) => {
      const list = cycles.filter((c) => String(c.assignedEmployee?._id) === String(e._id));
      const comp = list.filter((c) => c.status === 'completed').length;
      return {
        employeeId: e.employeeId,
        name: e.name,
        total: list.length,
        completed: comp,
        overdue: list.filter((c) => ['overdue', 'escalated'].includes(c.status)).length,
        completionRate: list.length ? Math.round((comp / list.length) * 100) : 0,
      };
    });

    res.json({
      summary: {
        totalCycles: total,
        completedCount: completedCycles.length,
        overallCompletionRate: total ? Math.round((completedCycles.length / total) * 100) : 0,
        overdueCount,
        escalationsCount,
        avgCompletionHours,
        avgAckMinutes,
      },
      employeeBreakdown,
      cycles,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
