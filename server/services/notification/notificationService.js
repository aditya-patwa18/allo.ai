const Notification = require('../../models/Notification');
const TaskCycle = require('../../models/TaskCycle');
const Escalation = require('../../models/Escalation');
const { generateId } = require('../../utils/idGenerator');
const emailService = require('../email/emailService');
const whatsappService = require('../whatsapp/whatsappService');
const { recordAudit } = require('../auditService');
const { sheetsService } = require('../googleSheets/sheetsService');

const MAX_RETRIES = 3;

/**
 * Send a notification idempotently.
 * - If idempotencyKey already exists with status 'sent', returns skipped without duplicating.
 * - If status is 'failed' and retryCount < MAX_RETRIES, retries delivery.
 */
async function sendIdempotentNotification({
  cycle,
  alertType,
  recipient,
  recipientName = '',
  recipientAddress = '',
  channel,
  subject = '',
  message,
  idempotencyKey,
  requiresAcknowledgement = false,
  sentAt = new Date(),
}) {
  const existing = await Notification.findOne({ idempotencyKey });
  if (existing) {
    if (existing.deliveryStatus === 'sent') {
      return { skipped: true, reason: 'already_sent', notification: existing };
    }
    if (existing.deliveryStatus === 'not_configured' || existing.retryCount >= MAX_RETRIES) {
      return { skipped: true, reason: existing.deliveryStatus, notification: existing };
    }
  }

  let deliveryResult = { ok: false, status: 'not_configured', error: 'Unsupported channel' };
  if (channel === 'email') {
    deliveryResult = await emailService.sendEmail({
      to: recipientAddress,
      subject,
      text: message,
    });
  } else if (channel === 'whatsapp') {
    deliveryResult = await whatsappService.sendMessage({
      to: recipientAddress,
      message,
    });
  } else if (channel === 'in_app') {
    deliveryResult = { ok: true, status: 'sent', externalMessageId: generateId('INAPP') };
  }

  if (existing) {
    existing.retryCount += 1;
    existing.sentAt = new Date();
    existing.deliveryStatus = deliveryResult.status || (deliveryResult.ok ? 'sent' : 'failed');
    existing.externalMessageId = deliveryResult.externalMessageId || '';
    existing.errorDetail = deliveryResult.error || '';
    await existing.save();
    return { skipped: false, retried: true, notification: existing };
  }

  const notification = await Notification.create({
    alertId: generateId('ALT'),
    cycle: cycle._id,
    cycleId: cycle.cycleId,
    taskId: cycle.taskId,
    alertType,
    recipient: recipient?._id || recipient || null,
    recipientName: recipientName || recipient?.name || '',
    recipientAddress,
    channel,
    subject,
    message,
    sentAt,
    deliveryStatus: deliveryResult.status || (deliveryResult.ok ? 'sent' : 'failed'),
    externalMessageId: deliveryResult.externalMessageId || '',
    errorDetail: deliveryResult.error || '',
    idempotencyKey,
    acknowledgementStatus: requiresAcknowledgement ? 'pending' : 'not_required',
  });

  await TaskCycle.updateOne({ _id: cycle._id }, { $set: { lastNotificationAt: new Date() } });
  await sheetsService.syncEntity('Alert_Log', 'Notification', notification.alertId).catch(() => {});

  return { skipped: false, notification };
}

async function acknowledgeAlert({ alertId, cycleId, managerUser, comments = '' }) {
  const query = alertId ? { alertId } : { cycleId, alertType: 'manager_alert' };
  const alert = await Notification.findOne(query);
  if (!alert && !cycleId) {
    const err = new Error('Alert not found');
    err.statusCode = 404;
    throw err;
  }

  const now = new Date();
  const targetCycleId = alert?.cycleId || cycleId;

  if (alert) {
    alert.acknowledgementStatus = 'acknowledged';
    alert.acknowledgedBy = managerUser._id;
    alert.acknowledgedAt = now;
    alert.managerComments = comments;
    await alert.save();
  }

  // Also acknowledge all pending manager alerts for this cycle
  await Notification.updateMany(
    { cycleId: targetCycleId, acknowledgementStatus: 'pending' },
    {
      $set: {
        acknowledgementStatus: 'acknowledged',
        acknowledgedBy: managerUser._id,
        acknowledgedAt: now,
        ...(comments ? { managerComments: comments } : {}),
      },
    }
  );

  const cycle = await TaskCycle.findOneAndUpdate(
    { cycleId: targetCycleId },
    {
      $set: {
        managerAcknowledged: true,
        managerAcknowledgedBy: managerUser._id,
        managerAcknowledgedAt: now,
        ...(comments ? { managerComments: comments } : {}),
      },
    },
    { new: true }
  );

  await Escalation.updateMany(
    { cycleId: targetCycleId },
    {
      $set: {
        managerAcknowledged: true,
        managerAcknowledgedAt: now,
      },
    }
  );

  await recordAudit({
    user: managerUser,
    action: 'MANAGER_ALERT_ACKNOWLEDGED',
    entityType: 'TaskCycle',
    entityId: targetCycleId,
    newValue: { acknowledgedBy: managerUser.employeeId, acknowledgedAt: now, comments },
  });

  return { alert, cycle };
}

module.exports = {
  sendIdempotentNotification,
  acknowledgeAlert,
};
