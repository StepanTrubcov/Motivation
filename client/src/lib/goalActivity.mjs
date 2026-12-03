import { shiftDay, userDay } from './userDay.mjs';

export const ACTIVE_GOAL_LIMIT = 4;
export const ACTIVE_GOAL_LIMIT_REACHED = 'ACTIVE_GOAL_LIMIT_REACHED';
export const ACTIVE_GOAL_STATUSES = ['in_progress', 'completed'];

export function goalPeriodEnded(goal, today, timeZone) {
  if (!goal.startDate) return false;
  const start = userDay(goal.startDate, timeZone);
  return today >= shiftDay(start, goal.selectedOption || 30);
}

export function hasReachedActiveGoalLimit(goals, today, timeZone) {
  const active = goals.filter(goal =>
    ACTIVE_GOAL_STATUSES.includes(goal.status) && !goalPeriodEnded(goal, today, timeZone)
  );
  return active.length >= ACTIVE_GOAL_LIMIT;
}
