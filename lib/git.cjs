// The few things asked of git. A failure is an empty answer: a project without git still has a map.
const { execFileSync } = require('child_process');
const git = (repo, ...x) => { try { return execFileSync('git', ['-C', repo, ...x], { encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { return ''; } };
const safe = r => /^[\w][\w./~^-]*$/.test(r || '');
// `from` is './' when the files are named from this folder, and empty when they are named from the top of the repository.
// many files at one commit in one call: starting git once per file is what used to make a big review slow
function blobs(repo, rev, files, from = '') {
  const out = {}; if (!files.length) return out; let b; try { b = execFileSync('git', ['-C', repo, 'cat-file', '--batch'], { input: files.map(f => `${rev}:${from}${f}\n`).join(''), maxBuffer: 1e9, stdio: ['pipe', 'pipe', 'ignore'] }); } catch (e) { for (const f of files) out[f] = git(repo, 'show', `${rev}:${from}${f}`); return out; }
  let i = 0; for (const f of files) { const n = b.indexOf(10, i), m = b.toString('utf8', i, n).match(/^[0-9a-f]{40,64} (\w+) (\d+)$/); i = n + 1; out[f] = m && m[1] === 'blob' ? b.toString('utf8', i, i + +m[2]) : ''; if (m) i += +m[2] + 1; } return out; // no match: the file is not there at that commit
}
module.exports = { git, safe, blobs };
