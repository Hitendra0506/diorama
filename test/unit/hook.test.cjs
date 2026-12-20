const { test, after } = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'diorama-hook-')); after(() => fs.rmSync(dir, { recursive: true, force: true }));
const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); };
put('app.py', 'def pay():\n    return 1\n'); put('.diorama/diorama.yaml', 'name: T\n'); put('.diorama/areas/shop.yaml', 'area: shop\nparts:\n  till: {does: Takes money, code: app.py#pay}\n'); execFileSync('git', ['init', '-q', dir]);
const env = { ...process.env, DIORAMA_DIR: path.join(dir, '.diorama') }; delete env.DIORAMA_REPO; delete env.DIORAMA_RECORD;
const hook = input => execFileSync('node', [path.join(__dirname, '../../bin/diorama.cjs'), 'hook'], { cwd: dir, env, input, encoding: 'utf8' });
const read = id => JSON.stringify({ hook_event_name: 'PostToolUse', session_id: id, cwd: dir, tool_name: 'Read', tool_input: { file_path: path.join(dir, 'app.py') } });

test('an agent is told about a part once, the first time it opens it', () => { assert.match(JSON.parse(hook(read('s1'))).hookSpecificOutput.additionalContext, /this is Till/); assert.equal(hook(read('s1')), ''); });
test('bad input never gets in the way of the agent', () => assert.equal(hook('not json'), ''));
