const { test, after } = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
delete process.env.DIORAMA_REPO; delete process.env.DIORAMA_DIR;
const { code } = require('../../lib/code.cjs'), { fingerprint } = require('../../lib/fresh.cjs');
const dirs = []; after(() => dirs.forEach(d => fs.rmSync(d, { recursive: true, force: true })));
// a throwaway project, with git unless told otherwise
function project(files, git = true) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'diorama-fresh-')); dirs.push(dir);
  const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); };
  const run = (...a) => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8' }).trim();
  Object.entries(files).forEach(([f, t]) => put(f, t)); if (git) { run('init', '-q'); run('add', '-A'); run('commit', '-qm', 'one'); } return { dir, put, run };
}
const same = (a, b, f) => assert.equal(fingerprint(a, f), fingerprint(b, f)), differ = (a, b, f) => assert.notEqual(fingerprint(a, f), fingerprint(b, f));
const PY = 'def pay(x):\n    if x:\n        return 1\n    return 2\n';

test('blank lines, spaces at the end and comment lines are not a change', () => { same(PY, 'def pay(x):  \n    # why\n    if x:\n\n        return 1\n    return 2\n', 'a.py'); same('const a = 1;\nb();', '// why\nconst a = 1;\n\nb();  ', 'a.ts'); });
test('indentation is a change', () => differ(PY, PY.replace('    return 2', '        return 2'), 'a.py'));
test('a line starting with # inside a Python string is text, so it counts', () => { const t = h => `def q():\n    return """\n# ${h}\n"""\n`; differ(t('one'), t('two'), 'a.py'); });
test('a quote mark inside a comment or a short string does not hide what follows', () => { const t = h => `def q():\n    a = "'''"  # don't """\n    # ${h}\n    return a\n`; same(t('one'), t('two'), 'a.py'); });
test('a line starting with * in JavaScript is a sum, so it counts', () => differ('const a = b\n  * 2;', 'const a = b\n  * 3;', 'a.js'));
test('a line starting with // inside a template string is text, so it counts', () => differ('const a = `\n// one\n`;', 'const a = `\n// two\n`;', 'a.js'));
test('moving a function inside its file is not a change', () => { const p = project({ 'a.py': 'def a():\n    return 1\n\n\ndef b():\n    return 2\n', 'b.py': 'def b():\n    return 2\n\n\ndef a():\n    return 1\n' }, false), C = code(p.dir); assert.equal(C.print('a.py#a'), C.print('b.py#a')); assert.equal(C.print('a.py#*'), C.print('b.py#*')); });
test('a file added to a linked folder is a change', () => { const p = project({ 'lib/a.py': 'a = 1\n' }, false), was = code(p.dir).print('lib'); p.put('lib/b.py', 'b = 1\n'); assert.notEqual(code(p.dir).print('lib'), was); });
test('code can be read as it was at an earlier commit, folders too', () => { const p = project({ 'a.py': PY, 'lib/x.py': 'x = 1\n' }), at = p.run('rev-parse', 'HEAD'); p.put('a.py', PY.replace('return 2', 'return 3')); p.put('lib/y.py', 'y = 1\n'); const old = code(p.dir, { at }); assert.match(old.bodies('a.py#pay')[0], /return 2/); assert.equal(old.bodies('lib').length, 1); assert.equal(old.bodies('gone.py'), null); assert.match(code(p.dir).bodies('a.py#pay')[0], /return 3/); });
test('a link that does not open has no fingerprint', () => assert.equal(code(project({ 'a.py': PY }, false).dir).print('a.py#nope'), null));
module.exports = { project };

// ---- which claims still hold
const { open } = require('../../lib/io.cjs'), { fresh } = require('../../lib/fresh.cjs'), BIN = path.join(__dirname, '../../bin/diorama.cjs');
const APP = 'def pay(x):\n    return x\n\n\ndef ship():\n    return 1\n';
const AREA = `area: shop
things:
  order: {means: What was bought, shape: models.py#Order}
parts:
  till: {does: Takes money, code: app.py#pay, sends: {bill: van}, parts: {drawer: {does: Holds cash}}}
  van: {does: Brings it, code: app.py#ship}
  buyer: {kind: person}
messages:
  bill: {about: order}
rules:
  no-extra: {must: Never take too much, about: order, test: tests.py#test_no_extra, check: {message: bill, total: cents, at_most: owed}, broken: Takes too much}
`;
const STORY = 'name: Too much\ngiven: {owed: 100}\nsteps: [{say: Pay, from: till, to: van, send: bill, data: {cents: 500}}]\n';
function shop({ asOf, git = true, conf } = {}) {
  const p = project({ 'app.py': APP, 'models.py': 'class Order:\n    id: int\n', 'tests.py': 'def test_no_extra():\n    assert 1\n' }, git), at = git ? p.run('rev-parse', 'HEAD') : '';
  p.put('.diorama/diorama.yaml', `name: T\n${conf || (asOf === false || !git ? '' : `as_of: '${at}'`)}\n`); p.put('.diorama/areas/shop.yaml', AREA); p.put('.diorama/stories/much.yaml', STORY);
  const now = () => { const P = open(path.join(p.dir, '.diorama')), M = P.map(); assert.deepEqual(M.errors, []); return { P, M, F: fresh(P, M) }; }, is = id => now().F.state(id).state;
  const cli = (...a) => { const r = require('child_process').spawnSync('node', [BIN, ...a], { cwd: p.dir, encoding: 'utf8' }); return r.stdout + r.stderr; };
  return { ...p, now, is, cli, change: () => p.put('app.py', APP.replace('return x', 'return x + 1')) };
}
test('nothing is called checked until a person checked it', () => { const p = shop(); for (const id of ['shop/till', 'shop/no-extra', 'story/much']) assert.equal(p.is(id), 'never'); });
test('when the code changes, what depends on it needs rechecking, and nothing else does', () => { const p = shop(); p.change(); assert.deepEqual(p.now().F.state('shop/till'), { state: 'recheck', why: 'the code changed', changed: ['app.py#pay'] }); assert.equal(p.is('story/much'), 'recheck'); assert.equal(p.is('shop/drawer'), 'recheck'); assert.equal(p.is('shop/van'), 'never'); });
test('a rule depends on its test and on who sends the message it checks', () => { const p = shop(); p.change(); assert.equal(p.is('shop/no-extra'), 'recheck'); const q = shop(); q.put('tests.py', 'def test_no_extra():\n    assert 2\n'); assert.deepEqual(q.now().F.state('shop/no-extra').changed, ['tests.py#test_no_extra']); });
test('checking makes one claim current, until its code or its words change again', () => {
  const p = shop(); p.change(); const { F } = p.now(); F.check('shop/till', 'Ana'); assert.equal(p.is('shop/till'), 'current'); assert.equal(p.is('story/much'), 'recheck');
  p.put('.diorama/areas/shop.yaml', AREA.replace('Takes money', 'Takes cash')); assert.equal(p.now().F.state('shop/till').why, 'the words changed'); p.put('.diorama/areas/shop.yaml', AREA); p.put('app.py', APP); assert.equal(p.is('shop/till'), 'recheck'); });
test('what was checked is kept one line each, in order, with claims that are gone left out', () => { const p = shop(); p.put('.diorama/checked.yaml', "old/gone: {code: 'a', says: 'b'}\n"); p.now().F.check('shop/van', 'Ana'); p.now().F.check('shop/till', 'Ana'); const L = fs.readFileSync(path.join(p.dir, '.diorama/checked.yaml'), 'utf8').trim().split('\n').filter(l => l[0] !== '#'); assert.equal(L.length, 2); assert.match(L[0], /^shop\/till: \{code: .*, says: .*, date: .*, by: Ana\}$/); assert.match(L[1], /^shop\/van:/); });
test('a link that does not open is missing, and a claim with no code is only stated', () => { const p = shop(); p.put('app.py', 'def ship():\n    return 1\n'); assert.equal(p.is('shop/till'), 'missing'); assert.equal(p.is('shop/buyer'), 'stated'); });
test('a claim whose link does not open cannot be checked', () => { const p = shop(); p.put('app.py', 'def ship():\n    return 1\n'); assert.throws(() => p.now().F.check('shop/till', 'Ana'), /does not open/); });
test('a problem found by a story whose code changed may be fixed', () => { const p = shop(), one = () => { const { F, M } = p.now(); assert.equal(M.broken.length, 1); return F.stale(M.broken[0]); }; assert.equal(one(), false); p.change(); assert.equal(one(), true); p.now().F.check('story/much', 'Ana'); assert.equal(one(), false); });
test('as_of without quotes is refused when YAML reads it as a number', () => { const p = shop({ asOf: false }); p.put('.diorama/diorama.yaml', 'name: T\nas_of: 1234567\n'); assert.match(open(path.join(p.dir, '.diorama')).map().errors[0].msg, /quotes/); });
test('as_of naming a commit that is not here is said once, and nothing looks checked', () => { const p = shop({ conf: "as_of: 'abc1234'" }); assert.equal(p.is('shop/till'), 'never'); assert.equal(p.cli('check').match(/abc1234/g).length, 1); });
test('a project without git still works', () => { const p = shop({ git: false }); assert.equal(p.is('shop/till'), 'never'); p.now().F.check('shop/till', 'Ana'); assert.equal(p.is('shop/till'), 'current'); assert.match(p.cli('check'), /^ok:/); p.cli('stale'); });
test('the command line says what to recheck, and records one claim at a time', () => {
  const p = shop(); p.change(); assert.match(p.cli('check'), /need rechecking: diorama stale/); assert.match(p.cli('stale'), /shop\/till.*app\.py#pay/); assert.match(p.cli('show', 'till'), /RECHECK/); assert.doesNotMatch(p.cli('show', 'van'), /RECHECK/);
  assert.match(p.cli('checked', 'till', 'van'), /one at a time/i); assert.match(p.cli('checked', 'till', '--by', 'Ana'), /Till/); assert.doesNotMatch(p.cli('show', 'till'), /RECHECK/); assert.match(p.cli('checked', 'much', '--by', 'Ana'), /Too much/); });
test('show and check do not call a problem current when its code changed', () => { const p = shop(); assert.match(p.cli('show', 'till'), /BROKEN Takes too much/); p.change(); assert.match(p.cli('show', 'till'), /MAY BE FIXED Takes too much/); assert.match(p.cli('check'), /may be fixed.*Takes too much/); });
test('an agent is told when what the map says is older than the code', () => {
  const p = shop(), hook = id => require('child_process').execFileSync('node', [BIN, 'hook'], { cwd: p.dir, encoding: 'utf8', input: JSON.stringify({ hook_event_name: 'PostToolUse', session_id: id, cwd: p.dir, tool_name: 'Read', tool_input: { file_path: path.join(p.dir, 'app.py'), offset: 1, limit: 2 } }) });
  const a = hook('a'); assert.match(a, /Known problem: Takes too much/); assert.doesNotMatch(a, /trust the code/i); p.change(); const b = hook('b'); assert.match(b, /trust the code/i); assert.doesNotMatch(b, /Known problem/); });
test('starting a map remembers the commit it was started at', () => { const p = project({ 'a.py': 'a = 1\n' }), at = p.run('rev-parse', 'HEAD'); require('child_process').execFileSync('node', [BIN, 'start', p.dir]); assert.equal(open(path.join(p.dir, '.diorama')).conf.as_of, at.slice(0, 12)); });
test('the page is told, live and as one file', () => { const p = shop(); p.change(); const { P } = p.now(), S = require('../../lib/server.cjs'), F = S.facts(P); assert.deepEqual(F.fresh['shop/till'].changed, ['app.py#pay']); assert.ok(!('shop/van' in F.fresh) || F.fresh['shop/van'].state === 'never'); assert.match(S.page(P, false, F), /"shop\/till":\{"state":"recheck"/); });
test('what an agent checked is signed by the agent, never by the person whose computer it is', () => {
  const p = shop(); p.run('config', 'user.name', 'Ana'); const go = env => { const e = { ...process.env, ...env }; if (!env.CLAUDECODE) delete e.CLAUDECODE; execFileSync('node', [BIN, 'checked', 'till'], { cwd: p.dir, env: e }); return p.now().F.state('shop/till'); };
  const a = go({ CLAUDECODE: '1' }); assert.equal(a.state, 'current'); assert.equal(a.by, 'Claude (agent)'); assert.match(a.date, /^\d{4}-\d\d-\d\d$/); assert.equal(go({}).by, 'Ana'); });
