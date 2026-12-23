import React, { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { CheckCircle2, Clock, AlertTriangle, AlertOctagon, ListTodo, Bell } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import { Link } from 'react-router-dom';

function MetricCard({ title, value, icon: Icon, accent = 'text-slate-600' }) {
  return (
    <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium text-slate-500">{title}</span>
        <Icon className={`w-4 h-4 ${accent}`} />
      </div>
      <div className="text-2xl font-bold tracking-tight">{value}</div>
    </div>
  );
}

export default function OverviewPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/dashboard/overview')
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="text-sm text-slate-500">Loading operational overview...</div>;
  if (!data) return null;

  const { metrics, statusDistribution, employeePerformance, openEscalations, recentAudits } = data;
  const isEmployee = user?.role === 'employee';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Operations Overview</h1>
          <p className="text-sm text-slate-500">
            Welcome back, {user?.name} ({user?.role})
          </p>
        </div>
        {isEmployee && (
          <Link
            to="/my-tasks"
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium"
          >
            Go to My Pending Tasks
          </Link>
        )}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <MetricCard title={isEmployee ? 'Assigned Tasks' : 'Total Tasks'} value={metrics.totalTasks} icon={ListTodo} accent="text-indigo-600" />
        <MetricCard title="Completed Cycles" value={metrics.completed} icon={CheckCircle2} accent="text-emerald-600" />
        <MetricCard title="Pending Cycles" value={metrics.pending} icon={Clock} accent="text-amber-600" />
        <MetricCard title="Overdue / Escalated" value={metrics.overdue} icon={AlertTriangle} accent="text-rose-600" />
        <MetricCard title="Due Today" value={metrics.dueToday} icon={Clock} accent="text-blue-600" />
        {!isEmployee ? (
          <MetricCard title="Open Escalations" value={metrics.escalations} icon={AlertOctagon} accent="text-rose-600" />
        ) : (
          <MetricCard title="Total Cycles" value={metrics.totalCycles} icon={Bell} accent="text-slate-500" />
        )}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold mb-4">Task Cycle Status Distribution</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={statusDistribution} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={55} outerRadius={85} paddingAngle={3}>
                  {statusDistribution.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex justify-center gap-5 text-xs">
            {statusDistribution.map((s) => (
              <div key={s.name} className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                <span>{s.name}: {s.value}</span>
              </div>
            ))}
          </div>
        </div>

        {!isEmployee && (
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold mb-4">Employee Completion Performance (%)</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={employeePerformance}>
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="completionRate" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {isEmployee && (
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold mb-3">Recent Activity</h2>
            <div className="space-y-2.5 max-h-64 overflow-y-auto">
              {recentAudits.map((a) => (
                <div key={a.eventId} className="text-xs p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 flex justify-between">
                  <span className="font-medium">{a.action}</span>
                  <span className="text-slate-500">{new Date(a.timestamp).toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {!isEmployee && openEscalations?.length > 0 && (
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-rose-600">Active Leadership Escalations</h2>
            <Link to="/escalations" className="text-xs text-indigo-600 hover:underline">
              View all escalations →
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-4">Escalation ID</th>
                  <th className="py-2 pr-4">Task</th>
                  <th className="py-2 pr-4">Employee</th>
                  <th className="py-2 pr-4">Trigger Reason</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {openEscalations.map((e) => (
                  <tr key={e.escalationId}>
                    <td className="py-2.5 pr-4 font-mono">{e.escalationId}</td>
                    <td className="py-2.5 pr-4 font-medium">{e.task?.taskName || e.taskId}</td>
                    <td className="py-2.5 pr-4">{e.employee?.name}</td>
                    <td className="py-2.5 pr-4">{e.triggerReason.replace(/_/g, ' ')}</td>
                    <td className="py-2.5">
                      <StatusBadge status={e.resolutionStatus} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
