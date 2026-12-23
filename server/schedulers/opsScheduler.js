const cron = require('node-cron');
const config = require('../config/env');
const JobExecution = require('../models/JobExecution');
const TaskCycle = require('../models/TaskCycle');
const { generateId } = require('../utils/idGenerator');
const { runEscalationEngine } = require('../services/escalation/escalationService');
const { sendIdempotentNotification } = require('../services/notification/notificationService');
const calendarService = require('../services/calendar/calendarService');
const { sheetsService } = require('../services/googleSheets/sheetsService');
const { formatDateInTZ } = require('../utils/dateUtils');

class OpsScheduler {
  constructor() {
    this.jobs = [];
    this.isRunning = false;
  }

  async executeJob(jobName, trigger = 'cron', fn) {
    const jobExec = await JobExecution.create({
      jobId: generateId('JOB'),
      jobName,
      trigger,
      status: 'running',
      startedAt: new Date(),
    });
    try {
      const summary = await fn();
      jobExec.status = 'completed';
      jobExec.finishedAt = new Date();
      jobExec.summary = summary || {};
      await jobExec.save();
      return jobExec;
    } catch (err) {
      jobExec.status = 'failed';
      jobExec.finishedAt = new Date();
      jobExec.error = err.message;
      await jobExec.save();
      throw err;
    }
  }

  async sendPreDeadlineReminders(now = new Date()) {
    const upcomingWindow = new Date(now.getTime() + 24 * 3600 * 1000);
    const cycles = await TaskCycle.find({
      status: 'pending',
      dueDate: { $gt: now, $lte: upcomingWindow },
    }).populate('task assignedEmployee');

    let remindersSent = 0;
    const calendarSync = {
      checkedCycles: 0,
      syncedEvents: 0,
      failedEvents: 0,
      errors: [],
    };
    for (const cycle of cycles) {
      const task = cycle.task;
      if (!task || !task.activeStatus || !cycle.assignedEmployee) continue;

      if (task.escalationConfig?.notifyChannels?.whatsapp !== false && cycle.assignedEmployee.phone) {
        const res = await sendIdempotentNotification({
          cycle,
          alertType: 'employee_reminder',
          recipient: cycle.assignedEmployee,
          recipientName: cycle.assignedEmployee.name,
          recipientAddress: cycle.assignedEmployee.phone,
          channel: 'whatsapp',
          message: `Reminder: "${task.taskName}" (${cycle.cycleId}) is due on ${formatDateInTZ(cycle.dueDate)} at ${cycle.dueTime}.`,
          idempotencyKey: `EMP_WA_REM:${cycle.cycleId}`,
        });
        if (!res.skipped) remindersSent += 1;
      }

      if (task.escalationConfig?.notifyChannels?.calendar !== false) {
        calendarSync.checkedCycles += 1;
        try {
          const results = await calendarService.syncCycleReminders(cycle, task);
          for (const result of results) {
            if (result.ok) {
              calendarSync.syncedEvents += 1;
            } else {
              calendarSync.failedEvents += 1;
              if (calendarSync.errors.length < 10) {
                calendarSync.errors.push({
                  cycleId: cycle.cycleId,
                  eventType: result.type,
                  error: result.error || result.status || 'Calendar sync failed',
                });
              }
            }
          }
        } catch (err) {
          calendarSync.failedEvents += 1;
          if (calendarSync.errors.length < 10) {
            calendarSync.errors.push({ cycleId: cycle.cycleId, error: err.message });
          }
        }
      }
    }
    return { checkedUpcoming: cycles.length, remindersSent, calendar: calendarSync };
  }

  async runAllNow(trigger = 'manual', now = new Date()) {
    if (this.isRunning) {
      return { skipped: true, reason: 'Scheduler cycle already in progress' };
    }
    this.isRunning = true;
    try {
      const escalationSummary = await this.executeJob('escalation_and_cycles', trigger, () =>
        runEscalationEngine(now)
      );
      const reminderSummary = await this.executeJob('pre_deadline_reminders', trigger, () =>
        this.sendPreDeadlineReminders(now)
      );
      const sheetsSummary = await this.executeJob('google_sheets_sync', trigger, () =>
        sheetsService.syncAllToSheets()
      );
      return {
        escalation: escalationSummary.summary,
        reminders: reminderSummary.summary,
        sheets: sheetsSummary.summary,
      };
    } finally {
      this.isRunning = false;
    }
  }

  start() {
    if (this.jobs.length > 0) return;

    // Every 2 minutes: run cycle maintenance, reminders, manager alerts, and escalations
    const mainJob = cron.schedule(
      '*/2 * * * *',
      async () => {
        try {
          await this.executeJob('escalation_and_cycles', 'cron', () => runEscalationEngine(new Date()));
          await this.executeJob('pre_deadline_reminders', 'cron', () =>
            this.sendPreDeadlineReminders(new Date())
          );
        } catch (err) {
          console.error('[Scheduler Error]', err.message);
        }
      },
      { timezone: config.timezone }
    );

    // Every 15 minutes: reconcile Google Sheets
    const syncJob = cron.schedule(
      '*/15 * * * *',
      async () => {
        try {
          await this.executeJob('google_sheets_sync', 'cron', () => sheetsService.syncAllToSheets());
        } catch (err) {
          console.error('[Sheets Sync Scheduler Error]', err.message);
        }
      },
      { timezone: config.timezone }
    );

    this.jobs.push(mainJob, syncJob);
    console.log(`[OpsScheduler] Started in timezone ${config.timezone}`);
  }

  stop() {
    for (const j of this.jobs) j.stop();
    this.jobs = [];
  }
}

module.exports = new OpsScheduler();
