import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, AlertTriangle, CheckSquare } from 'lucide-react';
import api from '../services/api';
import StatusBadge from '../components/StatusBadge';

export default function MyTasksPage() {
  const [cycles, setCycles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCycle, setSelectedCycle] = useState(null);
  const [ticketId, setTicketId] = useState('');
  const [proofRef, setProofRef] = useState('');
  const [comments, setComments] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const fetchCycles = () => {
    setLoading(true);
    api
      .get('/tasks/cycles')
      .then((res) => setCycles(res.data.cycles || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchCycles();
  }, []);

  const openCycles = cycles.filter((c) => ['pending', 'overdue', 'escalated'].includes(c.status));
  const completedCycles = cycles.filter((c) => c.status === 'completed');

  const handleComplete = async (e) => {
    e.preventDefault();
    if (!selectedCycle) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.post(`/tasks/cycles/${selectedCycle.cycleId}/complete`, {
        ticketId,
        proofReference: proofRef,
        employeeComments: comments,
      });
      setFeedback({
        type: 'success',
        text: `Completed ${res.data.completedCycle.cycleId}. Next cycle ${res.data.nextCycle?.cycleId || ''} scheduled automatically.`,
      });
      setSelectedCycle(null);
      setTicketId('');
      setProofRef('');
      setComments('');
      fetchCycles();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.error || 'Failed to complete task cycle',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">My Tasks</h1>
        <p className="text-sm text-slate-500">
          Complete your assigned recurring tasks from one place. Next cycles and Google Sheets records update automatically.
        </p>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl text-sm border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500 flex items-center justify-between">
            Total Cycles <CheckSquare className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-bold mt-1">{cycles.length}</div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500 flex items-center justify-between">
            Pending / Open <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold mt-1">{openCycles.length}</div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500 flex items-center justify-between">
            Overdue <AlertTriangle className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-bold mt-1">
            {cycles.filter((c) => ['overdue', 'escalated'].includes(c.status)).length}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500 flex items-center justify-between">
            Completed <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold mt-1">{completedCycles.length}</div>
        </div>
      </div>

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm">
          My Pending & Overdue Tasks
        </div>
        {loading ? (
          <div className="p-5 text-sm text-slate-500">Loading tasks...</div>
        ) : openCycles.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">All assigned tasks are completed!</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                <tr>
                  <th className="py-3 px-4">Task</th>
                  <th className="py-3 px-4">Cycle</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4">Frequency</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Required Proof</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {openCycles.map((c) => (
                  <tr key={c.cycleId}>
                    <td className="py-3 px-4 font-medium">{c.task?.taskName}</td>
                    <td className="py-3 px-4 font-mono">{c.cycleId}</td>
                    <td className="py-3 px-4">
                      {new Date(c.dueDate).toLocaleDateString()} {c.dueTime}
                      {c.overdueDuration && (
                        <span className="ml-1.5 text-rose-600 font-medium">({c.overdueDuration} overdue)</span>
                      )}
                    </td>
                    <td className="py-3 px-4">Every {c.task?.frequencyDays} day(s)</td>
                    <td className="py-3 px-4">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="py-3 px-4 capitalize">{c.task?.proofType?.replace(/_/g, ' ')}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => {
                          setSelectedCycle(c);
                          setTicketId('');
                          setProofRef('');
                          setComments('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium"
                      >
                        Complete Task
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedCycle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-2xl">
            <h3 className="text-base font-bold mb-1">Complete: {selectedCycle.task?.taskName}</h3>
            <p className="text-xs text-slate-500 mb-4">Cycle {selectedCycle.cycleId}</p>

            <form onSubmit={handleComplete} className="space-y-4">
              {selectedCycle.task?.proofType === 'ticket_id' ? (
                <div>
                  <label className="block text-xs font-medium mb-1">Portal Ticket ID *</label>
                  <input
                    required
                    value={ticketId}
                    onChange={(e) => setTicketId(e.target.value)}
                    placeholder="e.g., TKT-1042"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium mb-1">
                    WhatsApp Message Link / Reference (Optional)
                  </label>
                  <input
                    value={proofRef}
                    onChange={(e) => setProofRef(e.target.value)}
                    placeholder="Optional WhatsApp message link or reference"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Recorded as employee-confirmed unless WhatsApp MCP group verification is connected.
                  </p>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium mb-1">Comments (Optional)</label>
                <textarea
                  rows={3}
                  value={comments}
                  onChange={(e) => setComments(e.target.value)}
                  placeholder="Any operational notes..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedCycle(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
                >
                  {submitting ? 'Submitting...' : 'Mark as Completed'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
