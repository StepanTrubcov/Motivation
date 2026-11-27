import { validTimeZone } from './userDay.mjs';

export const REMINDER_WINDOWS = Object.freeze({
  morning: { start: '08:00', end: '10:00' },
  day: { start: '12:00', end: '14:00' },
  evening: { start: '19:00', end: '21:00' },
});

export function normalizeReminderSettings(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  if (input.mode === 'off') return { mode: 'off' };

  const timeZone = validTimeZone(typeof input.timeZone === 'string' ? input.timeZone.trim() : null);
  if (!timeZone) return null;

  if (input.mode === 'exact' && typeof input.time === 'string' &&
      /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(input.time)) {
    return { mode: 'exact', time: input.time, timeZone };
  }

  if (input.mode === 'window' && typeof input.period === 'string' && Object.hasOwn(REMINDER_WINDOWS, input.period)) {
    return { mode: 'window', period: input.period, timeZone };
  }
  return null;
}
