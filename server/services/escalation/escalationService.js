const TaskCycle = require('../../models/TaskCycle');
const Notification = require('../../models/Notification');
const Escalation = require('../../models/Escalation');
const User = require('../../models/User');
const IntegrationConfig = require('../../models/IntegrationConfig');
const { generateId } = require('../../utils/idGenerator');
const { formatDateInTZ, formatDurationOverdue } = require('../../utils/dateUtils');
const { sendIdempotentNotification } = require('../notification/notificationService');
const emailService = require('../email/emailService');
const calendarService = require('../calendar/calendarService');
const { recordAudit } = require('../auditService');
const { sheetsService } = require('../googleSheets/sheetsService');
const { runCycleMaintenance } = require('../taskEngine/taskEngineService');

async function getEffectiveSlaMinutes(taskDoc) {
  const settings = await IntegrationConfig.findOne({ key: 'global_settings' });
  const sim = settings?.simulationMode;
  if (sim?.enabled) {
    return {
      managerAlertDelayMinutes: 0,
      managerAckSlaMinutes: sim.managerAckSlaMinutesOverride ?? 2,
      leadershipEscalationDelayMinutes: sim.leadershipEscalationDelayMinutesOverride ?? 5,
    };
  }
  const taskCfg = taskDoc?.escalationConfig || {};
  const globalSla = settings?.slaDefaults || {};
  return {
    managerAlertDelayMinutes:
      taskCfg.managerAlertDelayMinutes ?? globalSla.managerAlertDelayMinutes ?? 0,
    managerAckSlaMinutes:
      taskCfg.managerAckSlaMinutes ?? globalSla.managerAckSlaMinutes ?? 240,
    leadershipEscalationDelayMinutes:
      taskCfg.leadershipEscalationDelayMinutes ?? globalSla.leadershipEscalationDelayMinutes ?? 1440,
  };
}

/**
 * Full automated SLA & escalation check.
 * Safe to run repeatedly — uses idempotency keys on all alerts & escalations.
 */
async function runEscalationEngine(now = new Date()) {
  const maintenance = await runCycleMaintenance(now);

  const overdueCycles = await TaskCycle.find({
    status: { $in: ['overdue', 'escalated'] },
  }).populate('task assignedEmployee manager');

  const leadershipUsers = await User.find({ role: 'leadership', activeStatus: true });
  let managerAlertsTriggered = 0;
  let leadershipEscalationsTriggered = 0;

  for (const cycle of overdueCycles) {
    const task = cycle.task;
    if (!task || !task.activeStatus) continue;

    const sla = await getEffectiveSlaMinutes(task);
    const overdueSince = cycle.overdueSince || cycle.dueDate;
    const minutesOverdue = (now.getTime() - new Date(overdueSince).getTime()) / 60000;

    // Stage 2: Manager Alert
    if (minutesOverdue >= sla.managerAlertDelayMinutes && cycle.manager) {
      const dueDateStr = `${formatDateInTZ(cycle.dueDate)} ${cycle.dueTime}`;
      const durationOverdue = formatDurationOverdue(overdueSince, now);
      const { subject, body } = emailService.buildManagerOverdueEmail({
        managerName: cycle.manager.name,
        employeeName: cycle.assignedEmployee?.name || 'Employee',
        taskName: task.taskName,
        dueDateStr,
        durationOverdue,
        cycleId: cycle.cycleId,
      });

      const emailRes = await sendIdempotentNotification({
        cycle,
        alertType: 'manager_alert',
        recipient: cycle.manager,
        recipientName: cycle.manager.name,
        recipientAddress: cycle.manager.email,
        channel: 'email',
        subject,
        message: body,
        idempotencyKey: `MGR_EMAIL:${cycle.cycleId}`,
        requiresAcknowledgement: true,
        sentAt: now,
      });
      if (!emailRes.skipped) managerAlertsTriggered += 1;

      if (task.escalationConfig?.notifyChannels?.whatsapp !== false && cycle.manager.phone) {
        await sendIdempotentNotification({
          cycle,
          alertType: 'manager_alert',
          recipient: cycle.manager,
          recipientName: cycle.manager.name,
          recipientAddress: cycle.manager.phone,
          channel: 'whatsapp',
          message: `[Allo AI Manager Alert] ${cycle.assignedEmployee?.name} missed deadline for "${task.taskName}" (${cycle.cycleId}). Overdue by ${durationOverdue}.`,
          idempotencyKey: `MGR_WA:${cycle.cycleId}`,
          requiresAcknowledgement: true,
          sentAt: now,
        });
      }

      // Also create manager follow-up calendar reminder (idempotent via cycle.calendarEventIds)
      await calendarService.createOverdueManagerReminder(cycle, task).catch(() => {});
    }

    // Stage 4: Leadership Escalation
    const firstMgrAlert = await Notification.findOne({
      cycleId: cycle.cycleId,
      alertType: 'manager_alert',
    }).sort({ sentAt: 1 });

    const minutesSinceMgrAlert = firstMgrAlert
      ? (now.getTime() - new Date(firstMgrAlert.sentAt).getTime()) / 60000
      : minutesOverdue;

    const unresolvedBreach = minutesOverdue >= sla.leadershipEscalationDelayMinutes;
    const ackSlaBreach =
      !cycle.managerAcknowledged && minutesSinceMgrAlert >= sla.managerAckSlaMinutes;

    if (unresolvedBreach || ackSlaBreach) {
      const escKey = `ESC:${cycle.cycleId}`;
      const existingEsc = await Escalation.findOne({ idempotencyKey: escKey });
      if (!existingEsc) {
        const triggerReason = ackSlaBreach && !unresolvedBreach
          ? 'manager_ack_sla_breach'
          : 'unresolved_after_sla';

        const escalation = await Escalation.create({
          escalationId: generateId('ESC'),
          cycle: cycle._id,
          cycleId: cycle.cycleId,
          task: task._id,
          taskId: task.taskId,
          employee: cycle.assignedEmployee._id,
          manager: cycle.manager._id,
          leadershipRecipients: leadershipUsers.map((u) => u._id),
          escalationStage: 'stage_4_leadership_escalation',
          triggerReason,
          escalationDate: now,
          firstOverdueAt: overdueSince,
          managerAcknowledged: Boolean(cycle.managerAcknowledged),
          managerAcknowledgedAt: cycle.managerAcknowledgedAt || null,
          resolutionStatus: 'open',
          idempotencyKey: escKey,
        });

        cycle.status = 'escalated';
        await cycle.save();

        await recordAudit({
          action: 'LEADERSHIP_ESCALATION_TRIGGERED',
          entityType: 'Escalation',
          entityId: escalation.escalationId,
          newValue: {
            cycleId: cycle.cycleId,
            triggerReason,
            managerAcknowledged: escalation.managerAcknowledged,
          },
        });

        for (const leader of leadershipUsers) {
          const { subject, body } = emailService.buildLeadershipEscalationEmail({
            employeeName: cycle.assignedEmployee?.name || 'Employee',
            managerName: cycle.manager?.name || 'Manager',
            taskName: task.taskName,
            cycleId: cycle.cycleId,
            dueDateStr: `${formatDateInTZ(cycle.dueDate)} ${cycle.dueTime}`,
            reason:
              triggerReason === 'manager_ack_sla_breach'
                ? 'Manager failed to acknowledge alert within SLA'
                : 'Task remained unresolved past leadership escalation SLA',
          });

          await sendIdempotentNotification({
            cycle,
            alertType: 'leadership_escalation',
            recipient: leader,
            recipientName: leader.name,
            recipientAddress: leader.email,
            channel: 'email',
            subject,
            message: body,
            idempotencyKey: `LEAD_EMAIL:${cycle.cycleId}:${leader.employeeId}`,
          });
        }

        await calendarService.createLeadershipEscalationReminder(cycle, task).catch(() => {});
        await sheetsService.syncEntity('Escalation_Log', 'Escalation', escalation.escalationId).catch(() => {});
        leadershipEscalationsTriggered += 1;
      }
    }
  }

  return {
    ...maintenance,
    checkedOverdueCycles: overdueCycles.length,
    managerAlertsTriggered,
    leadershipEscalationsTriggered,
  };
}

module.exports = { runEscalationEngine, getEffectiveSlaMinutes };
