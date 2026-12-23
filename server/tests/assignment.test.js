const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const User = require('../models/User');
const Task = require('../models/Task');
const TaskCycle = require('../models/TaskCycle');
const Notification = require('../models/Notification');
const Escalation = require('../models/Escalation');
const SynchronizationRecord = require('../models/SynchronizationRecord');
const IntegrationConfig = require('../models/IntegrationConfig');

const taskEngine = require('../services/taskEngine/taskEngineService');
const { acknowledgeAlert } = require('../services/notification/notificationService');
const { runEscalationEngine } = require('../services/escalation/escalationService');

let mongod;
let manager, leadership, empA, empB, empC, empD;

async function setupBaseData() {
  await Promise.all([
    User.deleteMany({}),
    Task.deleteMany({}),
    TaskCycle.deleteMany({}),
    Notification.deleteMany({}),
    Escalation.deleteMany({}),
    SynchronizationRecord.deleteMany({}),
    IntegrationConfig.deleteMany({}),
  ]);

  await IntegrationConfig.create({
    key: 'global_settings',
    timezone: 'Asia/Kolkata',
    workingDays: [1, 2, 3, 4, 5, 6],
    slaDefaults: {
      managerAlertDelayMinutes: 0,
      managerAckSlaMinutes: 240,
      leadershipEscalationDelayMinutes: 1440,
    },
    simulationMode: { enabled: false },
  });

  const hash = await User.hashPassword('Password@123');
  manager = await User.create({
    employeeId: 'EMP-MGR',
    name: 'Test Manager',
    email: 'mgr@allo-ops.example',
    phone: '+91-90000-00002',
    passwordHash: hash,
    role: 'manager',
  });
  leadership = await User.create({
    employeeId: 'EMP-LEAD',
    name: 'Test Leadership',
    email: 'lead@allo-ops.example',
    phone: '+91-90000-00003',
    passwordHash: hash,
    role: 'leadership',
  });
  empA = await User.create({
    employeeId: 'EMP-A',
    name: 'Employee A',
    email: 'empa@allo-ops.example',
    passwordHash: hash,
    role: 'employee',
    manager: manager._id,
  });
  empB = await User.create({
    employeeId: 'EMP-B',
    name: 'Employee B',
    email: 'empb@allo-ops.example',
    passwordHash: hash,
    role: 'employee',
    manager: manager._id,
  });
  empC = await User.create({
    employeeId: 'EMP-C',
    name: 'Employee C',
    email: 'empc@allo-ops.example',
    passwordHash: hash,
    role: 'employee',
    manager: manager._id,
  });
  empD = await User.create({
    employeeId: 'EMP-D',
    name: 'Employee D',
    email: 'empd@allo-ops.example',
    passwordHash: hash,
    role: 'employee',
    manager: manager._id,
  });
}

describe('Allo AI Operations Manager — 8 Required Assignment Tests', () => {
  before(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
  });

  after(async () => {
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
  });

  beforeEach(async () => {
    await setupBaseData();
  });

  it('Test 1 – Recurring Cycle (7, 15, and 30 day tasks)', async () => {
    const configs = [
      { name: 'Portal Task A', emp: empB, type: 'weekly_7', days: 7, ticket: 'TKT-7001' },
      { name: 'Portal Task B', emp: empC, type: 'biweekly_15', days: 15, ticket: 'TKT-1501' },
      { name: 'Portal Task C', emp: empD, type: 'monthly_30', days: 30, ticket: 'TKT-3001' },
    ];

    for (const cfg of configs) {
      const { task, cycle } = await taskEngine.createTaskWithInitialCycle(
        {
          taskName: cfg.name,
          assignedEmployee: cfg.emp._id,
          manager: manager._id,
          frequencyType: cfg.type,
          frequencyDays: cfg.days,
          initialDueDate: new Date(),
        },
        manager
      );

      const { completedCycle, nextCycle } = await taskEngine.completeTaskCycle({
        cycleId: cycle.cycleId,
        actorUser: cfg.emp,
        ticketId: cfg.ticket,
      });

      assert.equal(completedCycle.status, 'completed');
      assert.ok(completedCycle.completedAt instanceof Date);
      assert.equal(completedCycle.ticketId, cfg.ticket);
      assert.ok(nextCycle);
      assert.equal(nextCycle.cycleNumber, 2);
      assert.equal(nextCycle.status, 'pending');

      const totalCycles = await TaskCycle.countDocuments({ task: task._id });
      assert.equal(totalCycles, 2);
    }
  });

  it('Test 2 – Single-Point Completion & Google Sheets Sync Record', async () => {
    const { cycle } = await taskEngine.createTaskWithInitialCycle(
      {
        taskName: 'Portal Task A',
        assignedEmployee: empB._id,
        manager: manager._id,
        frequencyType: 'weekly_7',
        frequencyDays: 7,
        proofType: 'ticket_id',
        initialDueDate: new Date(),
      },
      manager
    );

    const res = await taskEngine.completeTaskCycle({
      cycleId: cycle.cycleId,
      actorUser: empB,
      ticketId: 'TKT-2026',
    });

    assert.equal(res.completedCycle.ticketId, 'TKT-2026');
    const syncRec = await SynchronizationRecord.findOne({
      targetSystem: 'google_sheets',
      sheetName: 'Task_Cycles',
      entityId: cycle.cycleId,
    });
    assert.ok(syncRec, 'Expected SynchronizationRecord for Google Sheets Task_Cycles');
  });

  it('Test 3 – Daily Task completion without Ticket ID', async () => {
    const { cycle } = await taskEngine.createTaskWithInitialCycle(
      {
        taskName: 'Daily Operations Update',
        assignedEmployee: empA._id,
        manager: manager._id,
        frequencyType: 'daily',
        frequencyDays: 1,
        proofType: 'whatsapp_confirmation',
        initialDueDate: new Date(),
      },
      manager
    );

    const res = await taskEngine.completeTaskCycle({
      cycleId: cycle.cycleId,
      actorUser: empA,
      employeeComments: 'Posted in WhatsApp group',
    });

    assert.equal(res.completedCycle.status, 'completed');
    assert.equal(String(res.completedCycle.completedBy), String(empA._id));
    assert.equal(res.completedCycle.proofVerificationMethod, 'employee_confirmed');
    assert.ok(res.nextCycle);
  });

  it('Test 4 – Same-Day Manager Alert on overdue task', async () => {
    const twoHoursAgo = new Date(Date.now() - 2 * 3600 * 1000);
    const { cycle } = await taskEngine.createTaskWithInitialCycle(
      {
        taskName: 'Portal Task A',
        assignedEmployee: empB._id,
        manager: manager._id,
        frequencyType: 'weekly_7',
        frequencyDays: 7,
        initialDueDate: twoHoursAgo,
        dueTime: '09:00',
      },
      manager
    );

    const summary = await runEscalationEngine(new Date());
    assert.ok(summary.managerAlertsTriggered >= 1);

    const alert = await Notification.findOne({
      cycleId: cycle.cycleId,
      alertType: 'manager_alert',
      channel: 'email',
    });
    assert.ok(alert);
    assert.equal(alert.acknowledgementStatus, 'pending');
  });

  it('Test 5 – Manager Acknowledgement and subsequent task resolution', async () => {
    const pastDue = new Date(Date.now() - 3 * 3600 * 1000);
    const { cycle } = await taskEngine.createTaskWithInitialCycle(
      {
        taskName: 'Portal Task B',
        assignedEmployee: empC._id,
        manager: manager._id,
        frequencyType: 'biweekly_15',
        frequencyDays: 15,
        initialDueDate: pastDue,
        dueTime: '09:00',
      },
      manager
    );

    await runEscalationEngine(new Date());
    const ackRes = await acknowledgeAlert({
      cycleId: cycle.cycleId,
      managerUser: manager,
      comments: 'Checking with Employee C',
    });

    assert.equal(ackRes.cycle.managerAcknowledged, true);
    assert.equal(String(ackRes.cycle.managerAcknowledgedBy), String(manager._id));
    assert.ok(ackRes.cycle.managerAcknowledgedAt);

    const { completedCycle } = await taskEngine.completeTaskCycle({
      cycleId: cycle.cycleId,
      actorUser: empC,
      ticketId: 'TKT-5555',
    });
    assert.equal(completedCycle.status, 'completed');
  });

  it('Test 6 – Leadership Escalation on unresolved overdue & missing manager ack', async () => {
    const twoDaysAgo = new Date(Date.now() - 48 * 3600 * 1000);
    const { cycle } = await taskEngine.createTaskWithInitialCycle(
      {
        taskName: 'Portal Task C',
        assignedEmployee: empD._id,
        manager: manager._id,
        frequencyType: 'monthly_30',
        frequencyDays: 30,
        initialDueDate: twoDaysAgo,
        dueTime: '09:00',
      },
      manager
    );

    await runEscalationEngine(new Date());
    const esc = await Escalation.findOne({ cycleId: cycle.cycleId });
    assert.ok(esc);
    assert.equal(esc.resolutionStatus, 'open');
    assert.equal(esc.managerAcknowledged, false);
  });

  it('Test 7 – Escalation Timing Sequence (Deadline -> Alert -> Ack Window -> Escalation -> Resolution)', async () => {
    const t0 = new Date('2026-01-10T09:00:00+05:30');
    const { cycle } = await taskEngine.createTaskWithInitialCycle(
      {
        taskName: 'Portal Task A',
        assignedEmployee: empB._id,
        manager: manager._id,
        frequencyType: 'weekly_7',
        frequencyDays: 7,
        initialDueDate: t0,
        dueTime: '09:00',
      },
      manager
    );

    // 1. Just after deadline (+10m): Manager Alert fires, no leadership escalation yet
    await runEscalationEngine(new Date(t0.getTime() + 10 * 60000));
    assert.equal(
      await Notification.countDocuments({ cycleId: cycle.cycleId, alertType: 'manager_alert', channel: 'email' }),
      1
    );
    assert.equal(await Escalation.countDocuments({ cycleId: cycle.cycleId }), 0);

    // 2. Past 4h ack SLA (+250m): Leadership escalation fires
    await runEscalationEngine(new Date(t0.getTime() + 250 * 60000));
    const esc = await Escalation.findOne({ cycleId: cycle.cycleId });
    assert.ok(esc);
    assert.equal(esc.triggerReason, 'manager_ack_sla_breach');

    // 3. Employee completes task -> Escalation resolves
    await taskEngine.completeTaskCycle({
      cycleId: cycle.cycleId,
      actorUser: empB,
      ticketId: 'TKT-7777',
    });
    const resolvedEsc = await Escalation.findOne({ cycleId: cycle.cycleId });
    assert.equal(resolvedEsc.resolutionStatus, 'resolved');
    assert.equal(resolvedEsc.escalationStage, 'stage_5_resolved');
  });

  it('Test 8 – Duplicate Prevention across repeated scheduler executions', async () => {
    const twoDaysAgo = new Date(Date.now() - 48 * 3600 * 1000);
    const { task, cycle } = await taskEngine.createTaskWithInitialCycle(
      {
        taskName: 'Portal Task C',
        assignedEmployee: empD._id,
        manager: manager._id,
        frequencyType: 'monthly_30',
        frequencyDays: 30,
        initialDueDate: twoDaysAgo,
        dueTime: '09:00',
      },
      manager
    );

    // Run scheduler 4 times consecutively
    await runEscalationEngine(new Date());
    await runEscalationEngine(new Date());
    await runEscalationEngine(new Date());
    await runEscalationEngine(new Date());

    assert.equal(await TaskCycle.countDocuments({ task: task._id }), 1, 'No duplicate overdue cycles');
    assert.equal(
      await Notification.countDocuments({ cycleId: cycle.cycleId, alertType: 'manager_alert', channel: 'email' }),
      1,
      'No duplicate manager email alerts'
    );
    assert.equal(await Escalation.countDocuments({ cycleId: cycle.cycleId }), 1, 'No duplicate escalations');
  });
});
