const memory = new Map();
const RECENT_REWARD_MS = 24 * 60 * 60 * 1000;
const onboardingRewardOrder = new Map([['v2:1', 0], ['v2:27', 1], ['v2:2', 2]]);

export const celebrationStorageKey = userId => `achievement-celebrations:v1:${encodeURIComponent(userId)}`;
export function achievementCelebrationId(achievement) {
  const id = achievement?.templateId || achievement?.id;
  return id ? String(id) : null;
}
export function readSeenAchievements(userId, storage) {
  if (!userId) return new Set();
  const key = celebrationStorageKey(userId);
  let stored = [];
  try {
    const value = JSON.parse(storage?.getItem(key) || '[]');
    if (Array.isArray(value)) stored = value.filter(id => typeof id === 'string');
  } catch { /* Keep pending rewards visible if storage is unavailable. */ }
  return new Set([...stored, ...(memory.get(key) || [])]);
}
export function acknowledgeAchievement(userId, achievement, storage) {
  const seen = readSeenAchievements(userId, storage);
  const id = achievementCelebrationId(achievement);
  if (!userId || !id) return seen;
  seen.add(id);
  const key = celebrationStorageKey(userId);
  memory.set(key, seen);
  try { storage?.setItem(key, JSON.stringify([...seen])); } catch {}
  return seen;
}
function wasSeen(achievement, id, seen) {
  const rowId = achievement.id == null ? null : String(achievement.id);
  if (seen.has(id) || (rowId && seen.has(rowId))) return true;
  // Older clients used "<id>:<earnedAt>" when saving acknowledgements.
  return [...seen].some(entry => entry.startsWith(`${id}:`) || (rowId && entry.startsWith(`${rowId}:`)));
}

export function pendingAchievements(achievements, seen = new Set(), {
  now = Date.now(), onboardingRewards = false, replay = false,
} = {}) {
  const unique = new Set();
  return (Array.isArray(achievements) ? achievements : []).filter(achievement => {
    const id = achievementCelebrationId(achievement);
    if (achievement?.status !== 'my' || !id || unique.has(id) || wasSeen(achievement, id, seen)) return false;
    const earnedAt = Date.parse(achievement.earnedAt);
    const startingReward = onboardingRewards && onboardingRewardOrder.has(id);
    if (!replay && !startingReward && !(earnedAt >= now - RECENT_REWARD_MS && earnedAt <= now)) return false;
    unique.add(id);
    return true;
  }).sort((a, b) => {
    const priority = item => onboardingRewardOrder.get(achievementCelebrationId(item)) ?? 3;
    return priority(a) - priority(b) || (Date.parse(a.earnedAt) || 0) - (Date.parse(b.earnedAt) || 0);
  });
}
