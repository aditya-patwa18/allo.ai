const config = require('../config/env');

/**
 * Format a Date into YYYY-MM-DD in the given IANA timezone.
 */
function formatDateInTZ(date, timeZone = config.timezone) {
  const d = new Date(date);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

/**
 * Get day of week (0 = Sunday .. 6 = Saturday) in the given timezone.
 */
function getDayOfWeekInTZ(date, timeZone = config.timezone) {
  const d = new Date(date);
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
  }).format(d);
  const map = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return map[weekday];
}

/**
 * Combine a date (or YYYY-MM-DD) and HH:mm into a Date object.
 * Uses +05:30 offset when timezone is Asia/Kolkata, or local/UTC fallback.
 */
function combineDateAndTime(dateInput, dueTime = '18:00') {
  const dateStr =
    typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)
      ? dateInput
      : formatDateInTZ(dateInput);
  const [hh, mm] = (dueTime || '18:00').split(':').map((n) => parseInt(n, 10));
  const hStr = String(isNaN(hh) ? 18 : hh).padStart(2, '0');
  const mStr = String(isNaN(mm) ? 0 : mm).padStart(2, '0');
  // Default IST (+05:30) for Asia/Kolkata
  if (config.timezone === 'Asia/Kolkata') {
    return new Date(`${dateStr}T${hStr}:${mStr}:00+05:30`);
  }
  return new Date(`${dateStr}T${hStr}:${mStr}:00Z`);
}

function addDays(date, days) {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

/**
 * Calculate the next due date based on recurrence policy.
 * - completion_date: anchor = completedAt
 * - schedule_date: anchor = previousDueDate
 * For daily tasks (frequencyType === 'daily' or frequencyDays === 1),
 * advances to the next configured working day that is not a holiday.
 */
function calculateNextDueDate({
  anchorDate,
  frequencyType,
  frequencyDays,
  dueTime = '18:00',
  workingDays = [1, 2, 3, 4, 5, 6],
  holidays = [],
  timeZone = config.timezone,
}) {
  const holidaySet = new Set(holidays || []);
  const workingSet = new Set(workingDays && workingDays.length ? workingDays : [1, 2, 3, 4, 5, 6]);

  let candidate = addDays(anchorDate, frequencyDays || 1);

  if (frequencyType === 'daily' || frequencyDays === 1) {
    let guard = 0;
    while (guard < 30) {
      const dow = getDayOfWeekInTZ(candidate, timeZone);
      const ymd = formatDateInTZ(candidate, timeZone);
      if (workingSet.has(dow) && !holidaySet.has(ymd)) {
        break;
      }
      candidate = addDays(candidate, 1);
      guard += 1;
    }
  }

  return combineDateAndTime(formatDateInTZ(candidate, timeZone), dueTime);
}

function formatDurationOverdue(overdueSince, now = new Date()) {
  if (!overdueSince) return '0m';
  const diffMs = Math.max(0, now.getTime() - new Date(overdueSince).getTime());
  const mins = Math.floor(diffMs / 60000);
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) return `${days}d ${hours % 24}h`;
  if (hours > 0) return `${hours}h ${mins % 60}m`;
  return `${mins}m`;
}

module.exports = {
  formatDateInTZ,
  getDayOfWeekInTZ,
  combineDateAndTime,
  addDays,
  calculateNextDueDate,
  formatDurationOverdue,
};
