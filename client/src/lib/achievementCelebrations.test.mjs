import test from 'node:test';
import assert from 'node:assert/strict';
import { acknowledgeAchievement, celebrationStorageKey, pendingAchievements, readSeenAchievements } from './achievementCelebrations.mjs';
const storage = () => { const values = new Map(); return { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) }; };
const earned = (id, date = '2026-10-28T12:00:00Z') => ({ id, templateId: `v2:${id}`, status: 'my', earnedAt: date });
const now = Date.parse('2026-10-28T15:00:00Z');
const pending = (achievements, seen, options) => pendingAchievements(achievements, seen, { now, ...options });

test('login recovers recent rewards, ignores locked ones, sorts and deduplicates', () => {
 const first = earned('8'), earlier = earned('9', '2026-10-28T09:00:00Z');
 assert.deepEqual(pending([first, {id:'3',status:'locked'}, first, earlier]).map(a=>a.id), ['9','8']);
});
test('a clean browser skips historical and undated rewards', () => {
 const historical = earned('8', '2026-10-27T14:59:59Z');
 const recent = earned('9', '2026-10-27T15:00:00Z');
 const undated = { ...earned('1'), earnedAt: null };
 assert.deepEqual(pending([historical, undated, recent]), [recent]);
});
test('previous acknowledgements survive changes to dates and row ids', () => {
 const store = storage();
 store.setItem(celebrationStorageKey('old-key'), JSON.stringify(['v2:1:2026-10-21T12:00:00Z']));
 const first = { ...earned('1'), id: 'new-row' };
 const seen = readSeenAchievements('old-key', store);
 assert.deepEqual(pending([first, earned('10')], seen), [earned('10')]);
});
test('acknowledgement persists, refresh does not repeat, next reward stays pending', () => {
 const store = storage(), first = earned('1'), second = earned('2');
 const seen = acknowledgeAchievement('persist-test', first, store);
 assert.deepEqual(pending([first,second],seen),[second]);
 assert.deepEqual(pending([first,second],readSeenAchievements('persist-test',store)),[second]);
 assert.equal(pending([{...first, updatedAt:'2030-01-01'}],seen).length,0);
});
test('new reward arrives after prior dismissal and user accounts stay separate', () => {
 const store=storage(), first=earned('1'), second=earned('2');
 acknowledgeAchievement('user-A',first,store);
 assert.deepEqual(pending([first,second],readSeenAchievements('user-A',store)),[second]);
 assert.equal(pending([first],readSeenAchievements('user-B',store)).length,1);
});
test('blocked and corrupt storage do not lose new rewards or repeat acknowledged rewards this session', () => {
 const store={getItem(){throw Error('denied')},setItem(){throw Error('denied')}};
 const first=earned('4');
 assert.equal(pending([first],readSeenAchievements('blocked',store)).length,1);
 acknowledgeAchievement('blocked',first,store);
 assert.equal(pending([first],readSeenAchievements('blocked',store)).length,0);
 assert.equal(readSeenAchievements('corrupt',{getItem:()=>'{broken'}).size,0);
});
test('legacy rewards without earnedAt stay acknowledged when metadata changes', () => {
 const store=storage(), first={id:'old',status:'my'};
 acknowledgeAchievement('legacy',first,store);
 assert.equal(pending([{...first,title:'Translated',earnedAt:'2026-10-28T14:00:00Z'}],readSeenAchievements('legacy',store)).length,0);
 assert.equal(pending(null).length,0);
});

test('starting rewards always precede tutorial reward regardless of timestamps', () => {
 const tutorial=earned('2','2026-10-20T12:00:00Z');
 const first=earned('1','2026-10-28T12:00:00Z'), early=earned('27','2026-10-27T12:00:00Z');
 assert.deepEqual(pending([tutorial,early,first,earned('8','2026-10-22T12:00:00Z')], undefined, { onboardingRewards:true }).map(a=>a.templateId),['v2:1','v2:27','v2:2']);
});
