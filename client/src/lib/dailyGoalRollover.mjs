import { userTimeZone, userDay } from './userDay.mjs';
import { readUser, readGoals, compact } from './progress/store.mjs';
import { ACTIVE_GOAL_STATUSES, goalPeriodEnded } from './goalActivity.mjs';

export function dailyGoalUpdate(goal, now = new Date(), timeZone = 'UTC') {
  if (!ACTIVE_GOAL_STATUSES.includes(goal.status)) return null;
  const today = userDay(now, timeZone);
  if (goalPeriodEnded(goal, today, timeZone)) return { status: 'not_started', startDate: null, completionDate: null, selectedOption: 0 };
  if (goal.status === 'completed' && goal.completionDate && userDay(goal.completionDate, timeZone) < today) return { status: 'in_progress', completionDate: null };
  return null;
}
export async function rollOverGoals(db, userId, now = new Date()) {
  // Compare-and-update prevents a midnight read from undoing a simultaneous completion.
  const user = await readUser(db, { id: userId }, { calendar: false });
  const goals = await readGoals(db, userId, user);
  for (const goal of goals) {
    const data = dailyGoalUpdate(goal, now, userTimeZone(user));
    if (data) await db[compact(user) ? "userGoal" : "goal"].updateMany({ where: { id: goal.id, userId, status: goal.status, updatedAt: goal.updatedAt }, data });
  }
}
