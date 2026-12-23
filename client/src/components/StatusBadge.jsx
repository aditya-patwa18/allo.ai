import React from 'react';

const STATUS_MAP = {
  completed: {
    dot: 'bg-emerald-500',
    wrap: 'bg-emerald-50/70 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60',
  },
  sent: {
    dot: 'bg-emerald-500',
    wrap: 'bg-emerald-50/70 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60',
  },
  acknowledged: {
    dot: 'bg-emerald-500',
    wrap: 'bg-emerald-50/70 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60',
  },
  resolved: {
    dot: 'bg-emerald-500',
    wrap: 'bg-emerald-50/70 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60',
  },
  connected: {
    dot: 'bg-emerald-500',
    wrap: 'bg-emerald-50/70 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60',
  },
  api_connected: {
    dot: 'bg-emerald-500',
    wrap: 'bg-emerald-50/70 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60',
  },
  mcp_connected: {
    dot: 'bg-emerald-500',
    wrap: 'bg-emerald-50/70 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60',
  },
  configured: {
    dot: 'bg-emerald-500',
    wrap: 'bg-emerald-50/70 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60',
  },
  synced: {
    dot: 'bg-emerald-500',
    wrap: 'bg-emerald-50/70 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60',
  },
  pending: {
    dot: 'bg-amber-500',
    wrap: 'bg-amber-50/70 text-amber-800 border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60',
  },
  upcoming: {
    dot: 'bg-sky-500',
    wrap: 'bg-sky-50/70 text-sky-700 border-sky-200/80 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/60',
  },
  under_review: {
    dot: 'bg-sky-500',
    wrap: 'bg-sky-50/70 text-sky-700 border-sky-200/80 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/60',
  },
  overdue: {
    dot: 'bg-red-500',
    wrap: 'bg-red-50/70 text-red-700 border-red-200/80 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800/60',
  },
  escalated: {
    dot: 'bg-red-600',
    wrap: 'bg-red-50/70 text-red-700 border-red-200/80 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800/60',
  },
  open: {
    dot: 'bg-red-500',
    wrap: 'bg-red-50/70 text-red-700 border-red-200/80 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800/60',
  },
  failed: {
    dot: 'bg-red-500',
    wrap: 'bg-red-50/70 text-red-700 border-red-200/80 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800/60',
  },
  not_configured: {
    dot: 'bg-zinc-400',
    wrap: 'bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
  },
  cancelled: {
    dot: 'bg-zinc-400',
    wrap: 'bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
  },
  inactive: {
    dot: 'bg-zinc-400',
    wrap: 'bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
  },
};

export default function StatusBadge({ status }) {
  const key = String(status || 'pending').toLowerCase();
  const style = STATUS_MAP[key] || STATUS_MAP.pending;
  const label = String(status || '').replace(/_/g, ' ');

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium border capitalize whitespace-nowrap ${style.wrap}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
      {label}
    </span>
  );
}
