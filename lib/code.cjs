// The link between the map and the code: does a link open, what does a part touch, who really moves what.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const globs = new Map, glob = g => globs.get(g) || globs.set(g, new RegExp('^' + g.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$')).get(g);

// top-level functions and classes, with their lines. Python by indentation; others by their usual words.
function symbols(src, file) {
  const L = src.split('\n'), out = [], re = file.endsWith('.py') ? /^(?:async )?(?:def|class) (\w+)/ : /^ {0,2}(?:export )?(?:default )?(?:pub )?(?:async )?(?:function|class|const|interface|type|enum|struct|trait|func|fn) (?:\([^)]*\) )?(\w+)/;
  L.forEach((l, i) => { const m = l.match(re); if (m) { let s = i; for (let t = i; t > 0 && /^(@|\)|\s+\S)/.test(L[t - 1]); t--) if (L[t - 1][0] === '@') s = t - 1; out.push({ name: m[1], from: s + 1 }); } });
  out.forEach((s, i) => s.to = out[i + 1] ? out[i + 1].from - 1 : L.length);
  if (file.endsWith('.py')) for (const c of out.filter(s => /^class /.test(L[s.from - 1] || '') || L.slice(s.from - 1, s.to).some(l => /^class /.test(l)))) { const inner = []; for (let i = c.from; i < c.to; i++) { const m = L[i].match(/^    (?:async )?def (\w+)/); if (m) inner.push({ name: `${c.name}.${m[1]}`, from: i + 1 }); } inner.forEach((s, i) => s.to = inner[i + 1] ? inner[i + 1].from - 1 : c.to); out.push(...inner); }
  return out;
}
// does this link cover this file (and, when it names functions, one of these)?
const covers = (ref, file, names) => { const [p, q] = ref.split('#'); return (p === file || file.startsWith(p.replace(/\/?$/, '/'))) && (!q || (names || []).some(n => n && (glob(q).test(n) || glob(q).test(n.split('.')[0])))); };

function code(repo) {
  const text = f => { const p = path.join(repo, f); return fs.existsSync(p) && fs.statSync(p).isFile() ? fs.readFileSync(p, 'utf8') : null; };
  function bodies(ref) {
    const [f, q] = ref.split('#'), p = path.join(repo, f); if (!fs.existsSync(p)) return null;
    if (fs.statSync(p).isDirectory()) return fs.readdirSync(p).filter(x => /\.\w+$/.test(x) && fs.statSync(path.join(p, x)).isFile()).map(x => fs.readFileSync(path.join(p, x), 'utf8'));
    const src = text(f); if (!q) return [src]; const L = src.split('\n'), hit = symbols(src, f).filter(s => glob(q).test(s.name)); return hit.length ? hit.map(s => L.slice(s.from - 1, s.to).join('\n')) : null;
  }
  const links = M => [...Object.values(M.nodes), ...Object.values(M.messages)].flatMap(n => [...(n.code || []), ...(n.shape ? [n.shape] : [])].map(ref => ({ on: n, ref })));

  function facts(M, conf) {
    const parts = Object.values(M.nodes).filter(n => n.type === 'part' && n.code.length), F = { links: {}, shapes: {}, touches: {}, moves: {}, when: Date.now() };
    for (const { ref } of links(M)) F.links[ref] = !!bodies(ref);
    const ask = { root: repo, shapes: [...new Set(links(M).map(l => l.ref).filter(r => /\.py#\w+$/.test(r)))], code: Object.fromEntries(parts.map(p => [p.id, p.code.filter(r => !/\.(tsx?|jsx?|cjs|mjs)/.test(r))])), tables: conf.read && conf.read.tables, scan: conf.read && conf.read.states };
    if (!ask.shapes.length && !ask.tables && !ask.scan) return F;
    try {
      const R = JSON.parse(execFileSync('python3', ['-I', path.join(__dirname, 'readers/python.py')], { input: JSON.stringify(ask), encoding: 'utf8', maxBuffer: 1e8 })); F.shapes = R.shapes; F.touches = R.touches;
      for (const t of Object.values(M.nodes)) if (t.type === 'thing' && t.states) {
        const cls = t.shape && t.shape.split('#')[1], words = [t.id.split('/')[1], ...t.aka], seen = new Set;
        F.moves[t.id] = R.sets.filter(s => s.field === t.states.field && t.states.all.includes(s.to) && (s.made ? s.who === cls : s.who.toLowerCase().split('_').some(w => w.length > 2 && words.some(x => x === w || (w.length < x.length && x.startsWith(w))))))
          .map(s => ({ to: s.to, file: s.file, fn: s.fn, line: s.line, made: s.made, by: (parts.find(p => p.code.some(r => covers(r, s.file, [s.fn]))) || {}).id || null })).filter(s => { const k = s.to + s.file + s.fn; return !seen.has(k) && seen.add(k); });
      }
    } catch (e) { F.error = 'Could not read the code for details: ' + String(e.message).split('\n')[0]; }
    return F;
  }
  // weaker: the part's own code names the state, though not in a way we can read as a change
  const says = (M, id, word) => { const re = new RegExp(`['"\`]${word.replace(/[^\w ]/g, '.')}['"\`]|\\.${word.replace(/\W/g, '_')}\\b`); return Object.values(M.nodes).filter(n => n.type === 'part' && M.within(n.id, id)).flatMap(n => n.code).find(r => (bodies(r) || []).some(t => re.test(t))) || null; };
  // what the code says against what the map says
  function compare(M, F) {
    const wrong = [], unknown = [];
    for (const { on, ref } of links(M)) if (!F.links[ref]) wrong.push({ on: on.id, file: on.file, say: `${on.id} points at ${ref}, which is not in the code` });
    for (const t of Object.values(M.nodes)) if (t.type === 'thing' && t.states) {
      const real = t.shape && F.shapes[t.shape] && F.shapes[t.shape].states[t.states.field];
      if (real) { const more = real.filter(s => !t.states.all.includes(s)), less = t.states.all.filter(s => !real.includes(s)); if (more.length) wrong.push({ on: t.id, file: t.file, say: `${t.id}: the code also has ${more.join(', ')}` }); if (less.length) wrong.push({ on: t.id, file: t.file, say: `${t.id}: the code has no ${less.join(', ')}` }); }
      const M2 = F.moves[t.id] || [];
      for (const m of t.states.moves) { m.seen = {}; m.near = {}; for (const b of m.by) { const hit = M2.find(s => s.to === m.to && s.by && M.within(s.by, b)); m.seen[b] = hit ? `${hit.file}:${hit.line}` : null; if (!hit) m.near[b] = says(M, b, m.to); } }
      const told = new Set(t.states.moves.flatMap(m => m.by.map(b => b + m.to)));
      for (const s of M2) if (!(s.by && told.has(s.by + s.to))) unknown.push({ on: t.id, kind: 'mover', made: s.made, say: `${s.file.split('/').pop()}:${s.line} (${s.fn}) also ${s.made ? 'creates' : 'moves'} ${t.name.toLowerCase()} ${s.made ? 'as' : 'to'} ${s.to}`, ref: `${s.file}#${s.fn}`, by: s.by });
    }
    for (const s of Object.values(M.stories)) s.steps.forEach(x => { const m = x.message && M.messages[x.message], sh = m && m.shape && F.shapes[m.shape]; if (!sh || x.n <= s.shared) return; const names = sh.fields.map(f => f.name), odd = [...new Set(x.data.flatMap(Object.keys))].filter(k => !names.includes(k)); if (odd.length) unknown.push({ on: m.id, kind: 'example', say: `“${s.name}”, step ${x.n}: the example shows ${odd.join(', ')}, which ${m.shape.split('#')[1]} does not have` }); });
    return { wrong, unknown };
  }
  // every way into the system (an endpoint, a job, a page), and the part that answers for it. The project says what counts.
  function coverage(M, conf) {
    const E = conf.read && conf.read.entries; if (!E) return null; const all = execFileSync('git', ['-C', repo, 'ls-files'], { encoding: 'utf8', maxBuffer: 1e8 }).split('\n'), parts = Object.values(M.nodes).filter(n => n.type === 'part' && n.code.length), out = [];
    for (const e of E) { const re = glob(e.files); for (const f of all) { if (!re.test(f)) continue; const src = e.has ? text(f) : null; if (e.has) { if (!src) continue; const L = src.split('\n'); for (const s of symbols(src, f)) { const top = L.slice(s.from - 1, s.to), head = top.slice(0, Math.max(1, top.findIndex(l => /^(async )?(def|class) /.test(l)))).join('\n'); const hit = head.match(new RegExp('@\\w*' + e.has.replace(/[.]/g, '\\.') + '[^(]*\\(\\s*(?:"([^"]*)")?')); if (hit) out.push({ kind: e.name, file: f, name: s.name, path: hit[1] || '', by: parts.filter(p => p.code.some(r => covers(r, f, [s.name]))).map(p => p.id) }); } } else out.push({ kind: e.name, file: f, name: '', path: '', by: parts.filter(p => p.code.some(r => covers(r, f, []))).map(p => p.id) }); } }
    return out;
  }
  return { bodies, facts, compare, links, text, coverage };
}
module.exports = { code, symbols, covers, glob };
