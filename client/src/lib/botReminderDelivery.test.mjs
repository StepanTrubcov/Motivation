import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { BOT_REMINDERS_PATH, updateReminderDelivery, verifyBotReminderRequest } from './botReminderDelivery.mjs';

test('service requests reject missing, expired, or wrong method signatures', () => {
  const now = Date.parse('2026-11-24T14:00:00Z');
  const stamp = now / 1000;
  const secret = 'test-secret';
  const hash = createHmac('sha256', secret).update(`${stamp}:GET:${BOT_REMINDERS_PATH}`).digest('hex');
  const header = `${stamp}.${hash}`;
  assert.equal(verifyBotReminderRequest('GET', header, secret, now), true);
  assert.equal(verifyBotReminderRequest('POST', header, secret, now), false);
  assert.equal(verifyBotReminderRequest('GET', header, 'wrong', now), false);
  assert.equal(verifyBotReminderRequest('GET', header, secret, now + 61_000), false);
  assert.equal(verifyBotReminderRequest('GET', null, secret, now), false);
});

const claim = (kind, day, token, extra = {}) => ({ action: 'claim', kind, day, token, ...extra });

test('images are spaced 2 or 3 local days apart and reports never get photos', () => {
  const random = max => max === 2 ? 1 : 0;
  const start = updateReminderDelivery(null, claim('reminder', '2026-11-24', 'a'), random);
  const next = updateReminderDelivery(start.state, claim('reminder', '2026-11-25', 'b'), random);
  const third = updateReminderDelivery(next.state, claim('reminder', '2026-11-26', 'c'), random);
  const fourth = updateReminderDelivery(third.state, claim('reminder', '2026-11-27', 'd'), random);
  assert.deepEqual([start.photo, next.photo, third.photo, fourth.photo], [true, false, false, true]);
  assert.equal(updateReminderDelivery(fourth.state, claim('report', '2026-11-27', 'e'), random).photo, false);
});

test('restarts reuse existing claims and a report suppresses a later ordinary reminder', () => {
  const day = '2026-11-24';
  const input = claim('report', day, 'report');
  const { state } = updateReminderDelivery(null, input);
  const restarted = JSON.parse(JSON.stringify(state));
  assert.equal(updateReminderDelivery(restarted, claim('report', day, 'duplicate')), null);
  assert.equal(updateReminderDelivery(restarted, claim('reminder', day, 'later')), null);
  assert.equal(updateReminderDelivery(restarted, { ...input, action: 'release', token: 'wrong' }), null);
  const released = updateReminderDelivery(restarted, { ...input, action: 'release' });
  assert.ok(updateReminderDelivery(released.state, claim('report', day, 'retry')));
});

test('the empty prompt is one-time and a new goal expiry can be sent after a previous one', () => {
  const first = updateReminderDelivery(null, claim('empty', '2026-11-24', 'empty'));
  assert.equal(updateReminderDelivery(first.state, claim('empty', '2026-11-25', 'second')), null);
  const expiry = updateReminderDelivery(first.state, claim('expired', '2026-11-25', 'first', { expiredOn: '2026-11-25' }));
  assert.equal(updateReminderDelivery(expiry.state, claim('expired', '2026-11-26', 'again', { expiredOn: '2026-11-25' })), null);
  assert.ok(updateReminderDelivery(expiry.state, claim('expired', '2027-01-01', 'another', { expiredOn: '2027-01-01' })));
});

test('return reminders share the daily slot and their three-day cooldown survives a restart', () => {
  const input = claim('return', '2026-11-29', 'first');
  const first = updateReminderDelivery(null, input, () => assert.fail('Return reminders always have a photo'));
  assert.equal(first.photo, true);
  const state = JSON.parse(JSON.stringify(first.state));
  assert.equal(updateReminderDelivery(state, claim('reminder', input.day, 'duplicate')), null);
  assert.equal(updateReminderDelivery(state, claim('return', '2026-11-30', 'too-early')), null);
  assert.equal(updateReminderDelivery(state, claim('return', '2026-12-01', 'too-early')), null);
  assert.equal(updateReminderDelivery(state, claim('return', '2026-12-02', 'next')).photo, true);
  assert.ok(updateReminderDelivery(state, claim('report', input.day, 'evening')));
  assert.ok(updateReminderDelivery(state, claim('reminder', '2026-11-30', 'resumed')));

  const released = updateReminderDelivery(state, { ...input, action: 'release' });
  assert.ok(updateReminderDelivery(released.state, claim('return', input.day, 'retry')));
});

test('weekly claims and Telegram confirmations survive a restart independently of daily reminders', () => {
  const input = claim('weekly', '2026-11-29', 'weekly-token');
  const daily = updateReminderDelivery(null, claim('report', input.day, 'daily-token'));
  const reserved = updateReminderDelivery(daily.state, input);
  let state = JSON.parse(JSON.stringify(reserved.state));
  assert.equal(updateReminderDelivery(state, { ...input, token: 'duplicate' }), null);
  const confirmation = { ...input, action: 'confirm', messageId: 15 };
  assert.equal(updateReminderDelivery(state, { ...confirmation, token: 'other' }), null);

  const result = updateReminderDelivery(state, confirmation);
  state = JSON.parse(JSON.stringify(result.state));
  const saved = state.weeklyReports[input.day];
  assert.equal(saved.messageId, 15);
  assert.ok(Number.isFinite(Date.parse(saved.sentAt)));
  assert.deepEqual(updateReminderDelivery(state, confirmation).state, state);
  assert.equal(updateReminderDelivery(state, { ...confirmation, messageId: 16 }), null);
  assert.equal(updateReminderDelivery(state, { ...input, action: 'release' }), null);
  assert.equal(updateReminderDelivery(state, { ...input, token: 'another-attempt' }), null);
  assert.equal(state.days[input.day].report.token, 'daily-token');
  assert.ok(updateReminderDelivery(state, claim('weekly', '2026-12-06', 'next-week')));
});

test('only the original unconfirmed weekly claim can be released for a retry', () => {
  const input = claim('weekly', '2026-11-29', 'first');
  const { state } = updateReminderDelivery(null, input);
  assert.equal(updateReminderDelivery(state, { ...input, action: 'release', token: 'wrong' }), null);
  const released = updateReminderDelivery(state, { ...input, action: 'release' });
  assert.ok(updateReminderDelivery(released.state, { ...input, token: 'retry' }));
  assert.equal(updateReminderDelivery(released.state, { ...input, action: 'confirm', messageId: 12 }), null);
});
