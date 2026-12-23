const nodemailer = require('nodemailer');
const config = require('../../config/env');

class EmailService {
  constructor() {
    this.transporter = null;
  }

  isConfigured() {
    return Boolean(config.email.user && config.email.pass && config.email.host);
  }

  getTransporter() {
    if (!this.isConfigured()) return null;
    if (!this.transporter) {
      this.transporter = nodemailer.createTransport({
        host: config.email.host,
        port: config.email.port,
        secure: config.email.port === 465,
        auth: {
          user: config.email.user,
          pass: config.email.pass,
        },
      });
    }
    return this.transporter;
  }

  getStatus() {
    return {
      configured: this.isConfigured(),
      provider: config.email.provider,
      fromAddress: config.email.from,
      host: config.email.host,
      connectionStatus: this.isConfigured() ? 'configured' : 'not_configured',
    };
  }

  buildManagerOverdueEmail({ managerName, employeeName, taskName, dueDateStr, durationOverdue, cycleId }) {
    const subject = `[ACTION REQUIRED] Overdue Operational Task – ${employeeName}`;
    const body = `Hello ${managerName || 'Manager'},

The following operational task has not been completed within its configured deadline.

Employee: ${employeeName}
Task: ${taskName}
Cycle ID: ${cycleId}
Due Date: ${dueDateStr}
Current Status: Overdue
Time Overdue: ${durationOverdue}

Please review the pending task and acknowledge the notification in the Allo AI Manager Dashboard.

The system will continue monitoring the task and escalate it according to the configured SLA.

Regards,
Allo AI Operations Manager`;
    return { subject, body };
  }

  buildLeadershipEscalationEmail({ employeeName, managerName, taskName, cycleId, dueDateStr, reason }) {
    const subject = `[ESCALATION] Unresolved Operational Task – ${taskName} (${employeeName})`;
    const body = `Hello Leadership Team,

An operational task has breached its escalation SLA and requires leadership visibility.

Task: ${taskName}
Cycle ID: ${cycleId}
Assigned Employee: ${employeeName}
Responsible Manager: ${managerName}
Original Due Date: ${dueDateStr}
Escalation Trigger: ${reason}

Please review this escalation in the Allo AI Leadership Dashboard.

Regards,
Allo AI Operations Manager`;
    return { subject, body };
  }

  async sendEmail({ to, subject, text, html }) {
    const transporter = this.getTransporter();
    if (!transporter) {
      return {
        ok: false,
        status: 'not_configured',
        error: 'SMTP / Gmail credentials (SMTP_USER, SMTP_PASS) are not configured.',
      };
    }

    try {
      const info = await transporter.sendMail({
        from: config.email.from,
        to,
        subject,
        text,
        ...(html ? { html } : {}),
      });
      return {
        ok: true,
        status: 'sent',
        externalMessageId: info.messageId || '',
      };
    } catch (err) {
      return {
        ok: false,
        status: 'failed',
        error: err.message,
      };
    }
  }
}

module.exports = new EmailService();
