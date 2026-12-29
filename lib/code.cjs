// The link between the map and the code: does a link open, what does a part touch, who really moves what.
const fs = require('fs'), path = require('path'), { createHash } = require('crypto'), { execFileSync } = require('child_process'), { git, blobs } = require('./git.cjs');
const globs = new Map, glob = g => globs.get(g) || globs.set(g, new RegExp('^' + g.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$')).get(g);

// For each line of Python: does it start, and does it end, inside a string? A short string goes on only after a \
function strings(L) {
  const T = /\\[^]?|"""|'''|"|'|#/g; let open = null;
  return L.map(l => { const from = !!open; let m, on = false; l = l.replace(/\r$/, ''); T.lastIndex = 0; while (m = T.exec(l)) { const t = m[0]; if (t[0] === '\\') on = t.length === 1; else if (!open) { if (t === '#') break; open = t; } else if (t === open) open = null; else if (open.length === 1 && t.length === 3 && t[0] === open) { open = null; T.lastIndex = m.index + 1; } } if (open && open.length === 1 && !on) open = null; return { from, to: !!open }; });
}
// top-level functions and classes, with their lines. Python by indentation; others by their usual words, each going on until the
// next one that is not inside it. When that would end in the middle of a long string, it goes on further: too much is safer
function symbols(src, file) {
  const py = file.endsWith('.py'), L = src.split('\n'), out = [], re = py ? /^(?:async )?(?:def|class) (\w+)/ : /^ {0,2}(?:export )?(?:default )?(?:pub )?(?:async )?(?:function|class|const|interface|type|enum|struct|trait|func|fn) (?:\([^)]*\) )?(\w+)/;
  const S = py && /"""|'''|\\\r?\n/.test(src) ? strings(L) : null, at = (i, re) => S && S[i].from ? null : L[i].match(re), odd = (a, z) => (L.slice(a, z).join('\n').match(/"""|`/g) || []).length % 2, long = !py && /"""|`/.test(src);
  L.forEach((l, i) => { const m = at(i, re); if (m) { let s = i; for (let t = i; t > 0 && /^(@|\)|\s+\S)/.test(L[t - 1]); t--) if (L[t - 1][0] === '@') s = t - 1; out.push({ name: m[1], from: s + 1, in: py ? 0 : l.search(/\S/) }); } });
  out.forEach((s, i) => { let n = i; do { n++; while (out[n] && out[n].in > s.in) n++; s.to = out[n] ? out[n].from - 1 : L.length; } while (long && out[n] && odd(s.from - 1, s.to)); }); out.forEach(s => delete s.in);
  if (py) for (const c of out.filter(s => { for (let i = s.from - 1; i < s.to; i++) if (at(i, /^class /)) return true; return false; })) { const inner = []; for (let i = c.from; i < c.to; i++) { const m = at(i, /^    (?:async )?def (\w+)/); if (m) inner.push({ name: `${c.name}.${m[1]}`, from: i + 1 }); } inner.forEach((s, i) => s.to = inner[i + 1] ? inner[i + 1].from - 1 : c.to); out.push(...inner); }
  return out;
}
// does this link cover this file (and, when it names functions, one of these)?
const covers = (ref, file, names) => { const [p, q] = ref.split('#'); return (p === file || file.startsWith(p.replace(/\/?$/, '/'))) && (!q || (names || []).some(n => n && (glob(q).test(n) || glob(q).test(n.split('.')[0])))); };

// Code without what cannot change its meaning: blank lines, spaces at the end, and lines that are only a comment. Inside a string
// all of those are text. Where we cannot tell, every line counts, because a false alarm costs less than a missed change: that is
// any JavaScript with a template or JSX in it, and every language but Python and JavaScript.
function plain(text, file) {
  const L = text.replace(/\r\n/g, '\n').split('\n'), out = [];
  if (file.endsWith('.py')) { const S = strings(L); L.forEach((l, i) => { const b = l.trim(); if (S[i].from) out.push(l); else if (b && b[0] !== '#') out.push(S[i].to ? l : l.trimEnd()); }); }
  else if (/\.([cm]?js|ts)$/.test(file) && !/`|<\/|\/>/.test(text)) L.forEach((l, i) => { const b = l.trim(); if (i && L[i - 1].endsWith('\\')) out.push(l); else if (b && !b.startsWith('//')) out.push(l.endsWith('\\') ? l : l.trimEnd()); });
  else return text.replace(/\r\n/g, '\n').trimEnd();
  return out.join('\n');
}
const hash = x => createHash('sha256').update(x).digest('hex').slice(0, 12), fingerprint = (text, file) => hash(plain(text, file));

// the project's files as they are now, or with `at`, as they were at that commit. Each is read and taken apart once
function code(repo, { at } = {}) {
  const texts = new Map, parsed = new Map, prints = new Map; let tree = null;
  const files = () => tree = tree || new Set(git(repo, ...(at ? ['ls-tree', '-r', '-z', '--name-only', at] : ['ls-files', '-co', '-z', '--exclude-standard'])).split('\0').filter(Boolean));
  const load = L => { const want = at ? [...new Set(L.flatMap(f => files().has(f) ? [f] : within(f)))].filter(f => !texts.has(f)) : []; if (want.length) for (const [f, t] of Object.entries(blobs(repo, at, want, './'))) texts.set(f, t); };
  const text = f => { if (texts.has(f)) return texts.get(f); let t = null; if (at) { load([f]); if (texts.has(f)) return texts.get(f); } else { const p = path.join(repo, f); if (fs.existsSync(p) && fs.statSync(p).isFile()) t = fs.readFileSync(p, 'utf8'); } texts.set(f, t); return t; };
  // everything in a folder, however deep: what git keeps or would keep. Without git, or in a folder git ignores, what is there
  const walk = k => fs.readdirSync(path.join(repo, k), { withFileTypes: true }).flatMap(x => /^(\.git|node_modules|\.DS_Store)$/.test(x.name) ? [] : x.isDirectory() ? walk(k + x.name + '/') : [k + x.name]);
  const within = d => { const k = path.posix.normalize(d + '/').replace(/^\.\//, ''), L = [...files()].filter(f => f.startsWith(k)), p = path.join(repo, k); return L.length || at || !fs.existsSync(p) || !fs.statSync(p).isDirectory() ? L : walk(k); };
  const taken = f => parsed.get(f) || parsed.set(f, symbols(text(f), f)).get(f);
  // the pieces of code a link points at, each with its file. Null when the link does not open
  function pieces(ref) {
    const [f, q] = ref.split('#'), src = text(f);
    if (src === null) { const L = within(f); if (!L.length && (at || !fs.existsSync(path.join(repo, f)))) return null; load(L); return L.filter(x => text(x) !== null).map(x => ({ file: x, text: text(x), as: x })); }
    if (!q) return [{ file: f, text: src }]; const L = src.split('\n'), hit = taken(f).filter(s => glob(q).test(s.name)); return hit.length ? hit.map(s => ({ file: f, text: L.slice(s.from - 1, s.to).join('\n') })) : null;
  }
  const bodies = ref => { const p = pieces(ref); return p && p.map(x => x.text); };
  // sorted, so moving a function within its file is not a change. In a folder the names of its files count too
  const print = ref => { if (!prints.has(ref)) { const p = pieces(ref); prints.set(ref, p && hash(p.map(x => (x.as ? x.as + ' ' : '') + fingerprint(x.text, x.file)).sort().join())); } return prints.get(ref); };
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
  return { bodies, print, load, known: () => files().size > 0, facts, compare, links, text, coverage };
}
module.exports = { code, symbols, covers, glob, fingerprint, hash };
