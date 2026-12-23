import React, { useEffect, useState } from 'react';
import api from '../services/api';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';

export default function EscalationsPage() {
  const { user } = useAuth();
  const [escalations, setEscalations] = useState([]);
  const [selected, setSelected] = useState(null);
  const [comment, setComment] = useState('');

  const load = () => {
    api.get('/escalations').then((res) => setEscalations(res.data.escalations || []));
  };

  useEffect(() => {
    load();
  }, []);

  const addComment = async (e) => {
    e.preventDefault();
    if (!comment.trim()) return;
    await api.post(`/escalations/${selected.escalationId}/comment`, { text: comment });
    setComment('');
    load();
    setSelected(null);
  };

  const updateStatus = async (escId, resolutionStatus) => {
    await api.patch(`/escalations/${escId}/status`, { resolutionStatus });
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Leadership Escalations</h1>
        <p className="text-sm text-slate-500">
          Critical unresolved operational tasks escalated due to SLA or manager acknowledgement breaches.
        </p>
      </div>

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
            <tr>
              <th className="py-3 px-4">Escalation ID</th>
              <th className="py-3 px-4">Task</th>
              <th className="py-3 px-4">Employee</th>
              <th className="py-3 px-4">Manager</th>
              <th className="py-3 px-4">Time Since Overdue</th>
              <th className="py-3 px-4">Manager Ack</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {escalations.map((e) => (
              <tr key={e.escalationId}>
                <td className="py-3 px-4 font-mono">{e.escalationId}</td>
                <td className="py-3 px-4 font-medium">{e.task?.taskName || e.taskId}</td>
                <td className="py-3 px-4">{e.employee?.name}</td>
                <td className="py-3 px-4">{e.manager?.name}</td>
                <td className="py-3 px-4 text-rose-600 font-medium">{e.timeSinceFirstOverdue}</td>
                <td className="py-3 px-4">{e.managerAcknowledged ? 'Yes' : 'No'}</td>
                <td className="py-3 px-4">
                  <StatusBadge status={e.resolutionStatus} />
                </td>
                <td className="py-3 px-4 text-right space-x-2">
                  <button
                    onClick={() => setSelected(e)}
                    className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700"
                  >
                    Review
                  </button>
                  {['leadership', 'admin'].includes(user?.role) && e.resolutionStatus !== 'resolved' && (
                    <button
                      onClick={() => updateStatus(e.escalationId, 'resolved')}
                      className="px-2.5 py-1 rounded-md bg-emerald-600 text-white"
                    >
                      Mark Resolved
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div>
              <h3 className="text-base font-bold">{selected.escalationId} — {selected.task?.taskName}</h3>
              <p className="text-xs text-slate-500">
                Trigger: {selected.triggerReason.replace(/_/g, ' ')} • Cycle {selected.cycleId}
              </p>
            </div>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {(selected.leadershipComments || []).map((c, i) => (
                <div key={i} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 text-xs">
                  <div className="font-semibold">{c.authorName}</div>
                  <div>{c.text}</div>
                </div>
              ))}
            </div>
            <form onSubmit={addComment} className="space-y-3">
              <textarea
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Add leadership review comment..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setSelected(null)} className="px-3 py-1.5 rounded-lg border text-xs">
                  Close
                </button>
                <button type="submit" className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs">
                  Add Comment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
