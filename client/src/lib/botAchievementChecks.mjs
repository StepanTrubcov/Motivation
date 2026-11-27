import { canUnlockAchievement } from './achievementEligibility.mjs';
import { calendarWindow } from './progress/calendarWindow.mjs';
import { awardAchievement, readAchievements, readGoals, readUser } from './progress/store.mjs';
import { userTimeZone, shiftDay, userDay } from './userDay.mjs';

const FIRST_CHECK_WINDOW_MS = 12 * 60 * 60 * 1000;

export function reserveAchievementNotice(previous, { day, slot, token }, assignments, notify, now) {
  if (previous?.checks?.[day]?.[slot]) return null;
  const seen = new Set(previous?.seen || []);
  const newKeys = [];
  for (const achievement of assignments) {
    const key = achievement.templateId || achievement.id;
    if (achievement.status !== 'my' || !key || seen.has(key)) continue;
    seen.add(key);
    const earnedAt = Date.parse(achievement.earnedAt);
    if (notify && (previous || earnedAt >= now - FIRST_CHECK_WINDOW_MS)) newKeys.push(key);
  }
  const checks = Object.fromEntries(Object.entries(previous?.checks || {}).filter(([key]) => key >= shiftDay(day, -2)));
  checks[day] = { ...checks[day], [slot]: { token, newKeys } };
  return { state: { seen: [...seen], checks }, count: newKeys.length };
}

export function releaseAchievementNotice(previous, { day, slot, token }) {
  const check = previous?.checks?.[day]?.[slot];
  if (check?.token !== token || !check.newKeys.length) return null;
  const slots = { ...previous.checks[day] };
  delete slots[slot];
  const released = new Set(check.newKeys);
  return {
    seen: previous.seen.filter(key => !released.has(key)),
    checks: { ...previous.checks, [day]: slots },
  };
}

export async function checkScheduledAchievements(tx, userId, now) {
  let user = await readUser(tx, { id: userId }, { calendar: false });
  const assignments = await readAchievements(tx, userId, user);
  const locked = assignments.filter(achievement => achievement.status !== 'my' && achievement.type !== 'event_based');
  if (!locked.length) return assignments;

  if (locked.some(achievement => achievement.type === 'streak_based')) {
    const today = userDay(now, userTimeZone(user));
    user = await readUser(tx, { id: userId }, { window: calendarWindow(shiftDay(today, -370), today) });
  }
  const goals = await readGoals(tx, userId, user);
  const context = { goals, assignments, user, now };
  const ordered = [
    ...locked.filter(achievement => achievement.type !== 'collection_based'),
    ...locked.filter(achievement => achievement.type === 'collection_based'),
  ];
  for (const achievement of ordered) {
    if (canUnlockAchievement(achievement, context)) {
      Object.assign(achievement, await awardAchievement(tx, user, achievement, now));
    }
  }
  return assignments;
}
