// Which claims on the map still match the code they were written about. Worked out each time, never typed in.
//   current  somebody checked it, and neither the words nor the code changed since
//   recheck  the code or the words changed since it was checked, or since the map was written (as_of)
//   never    nobody has checked it, and nothing is known to have changed
//   missing  a link does not open          stated   there is no code behind it
const { execFileSync } = require('child_process'), { code, fingerprint, hash } = require('./code.cjs');
const FILE = 'checked.yaml', TOP = '# Which claims were checked against the code, and what it looked like then. Written by: diorama checked\n';
const list = x => x == null ? [] : [].concat(x), uniq = L => [...new Set(L)];

// repo: look at another copy of the project, such as the worktree an agent is in
function fresh(P, M, { repo = P.repo } = {}) {
  const now = code(repo), asOf = typeof P.conf.as_of === 'string' && /^[0-9a-f]{7,64}$/i.test(P.conf.as_of) ? P.conf.as_of : null, old = asOf && code(repo, { at: asOf }), done = P.list(FILE), memo = {};
  const claim = id => id.startsWith('story/') ? M.stories[id.slice(6)] : M.nodes[id] || M.messages[id] || M.rules[id];
  const ids = () => [...Object.values(M.nodes).map(n => n.id), ...Object.keys(M.messages), ...Object.keys(M.rules), ...Object.values(M.stories).filter(s => !s.planned).map(s => 'story/' + s.id)];
  // the code a claim depends on. A part with no link of its own is inside one that has it, or holds some that do
  const below = n => n.kids.flatMap(k => [...M.nodes[k].code, ...below(M.nodes[k])]), ofPart = id => { for (let n = M.nodes[id]; n && n.type === 'part'; n = M.nodes[n.up]) if (n.code.length) return n.code; return M.nodes[id] ? uniq(below(M.nodes[id])) : []; };
  function refs(id) {
    const c = claim(id); if (!c) return [];
    if (c.type === 'part') return ofPart(id); if (c.type === 'place') return c.code; if (c.type === 'story') return uniq(c.steps.flatMap(s => [s.from, s.to]).flatMap(ofPart));
    if (c.type === 'rule') { const by = c.check && c.check.message ? M.wires.filter(w => w.message === c.check.message).flatMap(w => ofPart(w.from)) : []; return uniq([...c.test, ...(by.length || !c.about ? by : list(M.nodes[c.about].shape))]); }
    return list(c.shape);
  }
  // everything a claim says, so that rewriting a sentence or a connection asks for a new check, and moving a box does not
  const SAYS = { part: ['name', 'does', 'why', 'kind', 'runs', 'uses', 'sends'], thing: ['name', 'means', 'why', 'shape', 'fields', 'notSame'], place: ['name', 'does', 'why', 'kind', 'watch', 'starts', 'carries'], message: ['name', 'why', 'about', 'kind', 'via', 'shape', 'fields'], rule: ['must', 'why', 'about', 'check', 'broken', 'test'] };
  const steps = t => t && [t.field, t.start, t.all, t.final, t.moves.map(m => [m.from, m.to, m.by, m.why, m.when])]; // and not what the code was found to say about them
  const says = c => hash(JSON.stringify(c.type === 'story' ? [c.name, c.steps.map(s => [s.say, s.from, s.to, s.message, s.data, s.moves, s.now]), c.ends, c.given, c.start] : [...SAYS[c.type].map(k => c[k] ?? null), ...(c.type === 'thing' ? [steps(c.states), M.relations.filter(r => r.from === c.id), ...(c.up !== c.area ? [c.up] : [])] : []), ...(c.seam ? [c.seam] : [])]));
  const looks = R => hash(R.map(r => r + now.print(r)).sort().join());
  function work(id) {
    const c = claim(id), R = refs(id); if (!R.length) return { state: 'stated' }; const gone = R.filter(r => now.print(r) === null); if (gone.length) return { state: 'missing', why: 'a link does not open', changed: gone };
    const was = done[id]; if (was) return was.code !== looks(R) ? { state: 'recheck', why: 'the code changed' } : was.says !== says(c) ? { state: 'recheck', why: 'the words changed' } : { state: 'current', by: was.by, date: was.date };
    if (!old || !old.known()) return { state: 'never' }; old.load(R.map(r => r.split('#')[0])); const diff = R.filter(r => old.print(r) !== now.print(r)); return diff.length ? { state: 'recheck', why: 'the code changed', changed: diff } : { state: 'never' };
  }
  const state = id => memo[id] = memo[id] || work(id), old2 = s => s.state === 'recheck' || s.state === 'missing';
  const all = () => { const I = ids(); if (old) old.load(I.flatMap(refs).map(r => r.split('#')[0])); return Object.fromEntries(I.map(id => [id, state(id)])); };
  // a problem the map found may be fixed by now, when what it was found in changed
  const stale = b => old2(state(b.story ? 'story/' + b.story : b.by));
  function check(id, by) {
    const c = claim(id), R = refs(id); if (!c) throw new Error(`There is no claim called ${id}`); if (!R.length) throw new Error(`${id} has no link to code, so there is nothing to check it against`); const gone = R.filter(r => now.print(r) === null); if (gone.length) throw new Error(`${id} links to ${gone.join(', ')}, which does not open. Fix the link first`);
    const d = new Date, date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, keep = Object.fromEntries(Object.entries(P.list(FILE)).filter(([k]) => claim(k))); keep[id] = { code: looks(R), says: says(c), date, ...(by ? { by } : {}) };
    P.save(FILE, TOP + P.Y.dump(Object.fromEntries(Object.keys(keep).sort().map(k => [k, keep[k]])), { flowLevel: 1, lineWidth: -1 })); done[id] = keep[id]; delete memo[id];
  }
  return { refs, state, all, stale, check, asOf, lost: () => !!old && !old.known() ? asOf : null };
}
// an agent signs as itself, so nobody is said to have read what they never saw
const signer = repo => { if (process.env.CLAUDECODE) return 'Claude (agent)'; try { return execFileSync('git', ['-C', repo, 'config', 'user.name'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (e) { return ''; } };
module.exports = { fresh, fingerprint, signer };
