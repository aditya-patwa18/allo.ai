const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const Task = require('../models/Task');
const TaskCycle = require('../models/TaskCycle');
const Notification = require('../models/Notification');
const Escalation = require('../models/Escalation');
const IntegrationConfig = require('../models/IntegrationConfig');
const AuditLog = require('../models/AuditLog');
const { generateId, generateCycleId } = require('../utils/idGenerator');
const config = require('../config/env');

const DEFAULT_DEMO_PASSWORD = 'Password@123';

async function seedDatabase({ forceReset = false } = {}) {
  if (config.nodeEnv === 'production') {
    throw new Error('Demo database seeding is disabled in production.');
  }

  if (forceReset) {
    await Promise.all([
      User.deleteMany({}),
      Task.deleteMany({}),
      TaskCycle.deleteMany({}),
      Notification.deleteMany({}),
      Escalation.deleteMany({}),
      IntegrationConfig.deleteMany({}),
      AuditLog.deleteMany({}),
    ]);
  }

  await IntegrationConfig.findOneAndUpdate(
    { key: 'global_settings' },
    {
      $setOnInsert: {
        key: 'global_settings',
        timezone: 'Asia/Kolkata',
        workingDays: [1, 2, 3, 4, 5, 6],
        holidays: [],
        simulationMode: {
          enabled: true,
          managerAckSlaMinutesOverride: 2,
          leadershipEscalationDelayMinutesOverride: 5,
        },
        whatsappMcp: {
          operationsGroupName: 'Allo Daily Operations (Dummy)',
          authorizedEmployeePhones: [
            '+91-90000-00011',
            '+91-90000-00012',
            '+91-90000-00013',
            '+91-90000-00014',
          ],
          managerPhone: '+91-90000-00002',
          leadershipPhones: ['+91-90000-00003'],
        },
      },
    },
    { upsert: true, new: true }
  );

  const passwordHash = await User.hashPassword(DEFAULT_DEMO_PASSWORD);

  const admin = await User.create({
    employeeId: 'EMP-ADMIN-01',
    name: 'Aarav Mehta (Admin)',
    email: 'admin@allo-ops.example',
    phone: '+91-90000-00001',
    passwordHash,
    role: 'admin',
    designation: 'Operations Administrator',
    isDummy: true,
  });

  const manager = await User.create({
    employeeId: 'EMP-MGR-01',
    name: 'Priya Nair (Manager)',
    email: 'manager@allo-ops.example',
    phone: '+91-90000-00002',
    passwordHash,
    role: 'manager',
    designation: 'Operations Manager',
    isDummy: true,
  });

  const leadership = await User.create({
    employeeId: 'EMP-LEAD-01',
    name: 'Vikram Rao (Leadership)',
    email: 'leadership@allo-ops.example',
    phone: '+91-90000-00003',
    passwordHash,
    role: 'leadership',
    designation: 'VP of Operations',
    isDummy: true,
  });

  const empA = await User.create({
    employeeId: 'EMP-001',
    name: 'Employee A',
    email: 'employee.a@allo-ops.example',
    phone: '+91-90000-00011',
    passwordHash,
    role: 'employee',
    manager: manager._id,
    designation: 'Daily Ops Coordinator',
    isDummy: true,
  });

  const empB = await User.create({
    employeeId: 'EMP-002',
    name: 'Employee B',
    email: 'employee.b@allo-ops.example',
    phone: '+91-90000-00012',
    passwordHash,
    role: 'employee',
    manager: manager._id,
    designation: 'Portal Specialist',
    isDummy: true,
  });

  const empC = await User.create({
    employeeId: 'EMP-003',
    name: 'Employee C',
    email: 'employee.c@allo-ops.example',
    phone: '+91-90000-00013',
    passwordHash,
    role: 'employee',
    manager: manager._id,
    designation: 'Portal Specialist',
    isDummy: true,
  });

  const empD = await User.create({
    employeeId: 'EMP-004',
    name: 'Employee D',
    email: 'employee.d@allo-ops.example',
    phone: '+91-90000-00014',
    passwordHash,
    role: 'employee',
    manager: manager._id,
    designation: 'Compliance Specialist',
    isDummy: true,
  });

  const now = new Date();
  const daysFromNow = (d) => new Date(now.getTime() + d * 86400000);

  // 4 Required Assignment Tasks
  const taskDaily = await Task.create({
    taskId: 'TASK-001',
    taskName: 'Daily Operations Update',
    description: 'Share daily operational status update in the configured WhatsApp group and confirm completion.',
    assignedEmployee: empA._id,
    manager: manager._id,
    frequencyType: 'daily',
    frequencyDays: 1,
    recurrenceAnchor: 'completion_date',
    initialDueDate: daysFromNow(0),
    dueTime: '18:00',
    proofType: 'whatsapp_confirmation',
    priority: 'high',
    activeStatus: true,
    isDummy: true,
  });

  const taskPortalA = await Task.create({
    taskId: 'TASK-002',
    taskName: 'Portal Task A',
    description: 'Weekly portal reconciliation & ticket closure.',
    assignedEmployee: empB._id,
    manager: manager._id,
    frequencyType: 'weekly_7',
    frequencyDays: 7,
    recurrenceAnchor: 'completion_date',
    initialDueDate: daysFromNow(-2),
    dueTime: '18:00',
    proofType: 'ticket_id',
    priority: 'high',
    activeStatus: true,
    isDummy: true,
  });

  const taskPortalB = await Task.create({
    taskId: 'TASK-003',
    taskName: 'Portal Task B',
    description: 'Bi-weekly vendor portal audit & ticket submission.',
    assignedEmployee: empC._id,
    manager: manager._id,
    frequencyType: 'biweekly_15',
    frequencyDays: 15,
    recurrenceAnchor: 'completion_date',
    initialDueDate: daysFromNow(-1),
    dueTime: '18:00',
    proofType: 'ticket_id',
    priority: 'medium',
    activeStatus: true,
    isDummy: true,
  });

  const taskPortalC = await Task.create({
    taskId: 'TASK-004',
    taskName: 'Portal Task C',
    description: 'Monthly compliance portal filing and ticket verification.',
    assignedEmployee: empD._id,
    manager: manager._id,
    frequencyType: 'monthly_30',
    frequencyDays: 30,
    recurrenceAnchor: 'completion_date',
    initialDueDate: daysFromNow(-3),
    dueTime: '18:00',
    proofType: 'ticket_id',
    priority: 'critical',
    activeStatus: true,
    isDummy: true,
  });

  // Sample Cycles covering all required states:
  // 1. Completed cycle + Pending cycle for Daily Operations Update (Employee A)
  await TaskCycle.create({
    cycleId: generateCycleId(taskDaily.taskId, 1),
    task: taskDaily._id,
    taskId: taskDaily.taskId,
    cycleNumber: 1,
    cycleStart: daysFromNow(-1),
    dueDate: daysFromNow(-1),
    dueTime: '18:00',
    status: 'completed',
    assignedEmployee: empA._id,
    manager: manager._id,
    completedBy: empA._id,
    completedAt: daysFromNow(-1),
    proofReference: 'wa-group-msg-dummy-101',
    proofVerificationMethod: 'employee_confirmed',
    employeeComments: 'Posted daily update in WhatsApp ops group.',
    nextCycleId: generateCycleId(taskDaily.taskId, 2),
  });

  await TaskCycle.create({
    cycleId: generateCycleId(taskDaily.taskId, 2),
    task: taskDaily._id,
    taskId: taskDaily.taskId,
    cycleNumber: 2,
    cycleStart: now,
    dueDate: daysFromNow(0),
    dueTime: '18:00',
    status: 'pending',
    assignedEmployee: empA._id,
    manager: manager._id,
  });

  // 2. Overdue & Manager-Acknowledged cycle for Portal Task A (Employee B)
  const cycPortalA = await TaskCycle.create({
    cycleId: generateCycleId(taskPortalA.taskId, 1),
    task: taskPortalA._id,
    taskId: taskPortalA.taskId,
    cycleNumber: 1,
    cycleStart: daysFromNow(-9),
    dueDate: daysFromNow(-2),
    dueTime: '18:00',
    status: 'overdue',
    overdueSince: daysFromNow(-2),
    assignedEmployee: empB._id,
    manager: manager._id,
    managerAcknowledged: true,
    managerAcknowledgedBy: manager._id,
    managerAcknowledgedAt: daysFromNow(-1),
    managerComments: 'Followed up with Employee B; awaiting portal ticket.',
    lastNotificationAt: daysFromNow(-1),
  });

  await Notification.create({
    alertId: generateId('ALT'),
    cycle: cycPortalA._id,
    cycleId: cycPortalA.cycleId,
    taskId: taskPortalA.taskId,
    alertType: 'manager_alert',
    recipient: manager._id,
    recipientName: manager.name,
    recipientAddress: manager.email,
    channel: 'email',
    subject: `[ACTION REQUIRED] Overdue Operational Task – ${empB.name}`,
    message: 'Dummy seed alert: Portal Task A overdue.',
    sentAt: daysFromNow(-1),
    deliveryStatus: 'not_configured',
    idempotencyKey: `MGR_EMAIL:${cycPortalA.cycleId}`,
    acknowledgementStatus: 'acknowledged',
    acknowledgedBy: manager._id,
    acknowledgedAt: daysFromNow(-1),
    managerComments: 'Acknowledged in seed data.',
  });

  // 3. Overdue & Unacknowledged alert for Portal Task B (Employee C)
  const cycPortalB = await TaskCycle.create({
    cycleId: generateCycleId(taskPortalB.taskId, 1),
    task: taskPortalB._id,
    taskId: taskPortalB.taskId,
    cycleNumber: 1,
    cycleStart: daysFromNow(-16),
    dueDate: daysFromNow(-1),
    dueTime: '18:00',
    status: 'overdue',
    overdueSince: daysFromNow(-1),
    assignedEmployee: empC._id,
    manager: manager._id,
    managerAcknowledged: false,
    lastNotificationAt: daysFromNow(-1),
  });

  await Notification.create({
    alertId: generateId('ALT'),
    cycle: cycPortalB._id,
    cycleId: cycPortalB.cycleId,
    taskId: taskPortalB.taskId,
    alertType: 'manager_alert',
    recipient: manager._id,
    recipientName: manager.name,
    recipientAddress: manager.email,
    channel: 'email',
    subject: `[ACTION REQUIRED] Overdue Operational Task – ${empC.name}`,
    message: 'Dummy seed alert: Portal Task B overdue and unacknowledged.',
    sentAt: daysFromNow(-1),
    deliveryStatus: 'not_configured',
    idempotencyKey: `MGR_EMAIL:${cycPortalB.cycleId}`,
    acknowledgementStatus: 'pending',
  });

  // 4. Resolved escalation (Cycle 1) + Open Leadership Escalation (Cycle 2) for Portal Task C (Employee D)
  const cycPortalC1 = await TaskCycle.create({
    cycleId: generateCycleId(taskPortalC.taskId, 1),
    task: taskPortalC._id,
    taskId: taskPortalC.taskId,
    cycleNumber: 1,
    cycleStart: daysFromNow(-35),
    dueDate: daysFromNow(-33),
    dueTime: '18:00',
    status: 'completed',
    overdueSince: daysFromNow(-33),
    assignedEmployee: empD._id,
    manager: manager._id,
    completedBy: empD._id,
    completedAt: daysFromNow(-31),
    ticketId: 'TKT-9001',
    proofVerificationMethod: 'ticket_format_validated',
    nextCycleId: generateCycleId(taskPortalC.taskId, 2),
  });

  await Escalation.create({
    escalationId: generateId('ESC'),
    cycle: cycPortalC1._id,
    cycleId: cycPortalC1.cycleId,
    task: taskPortalC._id,
    taskId: taskPortalC.taskId,
    employee: empD._id,
    manager: manager._id,
    leadershipRecipients: [leadership._id],
    escalationStage: 'stage_5_resolved',
    triggerReason: 'unresolved_after_sla',
    escalationDate: daysFromNow(-32),
    firstOverdueAt: daysFromNow(-33),
    managerAcknowledged: true,
    managerAcknowledgedAt: daysFromNow(-32),
    resolutionStatus: 'resolved',
    resolvedAt: daysFromNow(-31),
    resolvedBy: empD._id,
    idempotencyKey: `ESC:${cycPortalC1.cycleId}`,
  });

  const cycPortalC2 = await TaskCycle.create({
    cycleId: generateCycleId(taskPortalC.taskId, 2),
    task: taskPortalC._id,
    taskId: taskPortalC.taskId,
    cycleNumber: 2,
    cycleStart: daysFromNow(-31),
    dueDate: daysFromNow(-3),
    dueTime: '18:00',
    status: 'escalated',
    overdueSince: daysFromNow(-3),
    assignedEmployee: empD._id,
    manager: manager._id,
    managerAcknowledged: false,
    lastNotificationAt: daysFromNow(-2),
  });

  await Escalation.create({
    escalationId: generateId('ESC'),
    cycle: cycPortalC2._id,
    cycleId: cycPortalC2.cycleId,
    task: taskPortalC._id,
    taskId: taskPortalC.taskId,
    employee: empD._id,
    manager: manager._id,
    leadershipRecipients: [leadership._id],
    escalationStage: 'stage_4_leadership_escalation',
    triggerReason: 'manager_ack_sla_breach',
    escalationDate: daysFromNow(-2),
    firstOverdueAt: daysFromNow(-3),
    managerAcknowledged: false,
    resolutionStatus: 'open',
    idempotencyKey: `ESC:${cycPortalC2.cycleId}`,
  });

  await AuditLog.create({
    eventId: generateId('EVT'),
    user: admin._id,
    userId: admin.employeeId,
    userName: admin.name,
    action: 'SYSTEM_SEEDED',
    entityType: 'System',
    entityId: 'SEED-INIT',
    newValue: { note: 'Seeded Allo AI dummy operational dataset' },
  });

  return { admin, manager, leadership, empA, empB, empC, empD };
}

async function seedIfEmpty() {
  if (config.nodeEnv === 'production') {
    console.log('[Seed] Demo data seeding skipped in production.');
    return;
  }

  const count = await User.countDocuments();
  if (count === 0) {
    console.log('[Seed] Empty database detected — seeding dummy Allo AI dataset...');
    await seedDatabase({ forceReset: false });
    console.log('[Seed] Dummy dataset ready.');
  }
}

if (require.main === module) {
  (async () => {
    await connectDB();
    await seedDatabase({ forceReset: true });
    console.log('[Seed] Force-reset and seeded database successfully.');
    await disconnectDB();
    process.exit(0);
  })();
}

module.exports = { seedDatabase, seedIfEmpty, DEFAULT_DEMO_PASSWORD };
