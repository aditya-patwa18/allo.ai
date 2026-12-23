const Task = require('../../models/Task');
const TaskCycle = require('../../models/TaskCycle');
const Escalation = require('../../models/Escalation');
const IntegrationConfig = require('../../models/IntegrationConfig');
const { generateId, generateCycleId } = require('../../utils/idGenerator');
const { calculateNextDueDate, combineDateAndTime } = require('../../utils/dateUtils');
const { recordAudit } = require('../auditService');
const { sheetsService } = require('../googleSheets/sheetsService');
const calendarService = require('../calendar/calendarService');
const whatsappService = require('../whatsapp/whatsappService');

function validateTicketId(ticketId) {
  if (!ticketId || typeof ticketId !== 'string') return false;
  const cleaned = ticketId.trim();
  return /^[A-Za-z0-9][A-Za-z0-9_-]{2,49}$/.test(cleaned);
}

async function getGlobalWorkingConfig() {
  const settings = await IntegrationConfig.findOne({ key: 'global_settings' });
  return {
    workingDays: settings?.workingDays || [1, 2, 3, 4, 5, 6],
    holidays: settings?.holidays || [],
    timezone: settings?.timezone || 'Asia/Kolkata',
  };
}

async function createTaskWithInitialCycle(payload, actorUser) {
  const taskId = payload.taskId || generateId('TASK');
  const globalCfg = await getGlobalWorkingConfig();
  const initialDue = combineDateAndTime(payload.initialDueDate || new Date(), payload.dueTime || '18:00');

  const task = await Task.create({
    taskId,
    taskName: payload.taskName,
    description: payload.description || '',
    assignedEmployee: payload.assignedEmployee,
    manager: payload.manager,
    frequencyType: payload.frequencyType,
    frequencyDays: payload.frequencyDays,
    recurrenceAnchor: payload.recurrenceAnchor || 'completion_date',
    workingDays: payload.workingDays?.length ? payload.workingDays : globalCfg.workingDays,
    holidays: payload.holidays?.length ? payload.holidays : globalCfg.holidays,
    initialDueDate: initialDue,
    dueTime: payload.dueTime || '18:00',
    proofType: payload.proofType || 'ticket_id',
    priority: payload.priority || 'medium',
    activeStatus: payload.activeStatus !== undefined ? payload.activeStatus : true,
    escalationConfig: payload.escalationConfig || {},
    isDummy: Boolean(payload.isDummy),
  });

  const cycleNumber = 1;
  const cycleId = generateCycleId(task.taskId, cycleNumber);
  const now = new Date();
  const initialStatus = initialDue < now ? 'overdue' : 'pending';

  const cycle = await TaskCycle.create({
    cycleId,
    task: task._id,
    taskId: task.taskId,
    cycleNumber,
    cycleStart: now,
    dueDate: initialDue,
    dueTime: task.dueTime,
    status: initialStatus,
    overdueSince: initialStatus === 'overdue' ? initialDue : null,
    assignedEmployee: task.assignedEmployee,
    manager: task.manager,
  });

  await recordAudit({
    user: actorUser,
    action: 'TASK_CREATED',
    entityType: 'Task',
    entityId: task.taskId,
    newValue: { taskName: task.taskName, frequencyDays: task.frequencyDays, initialCycleId: cycle.cycleId },
  });

  await calendarService.syncCycleReminders(cycle, task).catch(() => {});
  await sheetsService.syncEntity('Task_Master', 'Task', task.taskId).catch(() => {});

  return { task, cycle };
}

/**
 * Complete a task cycle with proof validation and idempotent next-cycle generation.
 */
async function completeTaskCycle({
  cycleId,
  actorUser,
  ticketId = '',
  proofReference = '',
  employeeComments = '',
  completedAtOverride = null,
}) {
  const cycle = await TaskCycle.findOne({ cycleId }).populate('task assignedEmployee manager');
  if (!cycle) {
    const err = new Error(`Task cycle "${cycleId}" not found`);
    err.statusCode = 404;
    throw err;
  }

  const task = cycle.task;
  if (!task) {
    const err = new Error('Associated recurring task not found');
    err.statusCode = 404;
    throw err;
  }

  // Authorization check: assigned employee, or admin/manager
  const isAssigned = String(cycle.assignedEmployee._id) === String(actorUser._id);
  const isPrivileged = ['admin', 'manager'].includes(actorUser.role);
  if (!isAssigned && !isPrivileged) {
    const err = new Error('You are not authorized to complete this task cycle');
    err.statusCode = 403;
    throw err;
  }

  if (cycle.status === 'completed') {
    const err = new Error(`Cycle "${cycleId}" is already completed`);
    err.statusCode = 409;
    throw err;
  }
  if (cycle.status === 'cancelled') {
    const err = new Error(`Cycle "${cycleId}" is cancelled`);
    err.statusCode = 400;
    throw err;
  }

  // Validate required proof
  let proofVerificationMethod = 'employee_confirmed';
  if (task.proofType === 'ticket_id') {
    if (!validateTicketId(ticketId)) {
      const err = new Error(
        'A valid Ticket ID (3-50 alphanumeric characters, e.g., TKT-1042) is required to complete this portal task'
      );
      err.statusCode = 400;
      throw err;
    }
    proofVerificationMethod = 'ticket_format_validated';
  } else if (task.proofType === 'whatsapp_confirmation') {
    // Optionally verify via WhatsApp MCP if supported
    const waCheck = await whatsappService.verifyGroupUpdate({
      employeePhone: cycle.assignedEmployee?.phone || '',
      sinceDate: cycle.cycleStart,
    });
    proofVerificationMethod = waCheck.verified ? 'whatsapp_mcp_verified' : 'employee_confirmed';
    if (!proofReference && waCheck.messageId) {
      proofReference = `wa-msg:${waCheck.messageId}`;
    }
  }

  const completedAt = completedAtOverride ? new Date(completedAtOverride) : new Date();
  const previousStatus = cycle.status;

  cycle.status = 'completed';
  cycle.completedBy = actorUser._id;
  cycle.completedAt = completedAt;
  cycle.ticketId = ticketId.trim();
  cycle.proofReference = proofReference.trim();
  cycle.proofVerificationMethod = proofVerificationMethod;
  cycle.employeeComments = employeeComments.trim();

  // Resolve any active escalations for this cycle
  const activeEscalations = await Escalation.find({
    cycle: cycle._id,
    resolutionStatus: { $ne: 'resolved' },
  });
  for (const esc of activeEscalations) {
    esc.escalationStage = 'stage_5_resolved';
    esc.resolutionStatus = 'resolved';
    esc.resolvedAt = completedAt;
    esc.resolvedBy = actorUser._id;
    await esc.save();

    await recordAudit({
      user: actorUser,
      action: 'ESCALATION_RESOLVED',
      entityType: 'Escalation',
      entityId: esc.escalationId,
      previousValue: { resolutionStatus: 'open' },
      newValue: { resolutionStatus: 'resolved', resolvedAt: completedAt },
    });
  }

  // Generate exactly one next cycle if task is active and nextCycleId not yet created
  let nextCycle = null;
  if (task.activeStatus && !cycle.nextCycleId) {
    const globalCfg = await getGlobalWorkingConfig();
    const anchorDate =
      task.recurrenceAnchor === 'schedule_date' ? new Date(cycle.dueDate) : completedAt;

    const nextDueDate = calculateNextDueDate({
      anchorDate,
      frequencyType: task.frequencyType,
      frequencyDays: task.frequencyDays,
      dueTime: task.dueTime,
      workingDays: task.workingDays?.length ? task.workingDays : globalCfg.workingDays,
      holidays: task.holidays?.length ? task.holidays : globalCfg.holidays,
      timeZone: globalCfg.timezone,
    });

    const nextCycleNumber = cycle.cycleNumber + 1;
    const nextCycleId = generateCycleId(task.taskId, nextCycleNumber);

    // Idempotent upsert/check by unique (task, cycleNumber)
    const existingNext = await TaskCycle.findOne({ task: task._id, cycleNumber: nextCycleNumber });
    if (existingNext) {
      nextCycle = existingNext;
    } else {
      nextCycle = await TaskCycle.create({
        cycleId: nextCycleId,
        task: task._id,
        taskId: task.taskId,
        cycleNumber: nextCycleNumber,
        cycleStart: completedAt,
        dueDate: nextDueDate,
        dueTime: task.dueTime,
        status: 'pending',
        assignedEmployee: task.assignedEmployee,
        manager: task.manager,
      });
    }
    cycle.nextCycleId = nextCycle.cycleId;
  }

  await cycle.save();

  await recordAudit({
    user: actorUser,
    action: 'TASK_CYCLE_COMPLETED',
    entityType: 'TaskCycle',
    entityId: cycle.cycleId,
    previousValue: { status: previousStatus },
    newValue: {
      status: 'completed',
      completedAt,
      ticketId: cycle.ticketId,
      proofVerificationMethod,
      nextCycleId: cycle.nextCycleId,
    },
  });

  if (nextCycle) {
    await calendarService.syncCycleReminders(nextCycle, task).catch(() => {});
  }
  await sheetsService.syncEntity('Task_Cycles', 'TaskCycle', cycle.cycleId).catch(() => {});

  return { completedCycle: cycle, nextCycle };
}

/**
 * Mark overdue cycles & ensure active tasks have no missing cycles (idempotent).
 */
async function runCycleMaintenance(now = new Date()) {
  // 1. Mark pending cycles whose dueDate < now as overdue
  const overdueCandidates = await TaskCycle.find({
    status: 'pending',
    dueDate: { $lt: now },
  }).populate('task');

  let markedOverdue = 0;
  for (const c of overdueCandidates) {
    if (c.task && !c.task.activeStatus) continue;
    c.status = 'overdue';
    if (!c.overdueSince) {
      c.overdueSince = c.dueDate;
    }
    await c.save();
    markedOverdue += 1;
  }

  // 2. Ensure every active task has at least one open cycle (never creates unlimited overdue cycles)
  const activeTasks = await Task.find({ activeStatus: true });
  let createdCycles = 0;
  const globalCfg = await getGlobalWorkingConfig();

  for (const task of activeTasks) {
    const openCycle = await TaskCycle.findOne({
      task: task._id,
      status: { $in: ['upcoming', 'pending', 'overdue', 'escalated'] },
    });
    if (openCycle) continue;

    // Find latest cycle to determine cycleNumber
    const latest = await TaskCycle.findOne({ task: task._id }).sort({ cycleNumber: -1 });
    const nextNumber = latest ? latest.cycleNumber + 1 : 1;
    const anchor = latest?.completedAt || latest?.dueDate || task.initialDueDate || now;
    const nextDue =
      nextNumber === 1
        ? combineDateAndTime(task.initialDueDate, task.dueTime)
        : calculateNextDueDate({
            anchorDate: anchor,
            frequencyType: task.frequencyType,
            frequencyDays: task.frequencyDays,
            dueTime: task.dueTime,
            workingDays: task.workingDays?.length ? task.workingDays : globalCfg.workingDays,
            holidays: task.holidays?.length ? task.holidays : globalCfg.holidays,
            timeZone: globalCfg.timezone,
          });

    const cycleId = generateCycleId(task.taskId, nextNumber);
    await TaskCycle.create({
      cycleId,
      task: task._id,
      taskId: task.taskId,
      cycleNumber: nextNumber,
      cycleStart: now,
      dueDate: nextDue,
      dueTime: task.dueTime,
      status: nextDue < now ? 'overdue' : 'pending',
      overdueSince: nextDue < now ? nextDue : null,
      assignedEmployee: task.assignedEmployee,
      manager: task.manager,
    });
    createdCycles += 1;
  }

  return { markedOverdue, createdCycles };
}

module.exports = {
  validateTicketId,
  createTaskWithInitialCycle,
  completeTaskCycle,
  runCycleMaintenance,
};
