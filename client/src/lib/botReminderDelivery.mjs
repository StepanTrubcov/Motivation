import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { shiftDay } from './userDay.mjs';

export const BOT_REMINDERS_PATH = '/api/bot/reminders';
export const REMINDER_KINDS = new Set(['reminder', 'empty', 'expired', 'report', 'return', 'weekly']);

export function verifyBotReminderRequest(method, header, secret, now = Date.now(), path = BOT_REMINDERS_PATH) {
  const match = /^(\d{10})\.([a-f0-9]{64})$/.exec(header ?? '');
  if (!secret || !match || Math.abs(Math.floor(now / 1000) - Number(match[1])) > 60) return false;
  const expected = createHmac('sha256', secret).update(`${match[1]}:${method}:${path}`).digest();
  return timingSafeEqual(expected, Buffer.from(match[2], 'hex'));
}

export function isReminderDay(day) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(`${day}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day;
}

function updateWeeklyReport(previous, { action, day, token, messageId }) {
  const reports = { ...previous?.weeklyReports };
  const existing = reports[day];

  if (action === 'claim') {
    if (existing) return null;
    reports[day] = { token };
    const cutoff = shiftDay(day, -56);
    for (const date of Object.keys(reports)) {
      if (date < cutoff) delete reports[date];
    }
  } else {
    if (!existing || existing.token !== token) return null;
    if (action === 'confirm') {
      if (!Number.isSafeInteger(messageId) || messageId <= 0) return null;
      if (existing.messageId !== undefined) return existing.messageId === messageId ? { state: previous } : null;
      reports[day] = { token, messageId, sentAt: new Date().toISOString() };
    } else if (action === 'release' && existing.messageId === undefined) {
      delete reports[day];
    } else {
      return null;
    }
  }
  return { state: { ...previous, weeklyReports: reports }, photo: true };
}

export function updateReminderDelivery(previous, input, random = randomInt) {
  const { action, day, kind, token, expiredOn } = input;
  if (kind === 'weekly') return updateWeeklyReport(previous, input);
  const state = { ...previous, days: { ...previous?.days } };
  const deliveries = { ...state.days[day] };
  const slot = kind === 'empty' || kind === 'return' ? 'reminder' : kind;

  if (action === 'release') {
    if (deliveries[slot]?.token !== token) return null;
    delete deliveries[slot];
    if (state.empty?.token === token) delete state.empty;
    if (state.expired?.token === token) delete state.expired;
    state.days[day] = deliveries;
    return { state };
  }

  if (deliveries[slot] || (slot === 'reminder' && deliveries.report)) return null;
  if (kind === 'empty' && state.empty) return null;
  if (kind === 'expired' && state.expired?.date >= expiredOn) return null;
  if (kind === 'return' && [1, 2].some(offset =>
    state.days[shiftDay(day, -offset)]?.reminder?.returnReminder
  )) return null;

  const firstKeptDay = shiftDay(day, -8);
  for (const date of Object.keys(state.days)) {
    if (date < firstKeptDay) delete state.days[date];
  }

  let photoGap;
  if (kind !== 'report' && kind !== 'return') {
    const lastPhoto = Object.keys(state.days).sort().reverse().find(date =>
      Object.values(state.days[date]).some(delivery => delivery.photoGap)
    );
    const gap = lastPhoto && Object.values(state.days[lastPhoto]).find(delivery => delivery.photoGap).photoGap;
    const photoDue = lastPhoto ? day >= shiftDay(lastPhoto, gap) : random(5) < 2;
    if (photoDue) photoGap = 2 + random(2);
  }

  deliveries[slot] = { token, ...(photoGap && { photoGap }), ...(kind === 'return' && { returnReminder: true }) };
  state.days[day] = deliveries;
  if (kind === 'empty') state.empty = { token };
  if (kind === 'expired') state.expired = { date: expiredOn, token };
  return { state, photo: kind === 'return' || Boolean(photoGap) };
}
