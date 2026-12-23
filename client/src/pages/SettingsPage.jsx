import React, { useEffect, useState } from 'react';
import api from '../services/api';
import StatusBadge from '../components/StatusBadge';

export default function SettingsPage() {
  const [settings, setSettings] = useState(null);
  const [users, setUsers] = useState([]);
  const [audits, setAudits] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [savedMsg, setSavedMsg] = useState('');

  const load = async () => {
    const [sRes, uRes, aRes, jRes] = await Promise.all([
      api.get('/admin/settings'),
      api.get('/admin/users'),
      api.get('/admin/audit-logs'),
      api.get('/admin/jobs'),
    ]);
    setSettings(sRes.data.settings);
    setUsers(uRes.data.users || []);
    setAudits(aRes.data.logs || []);
    setJobs(jRes.data.jobs || []);
  };

  useEffect(() => {
    load();
  }, []);

  const saveSettings = async (e) => {
    e.preventDefault();
    await api.put('/admin/settings', settings);
    setSavedMsg('Settings saved successfully.');
    setTimeout(() => setSavedMsg(''), 3000);
  };

  if (!settings) return <div className="text-sm text-slate-500">Loading settings...</div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">System Settings & Audit Trail</h1>
        <p className="text-sm text-slate-500">Configure SLAs, simulation mode, users, and inspect system logs.</p>
      </div>

      {savedMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
          {savedMsg}
        </div>
      )}

      <form
        onSubmit={saveSettings}
        className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
      >
        <h2 className="text-sm font-semibold">SLA & Simulation Configuration</h2>
        <div className="grid md:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block font-medium mb-1">Timezone</label>
            <input
              value={settings.timezone}
              onChange={(e) => setSettings({ ...settings, timezone: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Manager Ack SLA (Minutes)</label>
            <input
              type="number"
              value={settings.slaDefaults?.managerAckSlaMinutes || 240}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  slaDefaults: { ...settings.slaDefaults, managerAckSlaMinutes: Number(e.target.value) },
                })
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Leadership Escalation SLA (Minutes)</label>
            <input
              type="number"
              value={settings.slaDefaults?.leadershipEscalationDelayMinutes || 1440}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  slaDefaults: {
                    ...settings.slaDefaults,
                    leadershipEscalationDelayMinutes: Number(e.target.value),
                  },
                })
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs font-medium">
          <input
            type="checkbox"
            checked={Boolean(settings.simulationMode?.enabled)}
            onChange={(e) =>
              setSettings({
                ...settings,
                simulationMode: { ...settings.simulationMode, enabled: e.target.checked },
              })
            }
          />
          Enable Development Simulation Mode (shortens SLA windows for fast end-to-end testing)
        </label>

        <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-medium">
          Save Configuration
        </button>
      </form>

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm">
          Users & Roles ({users.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
              <tr>
                <th className="py-2.5 px-4">ID</th>
                <th className="py-2.5 px-4">Name</th>
                <th className="py-2.5 px-4">Email</th>
                <th className="py-2.5 px-4">Role</th>
                <th className="py-2.5 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {users.map((u) => (
                <tr key={u.employeeId}>
                  <td className="py-2.5 px-4 font-mono">{u.employeeId}</td>
                  <td className="py-2.5 px-4 font-medium">{u.name}</td>
                  <td className="py-2.5 px-4">{u.email}</td>
                  <td className="py-2.5 px-4 capitalize">{u.role}</td>
                  <td className="py-2.5 px-4">
                    <StatusBadge status={u.activeStatus ? 'completed' : 'inactive'} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm">
            Recent System Audit Logs
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {audits.slice(0, 30).map((a) => (
              <div key={a.eventId} className="px-4 py-2.5 flex justify-between gap-3">
                <div>
                  <span className="font-mono font-medium">{a.action}</span>{' '}
                  <span className="text-slate-500">({a.entityType}:{a.entityId})</span>
                </div>
                <span className="text-slate-400 shrink-0">{new Date(a.timestamp).toLocaleTimeString()}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm">
            Scheduler Job Executions
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {jobs.slice(0, 20).map((j) => (
              <div key={j.jobId} className="px-4 py-2.5 flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium">{j.jobName}</div>
                  <div className="text-slate-500">{j.trigger}</div>
                </div>
                <StatusBadge status={j.status} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
