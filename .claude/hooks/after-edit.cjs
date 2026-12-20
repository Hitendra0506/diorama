// After an edit: code must still parse and pass the unit tests, and an example map must still have no mistakes.
// Exit 2 hands the message back to Claude.
const { spawnSync } = require('child_process'), path = require('path'), root = path.resolve(__dirname, '../..');
let b = ''; process.stdin.on('data', d => b += d); process.stdin.on('end', () => {
  let f; try { f = JSON.parse(b).tool_input.file_path; } catch (e) { return; } if (!f) return;
  const rel = path.relative(root, f), fail = m => { console.error(m); process.exit(2); }, run = (...a) => spawnSync('node', a, { cwd: root, encoding: 'utf8' });
  if (rel.startsWith('..') || /^old\//.test(rel)) return;
  if (/\.(js|cjs)$/.test(rel) && /^(lib|bin|test\/unit)\//.test(rel)) {
    const s = run('--check', f); if (s.status) fail(`${rel} does not parse:\n${s.stderr.slice(0, 1500)}`);
    const t = run('--test', ...['model', 'review', 'hook'].map(n => `test/unit/${n}.test.cjs`)); if (t.status) fail(`Unit tests fail after editing ${rel}:\n${t.stdout.slice(-3000)}`);
  }
  const m = rel.match(/^examples\/([^/]+)\/.*\.yaml$/); if (m) { const M = require('../../lib/io.cjs').open(path.join(root, 'examples', m[1])).map(); if (M.errors.length) fail(`The ${m[1]} map has mistakes:\n${M.errors.slice(0, 8).map(e => `${e.file}:${e.line} ${e.msg}`).join('\n')}`); }
});
