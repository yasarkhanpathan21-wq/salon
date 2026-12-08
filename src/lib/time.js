// All salon dates and times use India Standard Time (Asia/Kolkata).
export const SALON_TIMEZONE = 'Asia/Kolkata';

/**
 * Returns today's date in Asia/Kolkata as 'YYYY-MM-DD'.
 */
export function getTodayIST() {
  // 'en-CA' locale formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: SALON_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/**
 * Adds a number of days to a 'YYYY-MM-DD' string and returns 'YYYY-MM-DD'.
 * Uses UTC calendar math so local browser timezone never shifts the date.
 */
export function addDaysToDateStr(dateStr, days) {
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns an array of 'YYYY-MM-DD' strings for the last N days ending today (IST).
 */
export function getLastNDaysIST(count) {
  const today = getTodayIST();
  const days = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    days.push(addDaysToDateStr(today, -i));
  }
  return days;
}

/**
 * Converts 'HH:MM' or 'HH:MM:SS' to total minutes from midnight.
 */
export function timeToMinutes(timeStr) {
  const [hours, minutes] = String(timeStr || '00:00')
    .slice(0, 5)
    .split(':')
    .map(Number);
  return hours * 60 + minutes;
}

/**
 * Generates slot strings like ['10:00', '10:30', ...] from firstSlot to lastSlot.
 */
export function generateTimeSlots(firstSlot = '10:00', lastSlot = '20:30', slotMinutes = 30) {
  const start = timeToMinutes(firstSlot);
  const end = timeToMinutes(lastSlot);
  const step = Math.max(5, Number(slotMinutes) || 30);

  if (Number.isNaN(start) || Number.isNaN(end) || start > end) {
    return [];
  }

  const slots = [];
  for (let mins = start; mins <= end; mins += step) {
    const h = String(Math.floor(mins / 60)).padStart(2, '0');
    const m = String(mins % 60).padStart(2, '0');
    slots.push(`${h}:${m}`);
  }
  return slots;
}

/**
 * Formats '10:00' or '14:30:00' into '10:00 AM' / '2:30 PM'.
 */
export function formatSlot12h(slotStr) {
  if (!slotStr) return '';
  const [hStr, mStr] = String(slotStr).slice(0, 5).split(':');
  const hour24 = Number(hStr);
  const minute = mStr || '00';
  if (Number.isNaN(hour24)) return String(slotStr);

  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${minute} ${period}`;
}

/**
 * Formats 'YYYY-MM-DD' as a friendly Indian date like 'Tue, 8 Dec 2026' in IST.
 */
export function formatDateIST(dateStr) {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-').map(Number);
  // Midday UTC avoids any date boundary edge cases when formatting in IST.
  const utcMidday = new Date(Date.UTC(year, month - 1, day, 6, 30, 0));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: SALON_TIMEZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(utcMidday);
}

/**
 * Formats a short date like '8 Dec' for charts.
 */
export function formatShortDateIST(dateStr) {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-').map(Number);
  const utcMidday = new Date(Date.UTC(year, month - 1, day, 6, 30, 0));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: SALON_TIMEZONE,
    day: 'numeric',
    month: 'short',
  }).format(utcMidday);
}

/**
 * Formats an ISO timestamp from the database in Asia/Kolkata time.
 */
export function formatTimestampIST(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return String(isoString);
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: SALON_TIMEZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

/**
 * Formats an integer rupee amount like ₹250.
 */
export function formatINR(amount) {
  const num = Number(amount) || 0;
  return `₹${num.toLocaleString('en-IN')}`;
}

/**
 * Returns the current time in India (IST) as minutes since midnight.
 */
export function getNowMinutesIST() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: SALON_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const h = Number(parts.find((p) => p.type === 'hour').value);
  const m = Number(parts.find((p) => p.type === 'minute').value);
  return h * 60 + m;
}
