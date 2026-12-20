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
