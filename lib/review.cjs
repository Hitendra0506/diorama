// What really changed between two moments, sorted by the parts of the map. A pull request and an agent's work are the same question.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), { code, symbols, covers } = require('./code.cjs');
const TEST = /(^|\/)(tests?|__tests__|e2e)\/|\.(test|spec)\.|(^|\/)(test_|conftest)/, LIMIT = 220;
const git = (repo, ...x) => { try { return execFileSync('git', ['-C', repo, ...x], { encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { return ''; } };
// many files at one commit in one call: starting git once per file is what used to make a big review slow
function blobs(repo, rev, files) {
  const out = {}; if (!files.length) return out; let b; try { b = execFileSync('git', ['-C', repo, 'cat-file', '--batch'], { input: files.map(f => `${rev}:${f}\n`).join(''), maxBuffer: 1e9, stdio: ['pipe', 'pipe', 'ignore'] }); } catch (e) { for (const f of files) out[f] = git(repo, 'show', `${rev}:${f}`); return out; }
  let i = 0; for (const f of files) { const n = b.indexOf(10, i), m = b.toString('utf8', i, n).match(/^[0-9a-f]{40,64} (\w+) (\d+)$/); i = n + 1; out[f] = m && m[1] === 'blob' ? b.toString('utf8', i, i + +m[2]) : ''; if (m) i += +m[2] + 1; } return out; // no match: the file is not there at that commit
}
// one diff for everything, cut up by file. The names come from git in the same order, so odd file names cannot confuse it
function diffs(repo, range, files) {
  const out = {}; if (!files.length) return out; const all = git(repo, 'diff', '--no-renames', '--no-ext-diff', '-U3', ...range, '--'), cut = all.split(/^(?=diff --git )/m).filter(Boolean), names = git(repo, 'diff', '--no-renames', '--name-only', '-z', ...range, '--').split('\0').filter(Boolean);
  if (cut.length === names.length) names.forEach((f, i) => out[f] = cut[i]); return out;
}
const safe = r => /^[\w][\w./~^-]*$/.test(r || '');

// remember how the files stand before an agent starts, uncommitted work included, without touching anything
const snapshot = repo => ({ base: git(repo, '-c', 'user.name=diorama', '-c', 'user.email=diorama@localhost', 'stash', 'create').trim() || git(repo, 'rev-parse', 'HEAD').trim(), had: git(repo, 'ls-files', '-o', '--exclude-standard').split('\n').filter(Boolean).slice(0, 2000) });

// head left out: the files as they are now. only: look at these files alone
function review(P, M, { repo = P.repo, base, head, only, had = [] }) {
  if (!safe(base) || (head && !safe(head))) return null;
  const out = { files: 0, add: 0, del: 0, tests: { files: 0, add: 0 }, parts: {}, loose: {}, messages: [] }, links = code(repo).links(M), own = path.relative(repo, P.D), range = head ? [base, head] : [base], msgs = new Set;
  const ours = f => own && !own.startsWith('..') && f.startsWith(own + '/'), now = f => { if (head) return NEW[f] || ''; const p = path.join(repo, f); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : ''; };
  const fresh = head ? [] : git(repo, 'ls-files', '-o', '--exclude-standard').split('\n').filter(f => f && !had.includes(f)), all = [...git(repo, 'diff', '--no-renames', '--name-only', '-z', ...range, '--').split('\0').filter(Boolean), ...fresh].filter(f => !ours(f) && (!only || only.includes(f)));
  const fields = (src, s) => s && /^class /m.test(src.split('\n').slice(s.from - 1, s.to).join('\n')) ? src.split('\n').slice(s.from - 1, s.to).map(l => (l.match(/^ {4}(\w+)\s*:/) || [])[1]).filter(Boolean) : [];
  const old = all.filter(f => !fresh.includes(f)), OLD = blobs(repo, base, old), NEW = head ? blobs(repo, head, all) : {}, DIFF = diffs(repo, range, old);
  for (const f of all) {
    out.files++; const isNew = fresh.includes(f), b = now(f), D = isNew ? ['@@ -0,0 +1 @@', ...b.split('\n').map(l => '+' + l)] : (DIFF[f] ?? git(repo, 'diff', '--no-renames', '-U3', ...range, '--', f)).split('\n'), a = isNew ? '' : OLD[f], A = symbols(a, f), B = symbols(b, f), by = {}; let x = 0, y = 0, hunk = null; const hunks = [];
    for (const l of D) { const m = l.match(/^@@ -(\d+)\S* \+(\d+)/); if (m) { x = +m[1]; y = +m[2]; hunks.push(hunk = []); continue; } if (!hunk || l[0] === '\\' || l === '') continue; const at = (S, n) => (S.filter(s => s.from <= n && s.to >= n).pop() || { name: '' }).name; if (l[0] === '+') hunk.push({ t: l, fn: at(B, y), n: y++, k: 'add' }); else if (l[0] === '-') hunk.push({ t: l, fn: at(A, x++), k: 'del' }); else { hunk.push({ t: l, n: y++ }); x++; } }
    const test = TEST.test(f); if (test) out.tests.files++;
    for (const h of hunks) { let fn = (h.find(l => l.k) || {}).fn || '', seg = null; for (const l of h) { if (l.k) { out[l.k]++; if (test && l.k === 'add') out.tests.add++; if (l.fn !== fn && l.t.slice(1).trim()) { fn = l.fn; seg = null; } } const o = by[fn] = by[fn] || { add: 0, del: 0, lines: [] }; if (!seg) { seg = fn || ' '; if (o.lines.length) o.lines.push('~'); } if (l.k && l.t.slice(1).trim()) o[l.k]++; if (o.lines.length < LIMIT) o.lines.push(l.t.slice(0, 240)); else o.cut = true; } }
    if (test) continue;
    for (const [fn, c] of Object.entries(by)) {
      if (!c.add && !c.del) continue; const sa = A.find(s => s.name === fn), sb = B.find(s => s.name === fn), kind = !fn ? null : !sa ? 'new' : !sb ? 'gone' : 'changed', mine = links.filter(l => covers(l.ref, f, [fn || null])), F0 = fields(a, sa), F1 = fields(b, sb), more = F1.filter(q => !F0.includes(q)), less = F0.filter(q => sb && !F1.includes(q));
      mine.filter(l => l.on.type === 'message').forEach(l => msgs.add(l.on.id)); const parts = [...new Set(mine.filter(l => l.on.type === 'part').map(l => l.on.id))].filter((p, i, all) => !all.some(q => q !== p && M.within(q, p)));
      const put = (o, k) => { const e = o[k] = o[k] || { add: 0, del: 0, functions: {}, code: [] }; e.add += c.add; e.del += c.del; if (kind) (e.functions[kind] = e.functions[kind] || []).push(fn); if (more.length) e.fields = [...(e.fields || []), ...more]; if (less.length) e.gone = [...(e.gone || []), ...less]; e.code.push({ file: f, fn, kind, lines: c.lines, ...(c.cut ? { cut: true } : {}) }); };
      if (parts.length) parts.forEach(p => put(out.parts, p)); else put(out.loose, f.split('/').pop() + (fn ? '#' + fn : ''));
    }
  }
  out.messages = [...msgs]; return out;
}
const ofSession = (P, M, s, others) => s.base && s.top ? review(P, M, { repo: s.top, base: s.base, had: s.had, ...(others ? { only: s.edited } : {}) }) : null;
const commits = (repo, base, head) => git(repo, 'log', '--reverse', '--format=%h %s', `${base}..${head}`).split('\n').filter(Boolean).map(l => ({ sha: l.split(' ')[0], say: l.slice(l.indexOf(' ') + 1) }));
module.exports = { review, snapshot, ofSession, commits, safe };
