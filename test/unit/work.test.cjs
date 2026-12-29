const { test } = require('node:test'), assert = require('node:assert/strict'), W = require('../../lib/work.js');
const one = (t, S = {}) => W.workOf({ state: 'working', tasks: [{ id: 'a', name: 'A', on: {}, files: ['a.py'], ...t }], ...S }).tasks[0];

test('a step is in the stage the agent was last seen doing', () => {
  assert.equal(one({ state: 'todo' }).stage, 'todo'); assert.equal(one({ state: 'doing' }).stage, 'plan'); assert.equal(one({ state: 'doing', wrote: 5 }).stage, 'build'); assert.equal(one({ state: 'done', wrote: 5 }).stage, 'done');
  const S = { state: 'working', tasks: [{ id: 'a', state: 'doing', on: {}, files: [] }] }, at = 1e12; W.pass(S, null, at); W.pass(S, 'build', at + 6e4); W.pass(S, null, at + 12e4); W.pass(S, 'test', at + 18e4); const w = W.workOf(S), t = w.tasks[0]; assert.equal(t.stage, 'test'); assert.deepEqual(t.did, ['plan', 'build', 'test']); assert.equal(w.phases[1].ms, 12e4); assert.equal(w.phase, 'test'); });
test('a long rest is not counted as work', () => { const S = { tasks: [{ id: 'a', state: 'doing' }] }; W.pass(S, 'build', 1e12); W.pass(S, 'build', 1e12 + 36e5); assert.equal(W.workOf(S).phases[1].ms, 0); });
test('finished always says what the tests said', () => {
  const p = (t, T) => one({ state: 'done', wrote: 5, ...t }, { tests: T }).proof; assert.equal(p({}, { passed: 4 }), 'none'); assert.equal(p({}, { passed: 6 }), 'passed'); assert.equal(p({}, { passed: 6, failed: 7 }), 'failed'); assert.equal(p({}, { ran: 6 }), 'unknown'); assert.equal(p({ files: ['README.md'] }, {}), '');
  assert.match(one({ state: 'done' }).say, /No file changes were seen/); assert.match(one({ state: 'done', wrote: 5 }).say, /Not tested/); });
test('the percentage is the steps that are finished', () => { const w = W.workOf({ state: 'working', tasks: [{ id: 'a', state: 'done', under: 'M' }, { id: 'b', state: 'todo', under: 'M' }, { id: 'c', state: 'doing' }] }); assert.equal(w.pct, 33); assert.deepEqual(w.groups, [{ name: 'M', n: 2, done: 1 }]); });
test('a step can wait for another', () => { const S = {}; for (const id of ['1', '2', '3']) W.heard(S, 'TaskCreate', {}, { task: { id, subject: 'S' + id } }); W.heard(S, 'TaskUpdate', { taskId: '2', addBlockedBy: ['1'] }); W.heard(S, 'TaskUpdate', { taskId: '2', addBlocks: ['3'] }); assert.deepEqual(W.workOf(S).tasks.map(t => t.after), [[], ['t1'], ['t2']]); });
test('with no list of steps, what was asked is the one step', () => { const w = W.workOf({ state: 'idle', title: 'Fix it', wrote: 5, edited: ['a.py'], parts: { 'x/y': { did: 'edited' } } }); assert.equal(w.n, 1); assert.equal(w.tasks[0].name, 'Fix it'); assert.equal(w.tasks[0].stage, 'done'); assert.equal(w.tasks[0].proof, 'none'); });
test("Claude's tasks, its older list and a Codex plan all end up as steps", () => {
  const S = {}; W.heard(S, 'TaskCreate', { subject: 'Write a' }, { task: { id: '1', subject: 'Write a' } }); W.heard(S, 'TaskUpdate', { taskId: '1', status: 'in_progress' }, {}); assert.deepEqual([S.tasks[0].name, S.tasks[0].state], ['Write a', 'doing']); W.heard(S, 'TaskUpdate', { taskId: '1', status: 'deleted' }); assert.equal(S.tasks.length, 0);
  W.heard(S, 'TodoWrite', { todos: [{ content: 'One', status: 'completed' }, { content: 'Two', status: 'pending' }] }); W.heard(S, 'TodoWrite', { todos: [{ content: 'Two', status: 'in_progress' }] }); assert.deepEqual(S.tasks.map(t => [t.name, t.state]), [['Two', 'doing']]);
  const C = {}; W.heard(C, 'update_plan', { plan: [{ step: 'Look', status: 'in_progress' }] }); assert.equal(C.tasks[0].state, 'doing'); assert.equal(W.heard(C, 'Read', {}), false); assert.equal(W.heard(C, 'update_plan', { plan: 'odd' }), true); });
test('an edit is only given to a step when exactly one is under way', () => { const S = { tasks: [{ id: 'a', state: 'doing', on: {}, files: [] }, { id: 'b', state: 'todo', on: {}, files: [] }] }; W.touch(S, 'x/y', 'edited', 'a.py', 5); assert.equal(S.tasks[0].wrote, 5); S.tasks[1].state = 'doing'; W.touch(S, 'x/z', 'edited', 'b.py', 6); assert.equal(S.tasks[1].wrote, undefined); assert.deepEqual(S.other.files, ['b.py']); assert.equal(W.workOf(S).n, 3); });
test('a test result is only believed when nothing can hide it', () => {
  const t = (c, f = false, b) => { const r = W.tests(c, f, b); return r && r.ok; };
  for (const c of ['npm test', 'cd app && pytest -q tests', 'npm test 2>&1', 'CI=1 npx vitest run', 'npm test && git status', 'python3 -m pytest -k "a or b|c"', 'node --test test/*.cjs']) assert.equal(t(c), true, c);
  for (const c of ['npm test | tail -5', 'npm test; echo ok', 'npm test || true', 'npm test 2>&1 | tail', 'npm test &']) assert.equal(t(c), null, c); assert.equal(t('npm test', false, true), null);
  assert.equal(t('npm test', true), false); assert.equal(t('npm run build && npm test', true), null); for (const c of ['grep pytest a.py', 'cat test.js', 'npm install']) assert.equal(t(c), null, c); assert.equal(W.tests('grep pytest a.py', false), null); });
test('waiting and blocked both ask for you', () => { const w = W.workOf({ state: 'waiting', need: { kind: 'question', say: 'Which one?' }, tasks: [{ id: 'a', name: 'A', state: 'blocked', note: 'No key' }] }); assert.deepEqual(w.needs.map(n => n.say), ['Which one?', 'A: No key']); });
test('a plan says that nothing has confirmed it', () => { const w = W.planOf({ mine: ['x/a', 'x/b'], log: [{ on: 'a', do: 'done', who: 'Bo' }] }, r => ({ id: r.includes('/') ? r : 'x/' + r, name: r })); assert.deepEqual(w.tasks.map(t => t.stage), ['done', 'todo']); assert.match(w.tasks[0].say, /Nothing has confirmed/); });

test('a piped test run is judged by what it printed, and only when that is clear', () => {
  const ok = (c, text) => WORK.tests(c, false, false, text).ok;
  assert.equal(ok('npm test 2>&1 | grep -E "pass|fail"', 'ℹ pass 80\nℹ fail 0'), true); assert.equal(ok('npm test 2>&1 | grep -E "pass|fail"', 'ℹ pass 79\nℹ fail 1'), false);
  assert.equal(ok('pytest -q | tail -3', '5 passed in 0.4s'), true); assert.equal(ok('pytest -q | tail -3', '1 failed, 4 passed in 0.4s'), false);
  assert.equal(ok('npm test | grep pass', 'ℹ pass 79'), null); assert.equal(ok('npm test | tail -1', 'done'), null); assert.equal(ok('npm test; echo hi', ''), null);
});

test('a file a step already owns is not listed again outside the steps', () => { const w = WORK.workOf({ state: 'working', edited: ['a.py'], wrote: 5, tasks: [{ id: '1', name: 'One', state: 'done', on: {}, files: ['a.py'], wrote: 5 }] }, {}); assert.deepEqual(w.tasks.map(t => t.id), ['1']); });
