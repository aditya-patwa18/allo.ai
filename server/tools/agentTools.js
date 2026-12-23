const Task = require('../models/Task');
const TaskCycle = require('../models/TaskCycle');
const User = require('../models/User');
const Notification = require('../models/Notification');
const Escalation = require('../models/Escalation');
const taskEngine = require('../services/taskEngine/taskEngineService');
const { acknowledgeAlert, sendIdempotentNotification } = require('../services/notification/notificationService');
const { runEscalationEngine } = require('../services/escalation/escalationService');
const { sheetsService } = require('../services/googleSheets/sheetsService');
const calendarService = require('../services/calendar/calendarService');
const { formatDateInTZ, formatDurationOverdue } = require('../utils/dateUtils');
const { generateId } = require('../utils/idGenerator');

const TOOL_DEFINITIONS = [
  {
    name: 'get_all_tasks',
    description: 'List recurring tasks visible to the current user.',
    parameters: { type: 'object', properties: { activeOnly: { type: 'boolean' } } },
    allowedRoles: ['employee', 'manager', 'admin', 'leadership'],
    requiresConfirmation: false,
  },
  {
    name: 'get_task_details',
    description: 'Get details and current cycle for a specific task by taskId or taskName.',
    parameters: { type: 'object', properties: { taskId: { type: 'string' }, taskName: { type: 'string' } } },
    allowedRoles: ['employee', 'manager', 'admin', 'leadership'],
    requiresConfirmation: false,
  },
  {
    name: 'get_employee_tasks',
    description: 'Get tasks and cycles assigned to a specific employee by employeeId or name.',
    parameters: { type: 'object', properties: { employeeId: { type: 'string' }, employeeName: { type: 'string' } } },
    allowedRoles: ['employee', 'manager', 'admin', 'leadership'],
    requiresConfirmation: false,
  },
  {
    name: 'get_pending_tasks',
    description: 'List all currently pending task cycles.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['employee', 'manager', 'admin', 'leadership'],
    requiresConfirmation: false,
  },
  {
    name: 'get_overdue_tasks',
    description: 'List all overdue and escalated task cycles, optionally filtered by minimum days overdue.',
    parameters: { type: 'object', properties: { minDaysOverdue: { type: 'number' } } },
    allowedRoles: ['employee', 'manager', 'admin', 'leadership'],
    requiresConfirmation: false,
  },
  {
    name: 'get_tasks_due_today',
    description: 'List all task cycles due today.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['employee', 'manager', 'admin', 'leadership'],
    requiresConfirmation: false,
  },
  {
    name: 'get_team_performance',
    description: 'Summarize team and employee-wise task completion rates and overdue counts.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['manager', 'admin', 'leadership'],
    requiresConfirmation: false,
  },
  {
    name: 'get_task_history',
    description: 'Get cycle history for a task by taskId or taskName.',
    parameters: { type: 'object', properties: { taskId: { type: 'string' }, taskName: { type: 'string' } } },
    allowedRoles: ['employee', 'manager', 'admin', 'leadership'],
    requiresConfirmation: false,
  },
  {
    name: 'get_escalation_history',
    description: 'Get escalation records, optionally filtered by taskId or employeeName.',
    parameters: { type: 'object', properties: { taskId: { type: 'string' }, employeeName: { type: 'string' } } },
    allowedRoles: ['manager', 'admin', 'leadership'],
    requiresConfirmation: false,
  },
  {
    name: 'get_manager_acknowledgements',
    description: 'Check manager acknowledgement status for pending/overdue alerts.',
    parameters: { type: 'object', properties: { cycleId: { type: 'string' } } },
    allowedRoles: ['manager', 'admin', 'leadership'],
    requiresConfirmation: false,
  },
  {
    name: 'create_recurring_task',
    description: 'Create a new recurring task and its initial cycle.',
    parameters: {
      type: 'object',
      properties: {
        taskName: { type: 'string' },
        employeeName: { type: 'string' },
        frequencyDays: { type: 'number' },
        proofType: { type: 'string' },
        priority: { type: 'string' },
      },
      required: ['taskName', 'frequencyDays'],
    },
    allowedRoles: ['admin', 'manager'],
    requiresConfirmation: true,
  },
  {
    name: 'update_task',
    description: 'Update an existing recurring task configuration.',
    parameters: {
      type: 'object',
      properties: { taskId: { type: 'string' }, activeStatus: { type: 'boolean' }, frequencyDays: { type: 'number' } },
      required: ['taskId'],
    },
    allowedRoles: ['admin'],
    requiresConfirmation: true,
  },
  {
    name: 'complete_task',
    description: 'Complete a task cycle with required proof.',
    parameters: {
      type: 'object',
      properties: { cycleId: { type: 'string' }, ticketId: { type: 'string' }, comments: { type: 'string' } },
      required: ['cycleId'],
    },
    allowedRoles: ['employee', 'manager', 'admin'],
    requiresConfirmation: false,
  },
  {
    name: 'acknowledge_task',
    description: 'Acknowledge an overdue task alert as a manager.',
    parameters: {
      type: 'object',
      properties: { cycleId: { type: 'string' }, comments: { type: 'string' } },
      required: ['cycleId'],
    },
    allowedRoles: ['manager', 'admin'],
    requiresConfirmation: false,
  },
  {
    name: 'create_next_cycle',
    description: 'Run cycle maintenance to generate eligible next cycles.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['admin', 'manager'],
    requiresConfirmation: false,
  },
  {
    name: 'send_email_notification',
    description: 'Send an email notification to an authorized user.',
    parameters: {
      type: 'object',
      properties: { recipientName: { type: 'string' }, cycleId: { type: 'string' }, subject: { type: 'string' }, message: { type: 'string' } },
      required: ['recipientName', 'message'],
    },
    allowedRoles: ['manager', 'admin', 'leadership'],
    requiresConfirmation: true,
  },
  {
    name: 'send_whatsapp_notification',
    description: 'Send a WhatsApp notification via WhatsApp MCP to an authorized recipient.',
    parameters: {
      type: 'object',
      properties: { recipientName: { type: 'string' }, cycleId: { type: 'string' }, message: { type: 'string' } },
      required: ['recipientName', 'message'],
    },
    allowedRoles: ['manager', 'admin', 'leadership'],
    requiresConfirmation: true,
  },
  {
    name: 'create_calendar_event',
    description: 'Create a Google Calendar reminder via Calendar MCP for a task cycle.',
    parameters: {
      type: 'object',
      properties: { cycleId: { type: 'string' }, summary: { type: 'string' } },
      required: ['cycleId'],
    },
    allowedRoles: ['manager', 'admin'],
    requiresConfirmation: true,
  },
  {
    name: 'update_calendar_event',
    description: 'Update calendar reminders for a task cycle.',
    parameters: { type: 'object', properties: { cycleId: { type: 'string' } }, required: ['cycleId'] },
    allowedRoles: ['manager', 'admin'],
    requiresConfirmation: false,
  },
  {
    name: 'sync_google_sheets',
    description: 'Synchronize operational data to Google Sheets.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['admin', 'manager'],
    requiresConfirmation: false,
  },
  {
    name: 'run_escalation_check',
    description: 'Run the SLA escalation and overdue detection engine.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['admin', 'manager', 'leadership'],
    requiresConfirmation: false,
  },
];

function buildScopeFilter(user) {
  if (user.role === 'employee') {
    return { assignedEmployee: user._id };
  }
  return {};
}

async function resolveTask(args) {
  if (args.taskId) {
    return Task.findOne({ taskId: new RegExp(`^${args.taskId}$`, 'i') }).populate('assignedEmployee manager');
  }
  if (args.taskName) {
    return Task.findOne({ taskName: new RegExp(args.taskName, 'i') }).populate('assignedEmployee manager');
  }
  return null;
}

async function executeAgentTool(toolName, args = {}, user, { confirmed = false } = {}) {
  const def = TOOL_DEFINITIONS.find((t) => t.name === toolName);
  if (!def) {
    return { ok: false, status: 'failed', error: `Unknown tool: ${toolName}` };
  }
  if (!def.allowedRoles.includes(user.role)) {
    return {
      ok: false,
      status: 'failed',
      error: `Permission denied: role "${user.role}" cannot execute "${toolName}".`,
    };
  }
  if (def.requiresConfirmation && !confirmed) {
    return {
      ok: false,
      status: 'requires_confirmation',
      requiresConfirmation: true,
      toolName,
      args,
      description: `Confirm executing ${toolName} with ${JSON.stringify(args)}`,
    };
  }

  const scope = buildScopeFilter(user);

  switch (toolName) {
    case 'get_all_tasks': {
      const q = { ...scope, ...(args.activeOnly ? { activeStatus: true } : {}) };
      const tasks = await Task.find(q).populate('assignedEmployee manager', 'employeeId name role').lean();
      return { ok: true, status: 'executed', data: tasks };
    }

    case 'get_task_details': {
      const task = await resolveTask(args);
      if (!task) return { ok: false, status: 'failed', error: 'Task not found' };
      if (user.role === 'employee' && String(task.assignedEmployee?._id) !== String(user._id)) {
        return { ok: false, status: 'failed', error: 'Access denied to this task' };
      }
      const cycles = await TaskCycle.find({ task: task._id }).sort({ cycleNumber: -1 }).limit(5).lean();
      return { ok: true, status: 'executed', data: { task, recentCycles: cycles } };
    }

    case 'get_employee_tasks': {
      let targetUser = user;
      if (user.role !== 'employee' && (args.employeeId || args.employeeName)) {
        targetUser = await User.findOne(
          args.employeeId
            ? { employeeId: new RegExp(`^${args.employeeId}$`, 'i') }
            : { name: new RegExp(args.employeeName, 'i') }
        );
        if (!targetUser) return { ok: false, status: 'failed', error: 'Employee not found' };
      }
      const cycles = await TaskCycle.find({ assignedEmployee: targetUser._id })
        .populate('task', 'taskId taskName frequencyDays proofType priority')
        .sort({ dueDate: 1 })
        .lean();
      return { ok: true, status: 'executed', data: { employee: targetUser.name, cycles } };
    }

    case 'get_pending_tasks': {
      const cycles = await TaskCycle.find({ ...scope, status: 'pending' })
        .populate('task', 'taskId taskName frequencyDays proofType priority')
        .populate('assignedEmployee', 'employeeId name')
        .sort({ dueDate: 1 })
        .lean();
      return { ok: true, status: 'executed', data: cycles };
    }

    case 'get_overdue_tasks': {
      const now = new Date();
      let cycles = await TaskCycle.find({ ...scope, status: { $in: ['overdue', 'escalated'] } })
        .populate('task', 'taskId taskName frequencyDays priority')
        .populate('assignedEmployee manager', 'employeeId name')
        .sort({ dueDate: 1 })
        .lean();
      if (args.minDaysOverdue) {
        const minMs = args.minDaysOverdue * 24 * 3600 * 1000;
        cycles = cycles.filter((c) => now.getTime() - new Date(c.overdueSince || c.dueDate).getTime() >= minMs);
      }
      return {
        ok: true,
        status: 'executed',
        data: cycles.map((c) => ({
          ...c,
          overdueDuration: formatDurationOverdue(c.overdueSince || c.dueDate, now),
        })),
      };
    }

    case 'get_tasks_due_today': {
      const todayYmd = formatDateInTZ(new Date());
      const cycles = await TaskCycle.find({
        ...scope,
        status: { $in: ['pending', 'overdue', 'escalated'] },
      })
        .populate('task', 'taskId taskName proofType priority')
        .populate('assignedEmployee', 'employeeId name')
        .lean();
      const dueToday = cycles.filter((c) => formatDateInTZ(c.dueDate) === todayYmd);
      return { ok: true, status: 'executed', data: dueToday };
    }

    case 'get_team_performance': {
      const employees = await User.find({ role: 'employee', activeStatus: true }).lean();
      const stats = [];
      for (const emp of employees) {
        const cycles = await TaskCycle.find({ assignedEmployee: emp._id }).lean();
        const completed = cycles.filter((c) => c.status === 'completed').length;
        const pending = cycles.filter((c) => c.status === 'pending').length;
        const overdue = cycles.filter((c) => ['overdue', 'escalated'].includes(c.status)).length;
        stats.push({
          employeeId: emp.employeeId,
          name: emp.name,
          totalCycles: cycles.length,
          completed,
          pending,
          overdue,
          completionRate: cycles.length ? Math.round((completed / cycles.length) * 100) : 0,
        });
      }
      return { ok: true, status: 'executed', data: stats };
    }

    case 'get_task_history': {
      const task = await resolveTask(args);
      if (!task) return { ok: false, status: 'failed', error: 'Task not found' };
      const cycles = await TaskCycle.find({ task: task._id })
        .populate('completedBy', 'employeeId name')
        .sort({ cycleNumber: -1 })
        .lean();
      return { ok: true, status: 'executed', data: cycles };
    }

    case 'get_escalation_history': {
      const query = {};
      if (args.taskId) query.taskId = new RegExp(`^${args.taskId}$`, 'i');
      if (args.employeeName) {
        const emp = await User.findOne({ name: new RegExp(args.employeeName, 'i') });
        if (emp) query.employee = emp._id;
      }
      const escalations = await Escalation.find(query)
        .populate('employee manager', 'employeeId name')
        .populate('task', 'taskId taskName')
        .sort({ escalationDate: -1 })
        .lean();
      return { ok: true, status: 'executed', data: escalations };
    }

    case 'get_manager_acknowledgements': {
      const query = { alertType: 'manager_alert' };
      if (args.cycleId) query.cycleId = args.cycleId;
      const alerts = await Notification.find(query)
        .populate('acknowledgedBy recipient', 'employeeId name')
        .sort({ sentAt: -1 })
        .limit(20)
        .lean();
      return { ok: true, status: 'executed', data: alerts };
    }

    case 'create_recurring_task': {
      const emp = await User.findOne(
        args.employeeName ? { name: new RegExp(args.employeeName, 'i') } : { role: 'employee' }
      );
      if (!emp) return { ok: false, status: 'failed', error: 'Target employee not found' };
      const mgr = emp.manager || (await User.findOne({ role: 'manager' }))?._id || user._id;
      const freqDays = Number(args.frequencyDays) || 7;
      const freqType =
        freqDays === 1 ? 'daily' : freqDays === 7 ? 'weekly_7' : freqDays === 15 ? 'biweekly_15' : freqDays === 30 ? 'monthly_30' : 'custom';
      const result = await taskEngine.createTaskWithInitialCycle(
        {
          taskName: args.taskName,
          assignedEmployee: emp._id,
          manager: mgr,
          frequencyType: freqType,
          frequencyDays: freqDays,
          proofType: args.proofType || 'ticket_id',
          priority: args.priority || 'medium',
          initialDueDate: new Date(Date.now() + freqDays * 86400000),
        },
        user
      );
      return { ok: true, status: 'executed', data: { taskId: result.task.taskId, cycleId: result.cycle.cycleId } };
    }

    case 'update_task': {
      const task = await Task.findOne({ taskId: args.taskId });
      if (!task) return { ok: false, status: 'failed', error: 'Task not found' };
      if (args.activeStatus !== undefined) task.activeStatus = args.activeStatus;
      if (args.frequencyDays !== undefined) task.frequencyDays = args.frequencyDays;
      await task.save();
      return { ok: true, status: 'executed', data: task };
    }

    case 'complete_task': {
      const res = await taskEngine.completeTaskCycle({
        cycleId: args.cycleId,
        actorUser: user,
        ticketId: args.ticketId || '',
        employeeComments: args.comments || '',
      });
      return { ok: true, status: 'executed', data: res };
    }

    case 'acknowledge_task': {
      const res = await acknowledgeAlert({
        cycleId: args.cycleId,
        managerUser: user,
        comments: args.comments || '',
      });
      return { ok: true, status: 'executed', data: res };
    }

    case 'create_next_cycle': {
      const res = await taskEngine.runCycleMaintenance(new Date());
      return { ok: true, status: 'executed', data: res };
    }

    case 'send_email_notification': {
      const recipient = await User.findOne({ name: new RegExp(args.recipientName, 'i') });
      if (!recipient) return { ok: false, status: 'failed', error: 'Authorized recipient not found' };
      const cycle = args.cycleId
        ? await TaskCycle.findOne({ cycleId: args.cycleId })
        : await TaskCycle.findOne({ assignedEmployee: recipient._id }).sort({ dueDate: 1 });
      if (!cycle) return { ok: false, status: 'failed', error: 'No matching task cycle found' };
      const res = await sendIdempotentNotification({
        cycle,
        alertType: 'employee_reminder',
        recipient,
        recipientName: recipient.name,
        recipientAddress: recipient.email,
        channel: 'email',
        subject: args.subject || `[Allo AI Reminder] ${cycle.taskId}`,
        message: args.message,
        idempotencyKey: `AI_EMAIL:${cycle.cycleId}:${generateId('MSG')}`,
      });
      return { ok: res.notification?.deliveryStatus === 'sent', status: res.notification?.deliveryStatus || 'failed', data: res.notification };
    }

    case 'send_whatsapp_notification': {
      const recipient = await User.findOne({ name: new RegExp(args.recipientName, 'i') });
      if (!recipient || !recipient.phone) {
        return { ok: false, status: 'failed', error: 'Authorized recipient or phone number not found' };
      }
      const cycle = args.cycleId
        ? await TaskCycle.findOne({ cycleId: args.cycleId })
        : await TaskCycle.findOne({ assignedEmployee: recipient._id }).sort({ dueDate: 1 });
      if (!cycle) return { ok: false, status: 'failed', error: 'No matching task cycle found' };
      const res = await sendIdempotentNotification({
        cycle,
        alertType: 'manager_followup',
        recipient,
        recipientName: recipient.name,
        recipientAddress: recipient.phone,
        channel: 'whatsapp',
        message: args.message,
        idempotencyKey: `AI_WA:${cycle.cycleId}:${generateId('MSG')}`,
      });
      return {
        ok: res.notification?.deliveryStatus === 'sent',
        status: res.notification?.deliveryStatus || 'failed',
        error: res.notification?.errorDetail || '',
        data: res.notification,
      };
    }

    case 'create_calendar_event':
    case 'update_calendar_event': {
      const cycle = await TaskCycle.findOne({ cycleId: args.cycleId }).populate('task');
      if (!cycle || !cycle.task) return { ok: false, status: 'failed', error: 'Cycle not found' };
      const res = await calendarService.syncCycleReminders(cycle, cycle.task);
      return { ok: res.some((r) => r.ok), status: 'executed', data: res };
    }

    case 'sync_google_sheets': {
      const res = await sheetsService.syncAllToSheets();
      return { ok: res.ok, status: res.status, data: res };
    }

    case 'run_escalation_check': {
      const res = await runEscalationEngine(new Date());
      return { ok: true, status: 'executed', data: res };
    }

    default:
      return { ok: false, status: 'failed', error: `Unhandled tool: ${toolName}` };
  }
}

module.exports = {
  TOOL_DEFINITIONS,
  executeAgentTool,
};
