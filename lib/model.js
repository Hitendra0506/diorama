// The map: YAML text in, one checked graph out. Shared by the command line tool, the hooks and the canvas.
// docs/standard.md describes the format. Nothing here knows about pixels, or about the web.
(function (root) {
  const list = x => x == null ? [] : Array.isArray(x) ? x : [x];
  const title = id => (s => s.charAt(0).toUpperCase() + s.slice(1))(id.split('/').pop().replace(/-/g, ' '));

  const { PART, MESSAGE, KEYS } = typeof module !== 'undefined' ? require('./ontology.js') : root.ONTOLOGY;

  function distance(a, b) {
    let row = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) { let prev = row[0]; row[0] = i; for (let j = 1; j <= b.length; j++) { const t = row[j]; row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; } }
    return row[b.length];
  }
  const nearest = (word, words) => { const s = [...words].map(w => [distance(word, w), w]).sort((a, b) => a[0] - b[0])[0]; return s && s[0] <= Math.max(2, word.length / 3) ? s[1] : null; };

  function buildMap(files, load, opts = {}) {
    const M = { version: 1, name: '', lanes: [], kinds: {}, areas: {}, nodes: {}, messages: {}, rules: {}, wires: [], relations: [], places: {}, stories: {}, changes: {}, plans: {}, plan: null, notes: [], questions: [], pins: {}, errors: [], broken: [] };
    const docs = {};
    const lineOf = (file, word) => { const L = (files[file] || '').split('\n'), i = L.findIndex(l => new RegExp('(^|[\\s{,])' + word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*:').test(l)); return i < 0 ? 0 : i + 1; };
    const err = (file, msg, word) => M.errors.push({ file, msg, line: word ? lineOf(file, word) : 0 });
    for (const [f, text] of Object.entries(files)) { try { docs[f] = load(text) || {}; } catch (e) { M.errors.push({ file: f, line: e.mark ? e.mark.line + 1 : 0, msg: e.reason || e.message }); } }
    if (M.errors.length) return M;
    const known = (file, what, obj, kind) => { for (const k of Object.keys(obj || {})) if (!k.startsWith('x-') && !KEYS[kind].includes(k)) { const n = nearest(k, KEYS[kind]); err(file, obj[k] === null && / /.test(k) ? `${what}: a comma split this text at "${k}". Put quotes around the whole sentence` : `${what}: "${k}" is not a field${n ? `. Did you mean "${n}"?` : ''}`, k); } };

    const conf = docs['diorama.yaml'] || {};
    Object.assign(M, { name: conf.name || 'System', version: conf.version || 1, pins: docs['pins.yaml'] || {}, notes: list(docs['talk/notes.yaml']), questions: list(docs['talk/questions.yaml']) });
    if (conf.as_of != null && typeof conf.as_of !== 'string') err('diorama.yaml', `as_of was not read as text. Put quotes around the commit`, 'as_of'); else if (conf.as_of != null && !/^[0-9a-f]{7,64}$/i.test(conf.as_of)) err('diorama.yaml', `as_of must be a commit, 7 letters and numbers or more, such as '1a2b3c4d'. A branch name moves, so it cannot say when the map was written`, 'as_of');
    M.lanes = list(conf.lanes).map(l => typeof l === 'string' ? { id: l, name: title(l) } : l);
    // a project's own kinds fall back to the one they are based on
    const base = (k, set) => { const seen = new Set; while (k && !set[k] && conf.kinds && conf.kinds[k] && !seen.has(k)) { seen.add(k); k = conf.kinds[k].is; } return set[k] ? k : null; };
    const kindOf = (file, what, k, set, dflt) => { if (!k) return { kind: dflt, base: dflt, icon: set[dflt] }; const b = base(k, set); if (!b) { const n = nearest(k, [...Object.keys(set), ...Object.keys(conf.kinds || {})]); err(file, `${what}: no kind called "${k}"${n ? `. Did you mean "${n}"?` : ''}`, k); } return { kind: k, base: b || dflt, icon: (conf.kinds && conf.kinds[k] && conf.kinds[k].icon) || set[b || dflt] }; };

    // ---- areas, and a plan laid over them
    const areaDocs = {};
    for (const [f, d] of Object.entries(docs)) if (/^areas\//.test(f)) areaDocs[d.area || f.slice(6, -5)] = { file: f, d: JSON.parse(JSON.stringify(d)) };
    for (const [f, d] of Object.entries(docs)) { const m = f.match(/^plans\/([^/]+)\.yaml$/); if (m) { known(f, 'plan', d, 'plan'); M.plans[m[1]] = { id: m[1], name: d.name || title(m[1]), icon: d.icon || 'hammer', demo: list(d.demo) }; } }
    const planFile = opts.plan && docs[`plans/${opts.plan}.yaml`], fresh = new Set;
    if (planFile) for (const [a, add] of Object.entries(planFile.areas || {})) {
      const t = areaDocs[a] || (areaDocs[a] = { file: `plans/${opts.plan}.yaml`, d: { area: a } });
      for (const part of ['things', 'messages', 'rules']) { t.d[part] = { ...t.d[part], ...add[part] }; for (const k in add[part]) fresh.add(`${a}/${k}`); }
      t.d.parts = t.d.parts || {};
      for (const [k, p] of Object.entries(add.parts || {})) if (t.d.parts[k]) { for (const f of ['sends']) t.d.parts[k][f] = { ...t.d.parts[k][f], ...p[f] }; for (const f of ['uses']) if (p[f]) t.d.parts[k][f] = [...list(t.d.parts[k][f]), ...list(p[f])]; } else { t.d.parts[k] = p; fresh.add(`${a}/${k}`); }
    }

    const put = (id, node, file) => { if (M.nodes[id]) err(file, `"${id}" is used twice`, id.split('/')[1]); M.nodes[id] = node; return node; };
    for (const [a, { file, d }] of Object.entries(areaDocs)) {
      known(file, a, d, 'area'); if (a === 'story' || a === 'place') err(file, `An area cannot be called "${a}", because ${a === 'story' ? 'stories' : 'places'} use that name`, 'area');
      const A = M.areas[a] = { id: a, type: 'area', name: d.name || title(a), means: d.means || '', icon: d.icon || 'shapes', lane: d.lane || null, loose: !!d.loose, file, things: [], parts: [], draft: !!d.draft };
      // a big thing is made of smaller ones. Each keeps its own short name, so moving it inside another breaks nothing
      (function things(L, up) { for (const [k, t] of Object.entries(L || {})) {
        known(file, k, t, 'thing'); known(file, k, t.states, 'states'); list(t.relations).forEach(r => known(file, k, r, 'relation')); list(t.states && t.states.moves).forEach(r => known(file, k, r, 'move'));
        const id = `${a}/${k}`; A.things.push(id);
        put(id, { id, type: 'thing', area: a, up, kids: [], name: t.name || title(k), means: t.means || '', icon: t.icon || 'circle-dot', why: t.why || '', aka: list(t.aka), shape: t.shape || null, fields: t.fields || null, states: t.states ? { field: t.states.field || 'status', start: t.states.start || null, all: list(t.states.all), final: list(t.states.final), moves: list(t.states.moves) } : null, notSame: list(t.not_same_as), draft: !!(t.draft ?? d.draft), file, raw: t }, file); if (M.nodes[up]) M.nodes[up].kids.push(id); things(t.things, id);
      } })(d.things, a);
      (function parts(L, up, depth) {
        for (const [k, p] of Object.entries(L || {})) {
          known(file, k, p, 'part'); const id = `${a}/${k}`, kd = kindOf(file, k, p.kind, PART, depth && !p.parts && !p.code ? 'step' : 'block');
          const n = put(id, { id, type: 'part', area: a, up, kids: [], name: p.name || title(k), does: p.does || '', why: p.why || '', ...kd, icon: p.icon || kd.icon, code: list(p.code), runs: list(p.runs_on), uses: list(p.uses), sends: p.sends || {}, lane: p.lane || null, seam: p.seam || '', outside: kd.base === 'outside', person: kd.base === 'person', draft: !!p.draft, planned: fresh.has(id), file }, file);
          (M.nodes[up] || A)[M.nodes[up] ? 'kids' : 'parts'].push(id); parts(p.parts, n.id, depth + 1);
        }
      })(d.parts, a, 0);
      for (const [k, m] of Object.entries(d.messages || {})) { known(file, k, m, 'message'); const kd = kindOf(file, k, m.kind, MESSAGE, 'data'); M.messages[`${a}/${k}`] = { id: `${a}/${k}`, type: 'message', area: a, name: m.name || title(k), why: m.why || '', about: m.about, ...kd, via: list(m.via), show: m.show || null, shape: m.shape || null, fields: m.fields || null, rules: [], file }; }
      for (const [k, r] of Object.entries(d.rules || {})) { known(file, k, r, 'rule'); M.rules[`${a}/${k}`] = { id: `${a}/${k}`, type: 'rule', area: a, must: r.must || title(k), why: r.why || '', about: r.about, check: r.check || null, broken: r.broken || null, test: list(r.test), file }; }
    }

    // ---- places: things that hold things
    const pf = 'places.yaml';
    (function walk(L, up) {
      for (const [k, p] of Object.entries(L || {})) {
        known(pf, k, p, 'place'); const kd = kindOf(pf, k, p.kind, PART, p.parts ? 'container' : 'block');
        if (M.places[k]) err(pf, `"${k}" is used twice`, k);
        M.places[k] = { id: 'place/' + k, key: k, type: 'place', name: p.name || title(k), does: p.does || '', why: p.why || '', ...kd, icon: p.icon || kd.icon, code: list(p.code), watch: p.watch || '', draft: !!p.draft, starts: list(p.starts), carries: list(p.carries), up: up && 'place/' + up, kids: [], outside: kd.base === 'outside', lane: p.lane || null, file: pf };
        M.nodes['place/' + k] = M.places[k]; if (up) M.places[up].kids.push('place/' + k); walk(p.parts, k);
      }
    })(docs[pf], null);

    // ---- names: short where they are clear, full where they are not
    const find = (pool, ref, near) => { ref = String(ref); if (pool[ref]) return ref; if (ref.includes('/')) return null; if (near && pool[`${near}/${ref}`]) return `${near}/${ref}`; const hit = Object.keys(pool).filter(k => k.split('/')[1] === ref && !k.startsWith('place/')); return hit.length === 1 ? hit[0] : hit.length ? { many: hit } : null; };
    const resolve = (pool, ref, near, file, what) => { const r = find(pool, ref, near); if (typeof r === 'string') return r; if (r) err(file, `${what}: "${ref}" could be ${r.many.join(' or ')}. Write the full name`, ref); else { const n = nearest(String(ref).split('/').pop(), Object.keys(pool).map(k => k.split('/')[1])); err(file, `${what}: there is no "${ref}"${n ? `. Did you mean "${n}"?` : ''}`, ref); } return null; };
    const things = Object.fromEntries(Object.entries(M.nodes).filter(([, n]) => n.type === 'thing')), parts = Object.fromEntries(Object.entries(M.nodes).filter(([, n]) => n.type === 'part'));
    const place = (k, file, what) => M.places[k] ? 'place/' + k : (err(file, `${what}: there is no place called "${k}"`, k), null);
    M.find = (ref, near) => { for (const pool of [M.nodes, M.messages, M.rules]) { const r = find(pool, ref, near); if (typeof r === 'string') return pool[r]; } return M.places[ref] || M.areas[ref] || null; };

    for (const m of Object.values(M.messages)) if (m.about) m.about = resolve(things, m.about, m.area, m.file, m.id); else err(m.file, `${m.id}: say which thing it is "about"`, m.id.split('/')[1]);
    for (const r of Object.values(M.rules)) { if (r.about) r.about = resolve(things, r.about, r.area, r.file, r.id); if (r.check) { const c = r.check.message && resolve(M.messages, r.check.message, r.area, r.file, r.id); if (c) { r.check = { ...r.check, message: c }; M.messages[c].rules.push(r.id); if (r.check.only_from) r.check.only_from = list(r.check.only_from).map(x => resolve(parts, x, r.area, r.file, r.id)).filter(Boolean); } } }
    for (const n of Object.values(parts)) {
      n.runs = n.runs.map(k => place(k, n.file, n.id)).filter(Boolean);
      for (const f of ['uses']) n[f] = n[f].map(x => resolve(parts, x, n.area, n.file, n.id)).filter(Boolean);
      for (const [c, to] of Object.entries(n.sends)) { const m = resolve(M.messages, c, n.area, n.file, n.id); for (const t of list(to)) { const b = resolve(parts, t, n.area, n.file, n.id); if (m && b) M.wires.push({ from: n.id, to: b, message: m }); } }
    }
    const up = id => { const o = []; while (id && parts[id]) { o.push(id); id = parts[id].up; } return o; };
    // "only these parts may send this" is checked against every connection, not just the ones a story uses
    for (const r of Object.values(M.rules)) if (r.check && r.check.only_from) for (const w of M.wires) if (w.message === r.check.message && !r.check.only_from.some(x => up(w.from).includes(x))) M.broken.push({ rule: r.id, say: r.broken || `${parts[w.from].name} also sends ${M.messages[w.message].name}`, story: null, step: 0, by: w.from });
    for (const t of Object.values(things)) {
      for (const r of list(t.raw.relations)) { const to = resolve(things, r.to, t.area, t.file, t.id); if (!to) continue; if (M.relations.some(x => x.from === to && x.to === t.id && x.inverse === r.verb)) err(t.file, `${t.id}: "${r.verb}" is already written on ${to}. Keep one`, 'relations'); M.relations.push({ from: t.id, to, verb: r.verb || 'relates to', inverse: r.inverse || null, each: r.each || null, inverseEach: r.inverse_each || null }); }
      t.notSame = t.notSame.map(x => resolve(things, x, null, t.file, t.id)).filter(Boolean);
      const S = t.states; if (S) { for (const s of [S.start, ...S.final, ...S.moves.flatMap(m => [...list(m.from), m.to])]) if (s && !S.all.includes(s)) err(t.file, `${t.id}: state "${s}" is not in "all"`, s); S.moves = S.moves.map(m => ({ ...m, from: list(m.from), by: list(m.by).map(b => resolve(parts, b, t.area, t.file, t.id)).filter(Boolean) })); }
      delete t.raw;
    }
    for (const p of Object.values(M.places)) { p.starts = p.starts.map(x => resolve(parts, x, null, pf, p.key)).filter(Boolean); }
    M.carrier = {}; for (const p of Object.values(M.places)) for (const c of p.carries) M.carrier[c] = p.id;

    // ---- the family tree
    M.chain = id => { const out = []; let n = M.nodes[id] || M.areas[id]; while (n) { out.unshift(n.id); n = n.up && (M.nodes[n.up] || M.areas[n.up]); } return out; };
    M.within = (id, top) => M.chain(id).includes(top);
    const home = id => { for (const a of M.chain(id).reverse()) { const n = M.nodes[a]; if (n && n.runs && n.runs.length) return n.runs[0]; if (n && n.outside) return n.id; } return null; };
    M.home = home;
    M.via = w => { const m = M.messages[w.message]; let v = m.via.length ? m.via : [{ job: 'queue', record: 'store', signal: 'call' }[m.base] || 'direct']; return v.filter(x => x !== 'direct' || home(w.from) !== home(w.to)); };
    // the sender puts a message down in each carrier; the receiver picks it up from the last one
    M.route = w => { const c = M.via(w).map(v => M.carrier[v]).filter(Boolean); return c.length ? [...c.map(x => [w.from, x]), [c[c.length - 1], w.to]] : [[w.from, w.to]]; };

    // ---- stories
    const storyDocs = Object.entries(docs).filter(([f]) => /^stories\//.test(f)).map(([f, d]) => [f, f.slice(8, -5), d]);
    if (planFile && planFile.story) storyDocs.push([`plans/${opts.plan}.yaml`, opts.plan, planFile.story]);
    const byId = Object.fromEntries(storyDocs.map(([, id, d]) => [id, d]));
    for (const [f, id, d] of storyDocs) {
      known(f, id, d, 'story'); let own = list(d.steps), shared = 0; const w = d.what_if, B = w && byId[w.of];
      if (w && !B) err(f, `there is no story called "${w.of}"`, 'what_if');
      if (B && w.same_until) { const n = list(B.steps).findIndex(s => s.id === w.same_until); if (n < 0) err(f, `"${w.of}" has no step called "${w.same_until}"`, 'what_if'); else { own = [...list(B.steps).slice(0, n + 1), ...own]; shared = n + 1; } }
      const given = d.given || (B && B.given) || {}, start = d.start || (B && B.start) || {}; let now = { ...start }, live = {};
      const steps = own.map((s, i) => {
        if (i >= shared) known(f, `step ${i + 1}`, s, 'step');
        const from = resolve(parts, s.from, null, f, `step ${i + 1}`), to = resolve(parts, s.to, null, f, `step ${i + 1}`), message = resolve(M.messages, s.send, from && from.split('/')[0], f, `step ${i + 1}`);
        // a step inside a part may use what its parent sends
        if (from && to && message && from !== to && !M.wires.some(w => w.message === message && M.within(from, w.from) && M.within(to, w.to)) && !(M.nodes[from].up === M.nodes[to].up && M.nodes[from].base === 'step')) err(f, `step ${i + 1}: ${from} does not send ${message} to ${to}`);
        const data = list(s.data), was = now; for (const k of Object.keys(s.now || {})) if (!(k in start)) err(f, `step ${i + 1}: "${k}" is not in the story's start`, k); now = { ...now, ...s.now };
        const moves = {}, before = {}; for (const [t, st] of Object.entries(s.moves || {})) { const T = resolve(things, t, null, f, `step ${i + 1}`); if (!T) continue; const S = things[T].states; if (!S || !S.all.includes(st)) { err(f, `step ${i + 1}: ${T} has no state "${st}"`, t); continue; } const prev = live[T]; if (prev && prev !== st && !S.moves.some(m => m.to === st && m.from.includes(prev))) err(f, `step ${i + 1}: ${T} cannot go from ${prev} to ${st}`, t); before[T] = prev || null; moves[T] = st; live = { ...live, [T]: st }; }
        let broken = null; for (const rid of message ? M.messages[message].rules : []) { const r = M.rules[rid]; if (!r.check.total) continue; const lim = given[r.check.at_most]; if (lim == null) continue; const total = data.reduce((t, x) => t + (x[r.check.total] || 0), 0), $ = x => /cents/.test(r.check.total) ? '$' + (x / 100).toFixed(2).replace('.00', '') : x; if (total > lim) { broken = { rule: rid, say: (r.broken || r.must).replace('{total}', $(total)).replace('{limit}', $(lim)) }; M.broken.push({ ...broken, story: id, step: i, by: from }); } }
        return { n: i + 1, id: s.id || null, say: s.say || '', from, to, message, data, was, now, moves, before, states: live, broken };
      });
      M.stories[id] = { id, type: 'story', name: d.name || title(id), icon: d.icon || 'play', order: d.order || 99, note: d.note || '', draft: !!d.draft, also: list(d.also), of: w ? w.of : null, shared, given, start, ends: d.ends || { say: 'The end', good: true }, steps, recorded: d.recorded || null, planned: id === opts.plan, file: f };
    }
    for (const [f, d] of Object.entries(docs)) { const m = f.match(/^changes\/([^/.]+)\.yaml$/); if (m) M.changes[m[1]] = { id: m[1], name: d.name || title(m[1]), say: d.say || '', why: d.why || '', base: d.base || '', head: d.head || '', tests: d.tests || { files: 0, add: 0 }, files: d.files || 0, add: d.add || 0, del: d.del || 0, commits: list(d.commits), parts: Object.fromEntries(Object.entries(d.parts || {}).map(([k, v]) => [resolve(M.nodes, k, null, f, 'parts'), { ...v, now: list(v && v.now) }]).filter(([k]) => k)), touched: list(d.touched || Object.keys(d.parts || {})).map(x => resolve(M.nodes, x, null, f, 'touched')).filter(Boolean), unmapped: d.unmapped && !Array.isArray(d.unmapped) ? Object.entries(d.unmapped).map(([name, v]) => ({ name, ...v })) : list(d.unmapped).map(name => ({ name })), before: d.before || {} }; }
    if (planFile) M.plan = { ...M.plans[opts.plan], mine: [...fresh].filter(id => parts[id]), log: list(docs[`plans/${opts.plan}.log.yaml`]) };

    // ---- one map: people and work from left to right, and underneath, the machines it all stands on
    M.view = () => {
      const kids = {}, roots = [], laneOf = {}, edges = [], ground = [], up = {}, add = (u, id) => u ? (kids[u] = kids[u] || []).push(id) : roots.push(id), lane = id => M.lanes.findIndex(l => l.id === id);
      const down = (id, u) => { add(u, id); M.nodes[id].kids.forEach(k => down(k, id)); };
      for (const A of Object.values(M.areas)) { if (!A.parts.length && !A.things.length) continue; if (A.loose) A.parts.forEach(p => { down(p, null); const l = lane(M.nodes[p].lane || A.lane); if (l >= 0) laneOf[p] = l; }); else { add(null, A.id); kids[A.id] = []; A.parts.forEach(p => down(p, A.id)); if (A.lane) laneOf[A.id] = lane(A.lane); } }
      for (const w of M.wires) edges.push({ from: w.from, to: w.to, message: w.message }); for (const n of Object.values(parts)) n.uses.forEach(u => edges.push({ from: n.id, to: u }));
      const inside = p => { if (p.up) (kids[p.up] = kids[p.up] || []).push(p.id); else ground.push(p.id); p.kids.forEach(k => inside(M.nodes[k])); }; Object.values(M.places).filter(p => !p.up).forEach(inside);
      for (const [k, v] of Object.entries(kids)) v.forEach(x => up[x] = k);
      return { roots, ground, kids, up, laneOf, edges };
    };
    M.carriers = m => { const x = M.messages[m]; return (x.via.length ? x.via : [{ job: 'queue', record: 'store' }[x.base]]).map(v => M.carrier[v]).filter(Boolean); };

    // ---- who is touched if this stops or changes
    M.affected = id => { const n = M.nodes[id]; if (!n) return []; const hit = new Set; if (n.type === 'place') { const all = new Set([id, ...Object.values(M.places).filter(p => M.within(p.id, id)).map(p => p.id)]); for (const x of Object.values(parts)) if (x.runs.some(r => all.has(r))) hit.add(x.id); for (const a of all) M.places[a.slice(6)].starts.forEach(s => hit.add(s)); for (const w of M.wires) if (M.route(w).some(([, b]) => all.has(b))) { hit.add(w.from); hit.add(w.to); } } else if (n.type === 'thing') { for (const w of M.wires) if (M.messages[w.message].about === id) { hit.add(w.from); hit.add(w.to); } (n.states ? n.states.moves : []).forEach(m => m.by.forEach(b => hit.add(b))); } else { const q = [id]; while (q.length) { const a = q.pop(); for (const w of M.wires) if (M.within(w.from, a) && !hit.has(w.to) && w.to !== id) { hit.add(w.to); if (!M.nodes[w.to].outside) q.push(w.to); } } } return [...hit].filter(x => parts[x] && !parts[x].outside); };

    // the interface of an area, or of any part, is simply what crosses its edge. Nobody writes it down, so it cannot go stale
    M.edge = a => { const own = x => M.within(x, a), loose = x => M.nodes[x].person, pick = f => [...new Map(M.wires.filter(f).map(w => [w.message, w])).values()].map(w => ({ message: w.message, from: M.wires.filter(x => x.message === w.message && f(x)).map(x => x.from), to: M.wires.filter(x => x.message === w.message && f(x)).map(x => x.to) })); return { takes: pick(w => own(w.to) && !own(w.from) && !loose(w.from)), gives: pick(w => own(w.from) && !own(w.to) && !loose(w.to)) }; };

    // ---- when a part does its work: a clock starts it, a person uses it, or a message reaches it
    M.when = id => { const own = M.chain(id).filter(x => parts[x]), clock = Object.values(M.places).filter(p => p.starts.some(s => own.includes(s))), who = Object.values(parts).filter(p => p.uses.some(u => own.includes(u))), inn = M.wires.filter(w => M.within(w.to, id) && !M.within(w.from, id)); return [...clock.map(p => ({ kind: 'clock', by: p.id })), ...who.map(p => ({ kind: 'person', by: p.id })), ...[...new Map(inn.map(w => [w.from + w.message, w])).values()].map(w => ({ kind: 'message', by: w.from, message: w.message }))]; };

    // ---- questions the map asks of itself
    M.gaps = () => {
      const G = [], used = new Set(Object.values(M.stories).flatMap(s => s.steps.map(x => x.message))), told = new Set(Object.values(M.stories).flatMap(s => s.steps.flatMap(x => M.chain(x.from).concat(M.chain(x.to)))));
      for (const t of Object.values(things)) if (t.states) { const into = new Set([t.states.start, ...t.states.moves.map(m => m.to)]); const none = t.states.all.filter(s => !into.has(s)); if (none.length) G.push({ on: t.id, kind: 'state', say: `Nothing on the map moves ${t.name.toLowerCase()} to ${none.join(', ')}` }); }
      for (const m of Object.values(M.messages)) if (!used.has(m.id)) G.push({ on: m.id, kind: 'message', say: `No story shows “${m.name}”` });
      for (const p of Object.values(parts)) if (!p.outside && !p.person && !p.planned && p.base !== 'step') { if (!p.code.length && !p.kids.length) G.push({ on: p.id, kind: 'code', say: `${p.name} has no link to code` }); if (!told.has(p.id)) G.push({ on: p.id, kind: 'story', say: `No story goes through ${p.name}` }); }
      for (const r of Object.values(M.rules)) if (!r.check && !r.test.length) G.push({ on: r.id, kind: 'rule', say: `Nothing checks “${r.must}”` });
      for (const id of new Set(M.wires.filter(w => M.nodes[w.from].area !== M.nodes[w.to].area).map(w => w.message))) if (!M.messages[id].shape && !M.messages[id].fields) G.push({ on: id, kind: 'shape', say: `“${M.messages[id].name}” crosses between areas, but its fields are not linked` });
      return G;
    };
    return M;
  }
  root.buildMap = buildMap; if (typeof module !== 'undefined') module.exports = { buildMap, PART, MESSAGE };
})(typeof window === 'undefined' ? globalThis : window);
