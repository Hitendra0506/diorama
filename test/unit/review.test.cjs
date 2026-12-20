const { test, after } = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const { open } = require('../../lib/io.cjs'), { review } = require('../../lib/review.cjs'), { code, symbols } = require('../../lib/code.cjs');
delete process.env.DIORAMA_REPO; // or the test would read somebody's real project
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'diorama-test-')); after(() => fs.rmSync(dir, { recursive: true, force: true }));
const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); };
const git = (...a) => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8' }).trim();
put('app.py', 'def pay():\n    return 1\n\n\ndef ship():\n    return 1\n');
put('.diorama/diorama.yaml', 'name: T\n'); put('.diorama/areas/shop.yaml', 'area: shop\nparts:\n  till: {does: Takes money, code: app.py#pay}\n');
git('init', '-q'); git('add', '.'); git('commit', '-qm', 'one'); const base = git('rev-parse', 'HEAD');
put('app.py', 'def pay():\n    return 2\n\n\ndef ship():\n    return 2\n'); git('commit', '-qam', 'two');
const P = open(path.join(dir, '.diorama'));

test('a change lands on the part that owns the function, and the rest is shown as not on the map', () => { const r = review(P, P.map(), { base, head: 'HEAD' }); assert.deepEqual(Object.keys(r.parts), ['shop/till']); assert.deepEqual(r.parts['shop/till'].functions, { changed: ['pay'] }); assert.deepEqual(Object.keys(r.loose), ['app.py#ship']); assert.equal(r.files, 1); });
test('files that are new, gone or oddly named are read at the right commit', () => { const was = git('rev-parse', 'HEAD'); put('új file.py', 'def a():\n    return 1\n'); fs.rmSync(path.join(dir, 'app.py')); git('add', '-A'); git('commit', '-qm', 'three'); const r = review(P, P.map(), { base: was, head: 'HEAD' }); git('reset', '-q', '--hard', was); assert.deepEqual(r.parts['shop/till'].functions, { gone: ['pay'] }); assert.deepEqual(r.loose['új file.py#a'].functions, { new: ['a'] }); });
test('something that is not a commit is refused', () => assert.equal(review(P, P.map(), { base: '--output=x', head: 'HEAD' }), null));
test('a link to a function that is gone is reported', () => { const C = code(dir), M = P.map(); M.nodes['shop/till'].code = ['app.py#refund']; assert.equal(C.compare(M, C.facts(M, P.conf)).wrong.length, 1); });
test('methods are found with the class they belong to', () => assert.deepEqual(symbols('class A:\n    def b(self):\n        pass\n', 'a.py').map(s => s.name), ['A', 'A.b']));
