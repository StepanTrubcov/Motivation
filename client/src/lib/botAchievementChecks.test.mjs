import assert from 'node:assert/strict';
import test from 'node:test';
import { releaseAchievementNotice, reserveAchievementNotice } from './botAchievementChecks.mjs';

const now = new Date('2026-11-24T08:00:00Z');
const morning = { day: '2026-11-24', slot: 'morning', token: 'first' };
const evening = { ...morning, slot: 'evening', token: 'second' };
const earned = (id, earnedAt = now) => ({ id, templateId: 'v2:' + id, status: 'my', earnedAt });

test('checks group recent awards and never announce the old collection on the first run', () => {
  const catalog = [earned('1', '2026-11-21T08:00:00Z'), earned('2'), earned('3'), { ...earned('4'), status: 'locked' }];
  const first = reserveAchievementNotice(null, morning, catalog, true, now);
  assert.equal(first.count, 2);
  assert.equal(reserveAchievementNotice(first.state, { ...morning, token: 'duplicate' }, catalog, true, now), null);
  const second = reserveAchievementNotice(first.state, evening, [...catalog, earned('5')], true, now);
  assert.equal(second.count, 1);
  assert.deepEqual(second.state.seen, ['v2:1', 'v2:2', 'v2:3', 'v2:5']);
});

test('opt-out records the check and results quietly', () => {
  const catalog = [earned('2'), earned('3')];
  const first = reserveAchievementNotice(null, morning, catalog, false, now);
  assert.equal(first.count, 0);
  const second = reserveAchievementNotice(first.state, evening, catalog, true, now);
  assert.equal(second.count, 0);
});

test('only the matching failed delivery reopens the slot and its awards', () => {
  const old = earned('1', '2026-11-21T08:00:00Z');
  const recent = earned('2');
  const first = reserveAchievementNotice(null, morning, [old, recent], true, now);
  assert.equal(releaseAchievementNotice(first.state, { ...morning, token: 'wrong' }), null);
  const released = releaseAchievementNotice(first.state, morning);
  assert.deepEqual(released.seen, ['v2:1']);
  assert.equal(reserveAchievementNotice(released, morning, [old, recent], true, now).count, 1);
});
