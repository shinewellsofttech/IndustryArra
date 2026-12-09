// Shared local-time ISO date helpers (avoids UTC off-by-one shifts)

export const formatLocalDateISO = (dateObj) => {
  if (!(dateObj instanceof Date) || Number.isNaN(dateObj.getTime())) return '';
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const getTodayLocalISO = () => formatLocalDateISO(new Date());

// Shifts YYYY-MM-DD by +/- calendar months while clamping month-end days
// (e.g. 2026-01-31 + 1 month -> 2026-02-28)
export const shiftMonthsLocalISO = (isoStr, monthsDelta) => {
  if (!isoStr || typeof isoStr !== 'string') return '';
  const parts = isoStr.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '';
  const [year, month, day] = parts;
  const targetZeroMonth = (month - 1) + monthsDelta;
  const targetYear = year + Math.floor(targetZeroMonth / 12);
  const normalizedMonth = ((targetZeroMonth % 12) + 12) % 12;
  const maxDayInTargetMonth = new Date(targetYear, normalizedMonth + 1, 0).getDate();
  const clampedDay = Math.min(day, maxDayInTargetMonth);
  return formatLocalDateISO(new Date(targetYear, normalizedMonth, clampedDay));
};

export const shiftDaysLocalISO = (isoStr, daysDelta) => {
  if (!isoStr || typeof isoStr !== 'string') return '';
  const parts = isoStr.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '';
  const [year, month, day] = parts;
  const d = new Date(year, month - 1, day + daysDelta);
  return formatLocalDateISO(d);
};

// Default dynamic 1-month Inspection Date window: Today -> +1 Month
export const getDynamicOneMonthWindow = (preset = 'NEXT_1M') => {
  const today = getTodayLocalISO();
  if (preset === 'ALL') return { from: '', to: '' };
  if (preset === 'LAST_1M') return { from: shiftMonthsLocalISO(today, -1), to: today };
  if (preset === 'ROLLING_1M') return { from: shiftDaysLocalISO(today, -15), to: shiftDaysLocalISO(today, 15) };
  return { from: today, to: shiftMonthsLocalISO(today, 1) };
};

// Parses an API InspectionDate string/ISO into comparable local YYYY-MM-DD
export const extractDateKey = (val) => {
  if (!val) return '';
  const s = String(val).trim();
  const isoMatch = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const parsed = new Date(s);
  if (Number.isNaN(parsed.getTime())) return '';
  return formatLocalDateISO(parsed);
};
