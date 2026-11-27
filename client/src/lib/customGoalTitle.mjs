export const CUSTOM_GOAL_TITLE_MAX_LENGTH = 40;

export function normalizeCustomGoalTitle(value) {
  const title = typeof value === 'string' ? value.trim() : '';
  return title.length <= CUSTOM_GOAL_TITLE_MAX_LENGTH ? title : '';
}
