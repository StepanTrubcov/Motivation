import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ACTIVE_GOAL_LIMIT_REACHED, hasReachedActiveGoalLimit } from './goalActivity.mjs';
import { commitGoalLifecycle } from './goalLifecycle.mjs';

const now = new Date('2026-12-01T22:00:00Z');
const timeZone = 'Europe/Moscow';
const activeGoals = Array.from({ length: 4 }, (_, index) => ({
  id: `active-${index}`,
  status: index === 0 ? 'completed' : 'in_progress',
  startDate: '2026-11-02T09:00:00Z',
  selectedOption: 30,
}));

test('completed goals occupy slots until their term ends in the account time zone', () => {
  const goals = [...activeGoals, { status: 'not_started' }];
  assert.equal(hasReachedActiveGoalLimit(goals, '2026-12-01', timeZone), true);
  assert.equal(hasReachedActiveGoalLimit(goals, '2026-12-02', timeZone), false);
  assert.equal(hasReachedActiveGoalLimit(activeGoals.slice(1), '2026-12-01', timeZone), false);
});

for (const storageVersion of [0, 1]) {
  test(`taking and creating a fifth goal are rejected before writes in storage version ${storageVersion}`, async ({ mock }) => {
    mock.timers.enable({ apis: ['Date'], now });
    const user = { id: 'alice', pts: 100, savingGoals: [], storageVersion, progressMeta: { timeZone } };
    const goal = { id: 'candidate', userId: user.id, status: 'not_started', points: 20 };
    const model = {
      findFirst: async () => goal,
      findMany: async ({ where }) => where.status ? activeGoals.map(item => ({ ...item, startDate: now })) : [
        { ...goal, custom: { title: 'Candidate' } },
      ],
    };
    const db = { $transaction: (fn, options) => {
      assert.equal(options.isolationLevel, 'Serializable');
      return fn({
        $queryRaw: async () => [{ periods: [], states: [], receipts: [] }],
        user: { findUnique: async () => user },
        goal: model,
        userGoal: model,
      });
    } };
    const settings = { selectedOption: 30 };
    for (const input of [
      { action: 'take', goalId: goal.id },
      { action: 'create', title: 'Candidate', category: 'Discipline' },
    ]) {
      await assert.rejects(commitGoalLifecycle(db, user.id, { ...settings, ...input, requestId: randomUUID() }),
        { status: 409, code: ACTIVE_GOAL_LIMIT_REACHED });
    }
  });
}

test('a removed or expired goal frees a slot, and retrying an accepted take at the limit is safe', async ({ mock }) => {
  mock.timers.enable({ apis: ['Date'], now });
  let user = { id: 'alice', pts: 100, savingGoals: [], progressMeta: { timeZone } };
  const goals = new Map(activeGoals.map(goal => [goal.id, { ...goal, startDate: now, progress: 10, points: 20 }]));
  goals.set('candidate', { id: 'candidate', status: 'not_started', points: 20 });
  goals.get('active-1').startDate = activeGoals[1].startDate;

  const db = { $transaction: fn => fn({
    user: {
      findUnique: async () => user,
      update: async ({ data }) => { user = { ...user, ...data }; return user; },
    },
    goal: {
      findFirst: async ({ where }) => goals.get(where.id),
      findMany: async () => [...goals.values()],
      update: async ({ where, data }) => {
        const goal = { ...goals.get(where.id), ...data };
        goals.set(where.id, goal);
        return goal;
      },
    },
  }) };
  const input = { action: 'take', goalId: 'candidate', selectedOption: 30, requestId: randomUUID() };
  assert.equal((await commitGoalLifecycle(db, user.id, input)).goal.status, 'in_progress');
  assert.equal((await commitGoalLifecycle(db, user.id, input)).changed, false);
  await assert.rejects(commitGoalLifecycle(db, user.id, { ...input, goalId: 'active-1', requestId: randomUUID() }),
    { code: ACTIVE_GOAL_LIMIT_REACHED });
  await commitGoalLifecycle(db, user.id, { action: 'remove', goalId: 'active-2', requestId: randomUUID() });
  assert.equal((await commitGoalLifecycle(db, user.id, { ...input, goalId: 'active-1', requestId: randomUUID() })).goal.status, 'in_progress');
});
