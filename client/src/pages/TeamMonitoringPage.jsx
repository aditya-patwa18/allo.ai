import React, { useEffect, useState } from 'react';
import api from '../services/api';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';

export default function TeamMonitoringPage() {
  const { user } = useAuth();
  const [overview, setOverview] = useState(null);
  const [cycles, setCycles] = useState([]);
  const [ackModal, setAckModal] = useState(null);
  const [comments, setComments] = useState('');

  const load = async () => {
    const [oRes, cRes] = await Promise.all([
      api.get('/dashboard/overview'),
      api.get('/tasks/cycles?status=pending,overdue,escalated'),
    ]);
    setOverview(oRes.data);
    setCycles(cRes.data.cycles || []);
  };

  useEffect(() => {
    load();
  }, []);

  const submitAck = async (e) => {
    e.preventDefault();
    await api.post(`/alerts/cycles/${ackModal.cycleId}/acknowledge`, { comments });
    setAckModal(null);
    setComments('');
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Team Monitoring</h1>
        <p className="text-sm text-slate-500">
          Centralized view of employee performance, pending deadlines, and overdue follow-ups.
        </p>
      </div>

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm">
          Employee Performance
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
              <tr>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Total Tasks</th>
                <th className="py-3 px-4">Completed</th>
                <th className="py-3 px-4">Pending</th>
                <th className="py-3 px-4">Overdue</th>
                <th className="py-3 px-4">Completion Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(overview?.employeePerformance || []).map((emp) => (
                <tr key={emp.employeeId}>
                  <td className="py-3 px-4 font-medium">{emp.name}</td>
                  <td className="py-3 px-4">{emp.total}</td>
                  <td className="py-3 px-4 text-emerald-600 font-medium">{emp.completed}</td>
                  <td className="py-3 px-4 text-amber-600 font-medium">{emp.pending}</td>
                  <td className="py-3 px-4 text-rose-600 font-medium">{emp.overdue}</td>
                  <td className="py-3 px-4 font-semibold">{emp.completionRate}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm">
          Pending & Overdue Tasks
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
              <tr>
                <th className="py-3 px-4">Task</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Due Date</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Overdue</th>
                <th className="py-3 px-4">Manager Ack</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {cycles.map((c) => (
                <tr key={c.cycleId}>
                  <td className="py-3 px-4 font-medium">{c.task?.taskName}</td>
                  <td className="py-3 px-4">{c.assignedEmployee?.name}</td>
                  <td className="py-3 px-4">{new Date(c.dueDate).toLocaleDateString()}</td>
                  <td className="py-3 px-4">
                    <StatusBadge status={c.status} />
                  </td>
                  <td className="py-3 px-4 text-rose-600 font-medium">{c.overdueDuration || '—'}</td>
                  <td className="py-3 px-4">
                    {c.managerAcknowledged ? (
                      <StatusBadge status="acknowledged" />
                    ) : (
                      <StatusBadge status="pending" />
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {['manager', 'admin'].includes(user?.role) && !c.managerAcknowledged && (
                      <button
                        onClick={() => setAckModal(c)}
                        className="px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white"
                      >
                        Acknowledge
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {ackModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
            <h3 className="text-base font-bold mb-1">Acknowledge Alert: {ackModal.task?.taskName}</h3>
            <p className="text-xs text-slate-500 mb-4">Cycle {ackModal.cycleId}</p>
            <form onSubmit={submitAck} className="space-y-3">
              <textarea
                rows={3}
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                placeholder="Manager review comments..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setAckModal(null)} className="px-3 py-1.5 rounded-lg border text-xs">
                  Cancel
                </button>
                <button type="submit" className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs">
                  Confirm Acknowledgement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
