// Claude Code calls this as it works. It puts the agent on the map, hands it your notes, tells it what a part promises
// the first time it opens one, and asks for upkeep when the map goes stale. It must never get in the way: errors end quietly.
const fs = require('fs'), path = require('path'), { symbols, covers } = require('./code.cjs'), { snapshot, ofSession } = require('./review.cjs'), { fresh } = require('./fresh.cjs');
const CODE = /\.(py|tsx?|jsx?|cjs|mjs|go|rs|java|kt|rb|cs|php|swift|c|cpp|h)$/, TEST = /(^|\/)(tests?|__tests__|node_modules|migrations|alembic)\/|\.(test|spec)\.|(^|\/)(test_|conftest)/;
const topOf = f => { for (let d = path.dirname(f); ; d = path.dirname(d)) { if (fs.existsSync(path.join(d, '.git'))) return d; if (d === path.dirname(d)) return null; } };
// one line per message, so a real run can become a story: DIORAMA_RECORD=run.jsonl
const record = (who, to, what, data, moves) => { if (process.env.DIORAMA_RECORD) fs.appendFileSync(process.env.DIORAMA_RECORD, JSON.stringify({ who, to, what, data, ...(moves ? { moves } : {}) }) + '\n'); };

function run(P) { let b = ''; process.stdin.on('data', d => b += d); process.stdin.on('end', () => { try { handle(JSON.parse(b), P); } catch (e) { if (process.env.DIORAMA_DEBUG) console.error(e); } }); }

// agents read much of the code through the shell, so understand the few commands they use for that: sed -n 10,90p file, cat, head, tail
function shell(cmd, cwd) {
  const out = []; let at = cwd || process.cwd();
  for (const seg of String(cmd || '').split(/&&|\|\||[;\n]/)) {
    const c = seg.split('|')[0].trim(), w = (c.match(/"[^"]*"|'[^']*'|\S+/g) || []).map(x => x.replace(/^["']|["']$/g, '')); if (!w.length) continue;
    if (w[0] === 'cd' && w[1]) { at = path.resolve(at, w[1]); continue; }
    const k = w.findIndex(x => /(^|\/)diorama(\.cjs)?$/.test(x)); if (k >= 0 && k < 2 && w[k + 1] === 'show') { w.slice(k + 2).forEach(x => out.push({ show: x })); continue; }
    const file = w.slice(1).filter(x => CODE.test(x)).map(x => path.resolve(at, x)); if (!file.length) continue;
    if (w[0] === 'sed' && w.includes('-n')) { const R = [...c.matchAll(/(\d+),(\d+)p/g)]; R.forEach(r => out.push({ f: file[0], a: +r[1], z: +r[2] })); }
    else if (/^(cat|nl|bat)$/.test(w[0])) file.forEach(f => out.push({ f, a: 1, z: 1e9 }));
    else if (w[0] === 'head') out.push({ f: file[0], a: 1, z: +(c.match(/-n?\s*(\d+)/) || [0, 10])[1] });
  }
  return out;
}

function handle(ev, P) {
  const E = ev.hook_event_name, id = String(ev.session_id || 'x').replace(/[^\w-]/g, ''), dir = path.join(P.D, 'live'), file = path.join(dir, id + '.json');
  record('claude', 'hook', 'event', { hook_event_name: E, ...(ev.tool_name ? { tool_name: ev.tool_name } : {}) });
  const S = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { id, name: 'Claude', state: 'working', parts: {}, loose: [], told: [], fresh: [], edited: [], trail: [] };
  const M = P.map(); if (M.errors.length && E !== 'Stop') return;
  record('map-files', 'model', 'map-text', { files: Object.keys(P.read()).length }); record('model', 'hook', 'graph', { nodes: Object.keys(M.nodes).length, wires: M.wires.length });
  const keep = () => { S.at = Date.now(); fs.mkdirSync(dir, { recursive: true }); const q = file + '.' + process.pid; fs.writeFileSync(q, JSON.stringify(S)); fs.renameSync(q, file); record('hook', 'live-files', 'presence', { state: S.state, verb: S.verb || null, now: S.now || null }, { session: S.state.toUpperCase() }); };
  const tell = t => { if (!t.length) return; console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: E, additionalContext: t.join('\n') } })); record('hook', 'claude', 'context', { text: t.join(' ') }); };
  const name = x => (M.find(x) || { name: x }).name, parts = Object.values(M.nodes).filter(n => n.type === 'part' && n.code.length);
  // each note is handed over once: to this session, or to whoever touches the part it was left on
  const notes = f => { const L = M.notes.filter(c => !c.read && f(c.on)); if (!L.length) return []; L.forEach(c => c.read = true); P.save('talk/notes.yaml', P.Y.dump(M.notes)); return L.map(c => `The user left a note ${c.on[0] === '@' ? 'for you' : `on ${name(c.on)}`} on the map: "${c.text}"`); };
  const mine = on => on === '@' + id || !!S.parts[on];
  const promise = (n, repo) => {
    const F = fresh(P, M, { repo }), old = F.state(n.id).state === 'recheck', out = M.wires.filter(w => M.within(w.from, n.id)), rules = [...new Set(out.flatMap(w => M.messages[w.message].rules))], broken = M.broken.find(b => M.within(b.by, n.id) && !F.stale(b));
    const moves = Object.values(M.nodes).filter(t => t.states).flatMap(t => t.states.moves.filter(m => m.by.includes(n.id)).map(m => `${t.name} to ${m.to}`));
    return `Map: this is ${n.name} (${M.areas[n.area].name}). ${n.does}.${n.why ? ` Why: ${n.why.replace(/\.$/, '')}.` : ''}${out.length ? ` Sends ${[...new Set(out.map(w => M.messages[w.message].name + ' to ' + name(w.to)))].join(', ')}.` : ''}${moves.length ? ` Moves ${[...new Set(moves)].join(', ')}.` : ''}${rules.length ? ` Rule: ${rules.map(r => M.rules[r].must + (M.rules[r].why ? ` (${M.rules[r].why.replace(/\.$/, '')})` : '')).join('. ')}.` : ''}${broken ? ` Known problem: ${broken.say}.` : ''}${old ? ' The code changed after this was written, so trust the code.' : ''}`;
  };
  const cli = `node "${path.resolve(__dirname, '../bin/diorama.cjs')}"`;

  const others = () => fs.existsSync(dir) && fs.readdirSync(dir).some(f => { if (!f.endsWith('.json') || f === id + '.json') return false; try { const x = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); return x.top === S.top && x.state !== 'done' && Date.now() - x.at < 36e5; } catch (e) { return false; } });
  const tally = () => { const r = ofSession(P, M, S, others()); S.sum = r ? { parts: Object.keys(r.parts).length, files: r.files, add: r.add, del: r.del } : null; return r; };
  if (E === 'SessionEnd') { // work that changed something stays, ready to be reviewed. The rest is forgotten
    const r = tally(); if (!r || !r.files) return fs.rmSync(file, { force: true }); Object.assign(S, { state: 'done', now: null, verb: null, review: r }); keep();
    if (process.env.DIORAMA_KEEP) { const d = path.join(P.D, 'recordings'); fs.mkdirSync(d, { recursive: true }); const { base, had, top, ...open } = S; fs.writeFileSync(path.join(d, id + '.session.json'), JSON.stringify(open)); }
    const done = fs.readdirSync(dir).filter(f => f.endsWith('.json')).map(f => path.join(dir, f)).filter(f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')).state === 'done'; } catch (e) { return false; } }).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs); done.slice(12).forEach(f => fs.rmSync(f, { force: true })); return;
  }
  if (E === 'SessionStart') { S.state = 'idle'; if (!S.base) { S.top = topOf(path.join(ev.cwd || process.cwd(), 'x')) || P.repo; Object.assign(S, snapshot(S.top)); } keep(); return tell([`This project has a living map. ${cli} show <name> prints one part, thing or message in a few lines; find <word> searches it; impact <name> says what a change touches. Areas: ${Object.values(M.areas).filter(a => !a.loose).map(a => `${a.id} (${a.means.replace(/\.$/, '')})`).join('; ')}.`, ...notes(mine)]); }
  if (E === 'UserPromptSubmit') { Object.assign(S, { state: 'working', verb: 'reading the request', now: null, title: String(ev.prompt || '').replace(/\s+/g, ' ').slice(0, 220) }); keep(); return tell(notes(mine)); }
  if (E === 'Notification') { if (/permission|elicitation/.test(ev.notification_type || '')) { S.state = 'waiting'; keep(); } return; }

  if (E === 'PostToolUse') {
    const i = ev.tool_input || {}, t = ev.tool_name, f0 = i.file_path || i.notebook_path, say = []; S.state = 'working'; S.trail = S.trail || [];
    const step = (on, did, f) => { const was = S.trail[S.trail.length - 1]; if (!was || was.on !== on || was.did !== did) S.trail = [...S.trail, { on, did, ...(f ? { file: f } : {}), at: Date.now() }].slice(-200); S.now = on; const o = S.parts[on] || {}; S.parts[on] = { did: did === 'edited' || o.did === 'edited' ? 'edited' : did === 'read' || o.did === 'read' ? 'read' : did, at: Date.now() }; };
    const visits = f0 ? [{ f: f0, edit: /Edit|Write/.test(t), a: t === 'Read' && i.offset || 1, z: t === 'Read' && i.limit ? (i.offset || 1) + i.limit - 1 : 1e9 }] : t === 'Bash' ? shell(i.command, ev.cwd) : []; let any = false;
    for (const v of visits) {
      if (v.show) { const n = M.find(v.show), m = n || M.nodes[v.show] || M.messages[v.show]; const on = m && m.type === 'part' ? m.id : null; if (on) { any = true; step(on, 'looked up'); S.verb = 'looking up'; } continue; }
      const { f, edit } = v; if (!path.isAbsolute(f)) continue; const top = topOf(f) || (f.startsWith(P.repo + path.sep) ? P.repo : null), rel = top ? path.relative(top, f) : null; if (!rel || f.startsWith(P.D + path.sep)) continue; // only code in a project, not the map's own files
      any = true; let names = [], { a, z } = v;
      if (CODE.test(f) && fs.existsSync(f)) { const src = fs.readFileSync(f, 'utf8'); if (t === 'Edit' && i.new_string) { const at = src.indexOf(i.new_string); if (at >= 0) { a = src.slice(0, at).split('\n').length; z = a + i.new_string.split('\n').length - 1; } } names = symbols(src, f).filter(s => s.to >= a && s.from <= z).map(s => s.name); }
      const hit = parts.filter(n => n.code.some(r => covers(r, rel, names)));
      if (hit.length && (edit || hit.length < 3)) { // reading a whole shared file says little about which part matters, so do not guess
        for (const n of hit) { step(n.id, edit ? 'edited' : 'read', rel); if (!S.told.includes(n.id)) { S.told.push(n.id); say.push(promise(n, top)); } } S.verb = edit ? 'editing' : 'reading'; if (edit) S.owe = [...new Set([...(S.owe || []), ...hit.map(n => n.id)])];
      } else { S.verb = edit ? 'editing' : 'reading'; }
      if (edit) { S.wrote = Date.now(); S.top = S.top || top; if (!S.edited.includes(rel)) S.edited.push(rel); if (!hit.length && CODE.test(rel) && !TEST.test(rel) && !S.loose.includes(rel)) { S.loose.push(rel); if ((ev.tool_response || {}).type === 'create') S.fresh.push(rel); } }
    }
    if (t === 'Bash' && /\b(pytest|jest|vitest|mocha|rspec|phpunit|tox|unittest|(npm|pnpm|yarn|bun|go|cargo|make|mvn|gradle|dotnet|mix|swift|deno) (run )?test)\b/.test(i.command || '')) S.tested = Date.now(); // that they ran, not that they passed
    if (!any) S.verb = t === 'Bash' ? 'running a command' : 'searching';
    say.push(...notes(mine)); keep(); return tell(say);
  }

  if (E === 'Stop') {
    if (ev.last_assistant_message) S.last = String(ev.last_assistant_message).slice(0, 8000);
    const say = M.errors.length ? [] : notes(mine), owned = f => parts.some(n => n.code.some(r => covers(r.split('#')[0], f)));
    if (!M.errors.length) S.loose = S.loose.filter(f => !owned(f));
    if (!ev.stop_hook_active) { // asked once per turn
      if (M.errors.length) say.push(`The map has mistakes. Run ${cli} check and fix them.`);
      const there = r => { const [p, q] = r.split('#'), f = path.join(S.top, p); if (!fs.existsSync(f)) return false; return !q || fs.statSync(f).isDirectory() || symbols(fs.readFileSync(f, 'utf8'), f).some(s => covers(r, p, [s.name])); };
      if (S.top) for (const n of parts) for (const r of n.code) if (S.edited.includes(r.split('#')[0]) && !there(r)) say.push(`The map says ${n.name} lives at ${r}, but that is gone. Update its "code" in ${path.join(P.D, n.file)}.`);
      const fresh = S.fresh.filter(f => !owned(f)); S.fresh = [];
      if (fresh.length) say.push(`New code is not on the map: ${fresh.join(', ')}. If it belongs to a part, add the path to that part's "code" in ${path.join(P.D, 'areas')}. If it is a new part, add it with "does", "code" and "sends", and "draft: true". If it is only a small helper, leave the map alone and say so.`);
    }
    tally(); const owe = (S.owe || []).filter(x => M.nodes[x]).slice(0, 6); if (!ev.stop_hook_active && owe.length) { say.push(`Someone will review this on the map. For each part you changed, run: ${process.env.DIORAMA_DIR ? `DIORAMA_DIR="${P.D}" ` : ''}${cli} did <part> "<one plain sentence: what is different now for the people who use it>" --in ${id}. Parts: ${owe.join(', ')}. Do not change any code for this, and then end with the same summary you would have given.`); S.owe = []; }
    S.state = say.length ? 'working' : 'idle'; if (say.length) S.verb = say.some(x => /user left/.test(x)) ? 'reading your note' : 'writing up the change'; keep();
    if (say.length) { console.log(JSON.stringify({ decision: 'block', reason: say.join('\n') })); record('hook', 'claude', 'upkeep', { text: say.join(' ') }); }
  }
}
module.exports = { run };
