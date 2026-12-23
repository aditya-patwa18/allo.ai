import React, { useEffect, useState } from 'react';
import {
  RefreshCw,
  Play,
  Calendar,
  Sheet,
  MessageSquare,
  Mail,
  Bot,
  CheckCircle2,
  AlertTriangle,
  XCircle,
} from 'lucide-react';
import api from '../services/api';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';

function formatSyncFeedback(label, data) {
  if (label === 'Calendar Sync') {
    const cycles = data.results || [];
    const events = cycles.flatMap((cycle) =>
      (cycle.results || []).map((result) => ({ ...result, cycleId: cycle.cycleId }))
    );
    const failed = events.filter((event) => !event.ok);
    const successful = events.filter((event) => event.ok).length;

    return {
      kind: failed.length ? 'warning' : 'success',
      title: failed.length ? 'Calendar sync needs attention' : 'Calendar sync finished',
      details: [
        `${cycles.length} task cycles checked · ${successful} events synced · ${failed.length} failed`,
        ...(cycles.length > 0 && events.length === 0
          ? ['No new calendar changes were needed for these cycles.']
          : []),
        ...failed.slice(0, 5).map(
          (event) => `${event.cycleId}${event.type ? ` · ${event.type.replace(/_/g, ' ')}` : ''}: ${event.error || event.status || 'Sync failed'}`
        ),
      ],
    };
  }

  if (label === 'Scheduler Run') {
    const summary = data.summary || {};
    const escalation = summary.escalation || {};
    const reminders = summary.reminders || {};
    const sheets = summary.sheets || {};
    const calendar = reminders.calendar;
    const calendarFailures = calendar?.failedEvents || 0;
    const sheetFailed = sheets.ok === false;

    return {
      kind: sheetFailed || calendarFailures ? 'warning' : 'success',
      title: sheetFailed || calendarFailures ? 'Scheduler finished with warnings' : 'Scheduler finished successfully',
      details: [
        `SLA checks: ${escalation.checkedCycles || 0} cycles checked · ${escalation.markedOverdue || 0} marked overdue · ${escalation.createdCycles || 0} new cycles`,
        `Due-soon reminders: ${reminders.checkedUpcoming || 0} cycles checked · ${reminders.remindersSent || 0} notifications sent`,
        ...(calendar
          ? [`Calendar: ${calendar.checkedCycles || 0} cycles checked · ${calendar.syncedEvents || 0} events synced · ${calendarFailures} failed`]
          : ['Calendar events were not part of this scheduler run. Use “Sync Calendar” to sync them.']),
        `Google Sheets: ${sheets.status || 'not reported'}${sheets.counts ? ` · ${sheets.counts.cycles || 0} cycles synced` : ''}`,
        ...(calendar?.errors || []).slice(0, 5).map(
          (error) => `${error.cycleId}${error.eventType ? ` · ${error.eventType.replace(/_/g, ' ')}` : ''}: ${error.error}`
        ),
        ...(sheetFailed ? [sheets.message || sheets.error || 'Google Sheets sync did not complete.'] : []),
      ],
    };
  }

  const isSuccessful = data.ok !== false && data.status !== 'failed' && data.status !== 'not_configured';
  return {
    kind: isSuccessful ? 'success' : 'warning',
    title: isSuccessful ? `${label} finished` : `${label} needs attention`,
    details: [
      data.message || data.error || (data.status ? `Status: ${data.status.replace(/_/g, ' ')}` : 'The request completed.'),
      ...(data.counts
        ? Object.entries(data.counts).map(([name, count]) => `${name}: ${count}`)
        : []),
    ],
  };
}

function CalendarEventCell({ eventId }) {
  return eventId ? (
    <span className="calendar-event-cell">
      <span className="calendar-event-synced">Synced</span>
      <code className="calendar-event-id" title={eventId}>{eventId}</code>
    </span>
  ) : (
    <span className="calendar-event-missing">Not synced</span>
  );
}

export default function IntegrationsCalendarPage({ mode = 'integrations' }) {
  const { user } = useAuth();
  const [status, setStatus] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [busyAction, setBusyAction] = useState('');

  const load = async () => {
    const res = await api.get('/admin/integrations/status');
    setStatus(res.data);
    setLoadError('');
  };

  useEffect(() => {
    load().catch((err) => setLoadError(err.response?.data?.error || err.message));
  }, []);

  const triggerSync = async (endpoint, label) => {
    setBusy(true);
    setBusyAction(label);
    setFeedback(null);
    let response;
    try {
      response = await api.post(endpoint);
    } catch (err) {
      setFeedback({
        kind: 'error',
        title: `${label} failed`,
        details: [err.response?.data?.error || err.message],
      });
      setBusy(false);
      setBusyAction('');
      return;
    }

    setFeedback(formatSyncFeedback(label, response.data));
    try {
      await load();
    } catch (err) {
      setLoadError(err.response?.data?.error || err.message);
    } finally {
      setBusy(false);
      setBusyAction('');
    }
  };

  if (!status) {
    return (
      <div className="text-sm text-slate-500">
        {loadError ? `Unable to load integration status: ${loadError}` : 'Checking integration status...'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {mode === 'calendar' ? 'Calendar & Reminders' : 'Integrations & Automation Health'}
          </h1>
          <p className="text-sm text-slate-500">
            Live connection status for Google Sheets, Google Calendar MCP, WhatsApp MCP, Email, and AI Agent.
          </p>
        </div>
        {['admin', 'manager'].includes(user?.role) && (
          <div className="flex flex-wrap gap-2">
            <button
              disabled={busy}
              onClick={() => triggerSync('/admin/integrations/sheets/sync', 'Google Sheets Sync')}
              className="calendar-action-button flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium"
            >
              <RefreshCw className={`w-3.5 h-3.5${busyAction === 'Google Sheets Sync' ? ' animate-spin' : ''}`} />
              {busyAction === 'Google Sheets Sync' ? 'Syncing Sheets…' : 'Sync Sheets'}
            </button>
            <button
              disabled={busy}
              onClick={() => triggerSync('/admin/integrations/calendar/sync', 'Calendar Sync')}
              className="calendar-action-button flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium"
            >
              <Calendar className="w-3.5 h-3.5" />
              {busyAction === 'Calendar Sync' ? 'Syncing Calendar…' : 'Sync Calendar'}
            </button>
            <button
              disabled={busy}
              onClick={() => triggerSync('/admin/scheduler/run', 'Scheduler Run')}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700"
            >
              <Play className="w-3.5 h-3.5" />
              {busyAction === 'Scheduler Run' ? 'Running Scheduler…' : 'Run Scheduler Now'}
            </button>
          </div>
        )}
      </div>

      {loadError && (
        <div className="sync-feedback sync-feedback-warning" role="status">
          Could not refresh integration status: {loadError}
        </div>
      )}

      {mode === 'calendar' && (
        <section className="calendar-connection-card">
          <div className="calendar-connection-icon"><Calendar className="w-4 h-4" /></div>
          <div className="calendar-connection-copy">
            <div className="calendar-connection-title">Google Calendar connection</div>
            <div className="calendar-connection-meta">
              Account: {status.calendar.connectedAccount || 'Not configured'}
              <span>Failed events: {status.calendar.failedEventsCount}</span>
            </div>
            {status.calendar.mcpError && <div className="calendar-connection-error">{status.calendar.mcpError}</div>}
          </div>
          <StatusBadge status={status.calendar.connectionStatus} />
        </section>
      )}

      {feedback && (
        <section className={`sync-feedback sync-feedback-${feedback.kind}`} role={feedback.kind === 'success' ? 'status' : 'alert'}>
          <div className="sync-feedback-icon">
            {feedback.kind === 'success' ? (
              <CheckCircle2 className="w-5 h-5" />
            ) : feedback.kind === 'warning' ? (
              <AlertTriangle className="w-5 h-5" />
            ) : (
              <XCircle className="w-5 h-5" />
            )}
          </div>
          <div className="sync-feedback-content">
            <h2>{feedback.title}</h2>
            <ul>
              {feedback.details.map((detail, index) => <li key={index}>{detail}</li>)}
            </ul>
          </div>
        </section>
      )}

      {mode !== 'calendar' && (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-sm">
                <Sheet className="w-4 h-4 text-emerald-600" /> Google Sheets API
              </div>
              <StatusBadge status={status.sheets.lastSyncStatus} />
            </div>
            <div className="text-xs text-slate-500">
              Spreadsheet ID: <span className="font-mono">{status.sheets.spreadsheetId || 'Not set'}</span>
            </div>
            <div className="text-xs text-slate-500">
              Pending Sync Records: {status.sheets.pendingSyncCount}
            </div>
          </div>

          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-sm">
                <Calendar className="w-4 h-4 text-blue-600" /> Google Calendar MCP
              </div>
              <StatusBadge status={status.calendar.connectionStatus} />
            </div>
            <div className="text-xs text-slate-500">
              Account: {status.calendar.connectedAccount || 'Not configured'}
            </div>
            <div className="text-xs text-slate-500">
              Failed Events: {status.calendar.failedEventsCount}
            </div>
          </div>

          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-sm">
                <MessageSquare className="w-4 h-4 text-emerald-600" /> WhatsApp MCP
              </div>
              <StatusBadge status={status.whatsapp.connectionStatus} />
            </div>
            <div className="text-xs text-slate-500">
              Ops Group: {status.whatsapp.operationsGroupName}
            </div>
            <div className="text-xs text-slate-500">
              Authorized Phones: {status.whatsapp.authorizedEmployeePhones?.length || 0}
            </div>
          </div>

          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-sm">
                <Mail className="w-4 h-4 text-indigo-600" /> Email / Gmail SMTP
              </div>
              <StatusBadge status={status.email.connectionStatus} />
            </div>
            <div className="text-xs text-slate-500">Provider: {status.email.provider}</div>
            <div className="text-xs text-slate-500 truncate">From: {status.email.fromAddress}</div>
          </div>

          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-sm">
                <Bot className="w-4 h-4 text-purple-600" /> AI Agent Provider
              </div>
              <StatusBadge status={status.ai.llmConnected ? 'connected' : 'pending'} />
            </div>
            <div className="text-xs text-slate-500">
              Provider: {status.ai.provider} ({status.ai.model})
            </div>
            <div className="text-xs text-slate-500">Active Mode: {status.ai.mode}</div>
          </div>
        </div>
      )}

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm">
          Upcoming Task Reminders & Calendar Sync State
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
              <tr>
                <th className="py-3 px-4">Cycle ID</th>
                <th className="py-3 px-4">Task</th>
                <th className="py-3 px-4">Due Date</th>
                <th className="py-3 px-4">Reminder Event ID</th>
                <th className="py-3 px-4">Deadline Event ID</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(status.upcomingCalendarReminders || []).map((r) => (
                <tr key={r.cycleId}>
                  <td className="py-3 px-4 font-mono">{r.cycleId}</td>
                  <td className="py-3 px-4 font-medium">{r.taskName}</td>
                  <td className="py-3 px-4">
                    {new Date(r.dueDate).toLocaleDateString()} {r.dueTime}
                  </td>
                  <td className="py-3 px-4"><CalendarEventCell eventId={r.calendarEventIds?.employeeReminderEventId} /></td>
                  <td className="py-3 px-4"><CalendarEventCell eventId={r.calendarEventIds?.deadlineEventId} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
