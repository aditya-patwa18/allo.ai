import React, { useEffect, useState } from 'react';
import api from '../services/api';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';

export default function ManagerAlertsPage() {
  const { user } = useAuth();
  const [alerts, setAlerts] = useState([]);
  const [ackTarget, setAckTarget] = useState(null);
  const [comments, setComments] = useState('');

  const load = () => {
    api.get('/alerts').then((res) => setAlerts(res.data.alerts || []));
  };

  useEffect(() => {
    load();
  }, []);

  const handleAck = async (e) => {
    e.preventDefault();
    await api.post(`/alerts/${ackTarget.alertId}/acknowledge`, { comments });
    setAckTarget(null);
    setComments('');
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Manager Alerts</h1>
        <p className="text-sm text-slate-500">
          Notification delivery log and manager acknowledgement tracking.
        </p>
      </div>

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
            <tr>
              <th className="py-3 px-4">Alert ID</th>
              <th className="py-3 px-4">Cycle</th>
              <th className="py-3 px-4">Type</th>
              <th className="py-3 px-4">Channel</th>
              <th className="py-3 px-4">Recipient</th>
              <th className="py-3 px-4">Delivery</th>
              <th className="py-3 px-4">Acknowledgement</th>
              <th className="py-3 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {alerts.map((a) => (
              <tr key={a.alertId}>
                <td className="py-3 px-4 font-mono">{a.alertId}</td>
                <td className="py-3 px-4 font-mono">{a.cycleId}</td>
                <td className="py-3 px-4 capitalize">{a.alertType.replace(/_/g, ' ')}</td>
                <td className="py-3 px-4 uppercase">{a.channel}</td>
                <td className="py-3 px-4">{a.recipientName || a.recipientAddress}</td>
                <td className="py-3 px-4">
                  <StatusBadge status={a.deliveryStatus} />
                </td>
                <td className="py-3 px-4">
                  <StatusBadge status={a.acknowledgementStatus} />
                </td>
                <td className="py-3 px-4 text-right">
                  {['manager', 'admin'].includes(user?.role) && a.acknowledgementStatus === 'pending' && (
                    <button
                      onClick={() => setAckTarget(a)}
                      className="px-2.5 py-1 rounded-md bg-indigo-600 text-white hover:bg-indigo-700"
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

      {ackTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
            <h3 className="text-base font-bold mb-1">Acknowledge {ackTarget.alertId}</h3>
            <p className="text-xs text-slate-500 mb-4">Cycle {ackTarget.cycleId}</p>
            <form onSubmit={handleAck} className="space-y-3">
              <textarea
                rows={3}
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                placeholder="Enter manager review comments..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setAckTarget(null)} className="px-3 py-1.5 rounded-lg border text-xs">
                  Cancel
                </button>
                <button type="submit" className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs">
                  Save Acknowledgement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
