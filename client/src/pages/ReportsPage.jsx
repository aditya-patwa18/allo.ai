import React, { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Download } from 'lucide-react';
import api from '../services/api';

export default function ReportsPage() {
  const [report, setReport] = useState(null);
  const [status, setStatus] = useState('');

  const load = () => {
    const q = status ? `?status=${status}` : '';
    api.get(`/dashboard/reports${q}`).then((res) => setReport(res.data));
  };

  useEffect(() => {
    load();
  }, [status]);

  const downloadCsv = async () => {
    const res = await api.get(`/dashboard/reports?format=csv${status ? `&status=${status}` : ''}`, {
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'allo-ai-operations-report.csv';
    a.click();
  };

  if (!report) return <div className="text-sm text-slate-500">Generating analytics...</div>;

  const { summary, employeeBreakdown } = report;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Reports & Analytics</h1>
          <p className="text-sm text-slate-500">Live operational KPIs computed from task cycles and SLA logs.</p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          >
            <option value="">All Statuses</option>
            <option value="completed">Completed</option>
            <option value="pending">Pending</option>
            <option value="overdue">Overdue</option>
            <option value="escalated">Escalated</option>
          </select>
          <button
            onClick={downloadCsv}
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Overall Completion</div>
          <div className="text-2xl font-bold mt-1">{summary.overallCompletionRate}%</div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Overdue Cycles</div>
          <div className="text-2xl font-bold mt-1 text-rose-600">{summary.overdueCount}</div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Total Escalations</div>
          <div className="text-2xl font-bold mt-1">{summary.escalationsCount}</div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Avg Completion Time</div>
          <div className="text-2xl font-bold mt-1">{summary.avgCompletionHours}h</div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Avg Manager Ack</div>
          <div className="text-2xl font-bold mt-1">{summary.avgAckMinutes}m</div>
        </div>
      </div>

      <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <h2 className="text-sm font-semibold mb-4">Employee-Wise Completion Rate (%)</h2>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={employeeBreakdown}>
              <XAxis dataKey="name" tick={{ fontSize: 12 }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
              <Tooltip />
              <Bar dataKey="completionRate" fill="#10b981" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
