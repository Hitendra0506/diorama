#!/usr/bin/env node
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { open, lock, ROOT, Y } = require('../lib/io.cjs'), { git } = require('../lib/git.cjs'), { code, symbols, covers } = require('../lib/code.cjs'), { fresh, signer } = require('../lib/fresh.cjs'), W = require('../lib/work.js');
const HELP = `Look
  serve [port]               open the map (default 4747)
  build                      write it as one file, dist/index.html
Ask (short answers, made for agents)
  show <name>                one thing, part, message, rule, place or story
  find <word>                search names, meanings and the other words people use
  impact <name>              what is touched if this stops or changes
  gaps                       what the map does not know yet
Keep
  check                      is the map right? exits 1 when it is not
  learn <file> --as <story>  turn a recording into a story
  change <id> <base> <head>  what a set of commits changed, part by part
  stale [area]               claims whose code changed since they were written or checked
  checked <name>             you read the code, and this one claim is right
  did <part> "..." --in <id>  say what is different now, for the person who reviews it
  task "<step>" todo|planning|building|testing|reviewing|done|blocked --in <id> [--after "<step>|<step>"] [--on <part,part>] [--under <milestone>] [--job "<feature>"] [--note "..."]
                             one step of the work, for the board. Any agent may use it
  coverage [word]            which endpoints, jobs and pages no part answers for
  start [folder]             begin a map in a project
  format                     how to write a map
Talk
  ask <name> "question" --options "a|b"    ask the person at the map, and wait
  say <plan> <part> start|step|done [text] report progress on a plan
  inbox                      notes people left
  hooks print|install <folder>|remove <folder> [--for codex]   put Claude or Codex on the map as it works`;

const [cmd, ...raw] = process.argv.slice(2), opt = {}, a = [];
for (let i = 0; i < raw.length; i++) raw[i].startsWith('--') ? opt[raw[i].slice(2)] = raw[++i] : a.push(raw[i]);
const stop = m => { console.error(m); process.exit(1); };
if (!cmd || cmd === 'help') { console.log(HELP); process.exit(); }
if (cmd === 'format') { console.log(fs.readFileSync(path.join(ROOT, 'docs/standard.md'), 'utf8')); process.exit(); }
if (cmd === 'start') { start(path.resolve(a[0] || '.')); process.exit(); }
const P = open(); if (!P) { if (cmd === 'hook') process.exit(0); stop('No map here. "diorama start" begins one, or set DIORAMA_DIR.'); }
if (cmd === 'hook') { require('../lib/hook.cjs').run(P); return; }
const C = code(P.repo), M = P.map(), short = id => id.replace(/^place\//, '').split('/').pop(), list = x => x == null ? [] : [].concat(x);
const errors = m => m.errors.map(e => `${e.file}${e.line ? ':' + e.line : ''}  ${e.msg}`);
if (M.errors.length && cmd !== 'check' && cmd !== 'serve') stop(errors(M).join('\n'));

// F knows which claims are older than the code. A problem found before the code changed is not called broken
function show(M, n, F) {
  const id = n.type === 'story' ? 'story/' + n.id : n.id, s = F && n.type !== 'area' ? F.state(id) : {}, old = s.state === 'recheck' || s.state === 'missing' ? `\n  RECHECK ${s.why}${s.state === 'recheck' ? ' since this was written' : ''}${s.changed ? ': ' + s.changed.join(' ') : ''}` : ''; return tell(M, n, b => F && F.stale(b) ? 'MAY BE FIXED' : 'BROKEN') + old;
}
function tell(M, n, mark) {
  const N = id => short(id), wires = id => [M.wires.filter(w => w.to === id), M.wires.filter(w => w.from === id)], rule = r => `RULE ${M.rules[r].must}`;
  const notes = M.notes.filter(c => c.on === n.id && !c.read).map(c => `  NOTE ${c.text}`);
  if (n.type === 'part') { const [i, o] = wires(n.id), B = M.broken.filter(b => M.within(b.by, n.id)); return [`${n.id}: ${n.does}${n.runs.length ? ` [runs on ${n.runs.map(N).join(', ')}]` : ''}${n.planned ? ' [planned]' : ''}`, ...(n.why ? ['  why ' + n.why] : []), ...(n.seam ? ['  seam ' + n.seam] : []), ...(n.code.length ? ['  code ' + n.code.join(' ')] : []), ...(n.kids.length ? ['  parts ' + n.kids.map(N).join(', ')] : []), ...i.map(w => `  in  ${N(w.message)} < ${N(w.from)}`), ...o.map(w => `  out ${N(w.message)} > ${N(w.to)}${M.messages[w.message].rules.map(r => '  ' + rule(r)).join('')}`), ...Object.values(M.nodes).filter(t => t.states).flatMap(t => t.states.moves.filter(m => m.by.includes(n.id)).map(m => `  moves ${N(t.id)} ${m.from.join('|') || 'new'} > ${m.to}${m.when ? ` (${m.when})` : ''}`)), ...B.map(b => `  ${mark(b)} ${b.say}${b.story ? ` (story ${b.story})` : ''}`), ...notes].join('\n'); }
  if (n.type === 'thing') return [`${n.id}: ${n.means}${n.aka.length ? ` Also called ${n.aka.join(', ')}.` : ''}`, ...(n.up !== n.area ? ['  part of ' + N(n.up)] : []), ...(n.kids.length ? ['  made of ' + n.kids.map(N).join(', ')] : []), ...(n.shape ? ['  shape ' + n.shape] : []), ...M.relations.filter(r => r.from === n.id).map(r => `  ${r.verb} ${N(r.to)} (${r.each || '?'})`), ...M.relations.filter(r => r.to === n.id && r.inverse).map(r => `  ${r.inverse} ${N(r.from)} (${r.inverseEach || '?'})`), ...(n.states ? [`  states ${n.states.all.join(' ')}`, ...n.states.moves.map(m => `  ${m.from.join('|') || 'new'} > ${m.to} by ${m.by.map(N).join(', ')}${m.when ? ` (${m.when})` : ''}`)] : []), ...Object.values(M.rules).filter(r => r.about === n.id).map(r => '  ' + rule(r.id)), `  carried by ${Object.values(M.messages).filter(m => m.about === n.id).map(m => N(m.id)).join(', ') || 'nothing'}`, ...notes].join('\n');
  if (n.type === 'message') return [`${n.id}: ${n.kind} about ${N(n.about)}${n.shape ? ' ' + n.shape : ''}`, ...M.wires.filter(w => w.message === n.id).map(w => `  ${N(w.from)} > ${N(w.to)}`), ...n.rules.map(r => '  ' + rule(r))].join('\n');
  if (n.type === 'area') { const E = M.edge(n.id), L = (t, x, k) => x.map(e => `  ${t} ${N(e.message)} ${k === 'from' ? '<' : '>'} ${[...new Set(e[k])].map(N).join(', ')}`); return [`${n.id}: ${n.means}`, `  things ${n.things.map(N).join(', ') || 'none'}`, `  parts ${n.parts.map(N).join(', ') || 'none'}`, ...L('takes', E.takes, 'from'), ...L('gives', E.gives, 'to')].join('\n'); }
  if (n.type === 'rule') return `${n.id}: ${n.must}${n.why ? `\n  why ${n.why}` : ''}\n  about ${N(n.about)}\n  ${n.check || n.test.length ? 'checked' : 'stated, not checked'}${M.broken.filter(b => b.rule === n.id).map(b => `\n  ${mark(b)} ${b.say} ${b.story ? `(story ${b.story})` : `(${b.by})`}`).join('')}`;
  if (n.type === 'place') return [`${n.key}: ${n.does}`, ...(n.watch ? ['  WATCH ' + n.watch] : []), `  runs ${Object.values(M.nodes).filter(x => x.type === 'part' && x.runs.includes(n.id)).map(x => N(x.id)).join(', ') || 'nothing directly'}`].join('\n');
  return [`${n.id}: ${n.name}`, ...n.steps.map(s => `  ${s.n} ${N(s.from)} > ${N(s.to)}  ${N(s.message)}  ${s.say}`), `  ends ${n.ends.say}`].join('\n');
}
const get = (x, m = M) => { if (!x) stop('Which one? Give a name.'); const n = m.find(x) || m.stories[x]; if (n) return n; for (const p of Object.keys(M.plans)) { const n = P.map(p).find(x); if (n) return n; } const all = [...Object.keys(m.nodes), ...Object.keys(m.messages), ...Object.keys(m.rules)].filter(k => short(k) === x); stop(all.length > 1 ? `"${x}" could be ${all.join(' or ')}` : `Nothing is called "${x}". Try: diorama find ${x}`); };
const lost = F => `as_of is ${F.asOf}, which is not a commit here, so changes since the map was written cannot be seen`;
const COMMANDS = {
  serve() { require('../lib/server.cjs').serve(P, +a[0] || 4747, show); },
  build() { const S = require('../lib/server.cjs'); P.save('dist/index.html', S.page(P, false, S.facts(P))); console.log('built ' + path.join(P.D, 'dist/index.html')); },
  check() {
    const bad = errors(M); let warn = [];
    if (!bad.length) { const r = C.compare(M, C.facts(M, P.conf)); bad.push(...r.wrong.map(x => `${x.file}  ${x.say}`)); warn = r.unknown; }
    for (const p of Object.keys(M.plans || {})) errors(P.map(p)).forEach(e => bad.includes(e) || bad.push(`plan ${p}: ${e}`));
    if (bad.length) { console.log(bad.join('\n')); process.exitCode = 1; return; }
    const n = t => Object.values(M.nodes).filter(x => x.type === t).length, mv = Object.values(M.nodes).flatMap(t => t.states ? t.states.moves : []).flatMap(m => Object.entries(m.seen || {}).map(([b, s]) => s ? 2 : (m.near || {})[b] ? 1 : 0));
    console.log(`ok: ${n('thing')} things, ${n('part')} parts, ${Object.keys(M.messages).length} messages, ${Object.keys(M.stories).length} stories. Every code link opens.`);
    if (mv.some(Boolean)) console.log(`${mv.filter(x => x === 2).length} of ${mv.length} state changes were found in the code. ${mv.filter(x => x === 1).length} more are named in that part's code, ${mv.filter(x => !x).length} were not found.`);
    const F = fresh(P, M), old = Object.values(F.all()).filter(s => s.state === 'recheck' || s.state === 'missing').length; if (F.lost()) console.log(lost(F)); if (old) console.log(`${old} claims need rechecking: diorama stale`);
    M.broken.forEach(b => console.log(`${F.stale(b) ? 'may be fixed, recheck' : 'rule broken'}: ${b.say} (${b.by}${b.story ? `, story ${b.story}` : ''})`));
    const g = M.gaps().length + warn.length; if (g) console.log(`${g} questions for a person: diorama gaps`);
  },
  gaps() { const r = C.compare(M, C.facts(M, P.conf)); for (const t of Object.values(M.nodes)) if (t.states) for (const m of t.states.moves) for (const [b, s] of Object.entries(m.seen || {})) if (!s && !(m.near || {})[b]) console.log(`${t.id}: ${short(b)} moving it to ${m.to} was not found in the code`); console.log([...M.gaps(), ...r.unknown].map(g => `${g.on}: ${g.say}`).join('\n')); },
  coverage() { const R = C.coverage(M, P.conf); if (!R) stop('Say what counts as a way in: add "entries" under "read" in diorama.yaml. See: diorama format'); const word = a[0], kinds = [...new Set(R.map(r => r.kind))]; for (const k of kinds) { const L = R.filter(r => r.kind === k), n = L.filter(r => r.by.length).length; console.log(`${k}: ${n} of ${L.length} on the map`); } const miss = R.filter(r => !r.by.length && (!word || r.file.includes(word))); for (const f of [...new Set(miss.map(r => r.file))]) { const L = miss.filter(r => r.file === f); console.log(L[0].name ? `${f}: ${L.map(r => r.name).join(' ')}` : f); } },
  show() { console.log(show(M, get(a[0]), fresh(P, M))); },
  stale() { const F = fresh(P, M), all = Object.entries(F.all()).filter(([id]) => !a[0] || id.startsWith(a[0] + '/')), old = all.filter(([, s]) => s.state === 'recheck' || s.state === 'missing'), n = k => all.filter(([, s]) => s.state === k).length; old.sort(([x], [y]) => x < y ? -1 : 1).forEach(([id, s]) => console.log(`${id}: ${s.why}${s.changed ? ` (${s.changed.join(' ')})` : ''}`)); console.log(`${old.length} to recheck, ${n('current')} checked and current, ${n('never')} never checked, ${n('stated')} with no code behind them`); if (F.lost()) console.log(lost(F)); },
  checked() { if (a.length !== 1) stop(a.length ? 'One at a time: read the code behind each claim before you say it is right' : 'checked <name>'); const n = get(a[0]); if (n.type === 'area') stop('Check its parts, things and rules one at a time'); try { fresh(P, M).check(n.type === 'story' ? 'story/' + n.id : n.id, opt.by || signer(P.repo)); } catch (e) { stop(e.message); } console.log(`checked: ${n.name || n.must}`); },
  find() { const q = a.join(' ').toLowerCase(); if (!q) stop('Find what?'); const hit = n => [short(n.id), n.name, n.does, n.means, n.must, ...(n.aka || []), ...(n.also || [])].some(x => x && x.toLowerCase().includes(q)); const L = [M.areas, M.nodes, M.messages, M.rules, M.stories].flatMap(Object.values).filter(hit); console.log(L.map(n => `${n.type} ${n.key || n.id}: ${n.means || n.does || n.must || n.name}`).join('\n') || 'Nothing matches.'); },
  impact() { const n = get(a[0]), L = M.affected(n.id); console.log(L.length ? L.map(x => `${x}: ${M.nodes[x].does}`).join('\n') : 'Nothing else on the map.'); },
  learn() {
    const [file] = a, id = opt.as; if (!file || !id || !/^[\w-]+$/.test(id)) stop('learn <file.jsonl> --as <story-name>');
    const ev = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l, i) => { try { return JSON.parse(l); } catch (e) { stop(`${file}:${i + 1} is not JSON`); } }), odd = [], steps = [];
    ev.forEach((e, i) => { const f = M.find(e.who || ''), t = M.find(e.to || ''), m = Object.values(M.messages).find(x => x.id === e.what || short(x.id) === e.what); if (!f || f.type !== 'part' || !t || t.type !== 'part' || !m) return odd.push(`line ${i + 1}: the map has no ${!f ? `part "${e.who}"` : !t ? `part "${e.to}"` : `message "${e.what}"`}`); if (!M.wires.some(w => w.message === m.id && M.within(f.id, w.from) && M.within(t.id, w.to))) return odd.push(`line ${i + 1}: the map does not say that ${short(f.id)} sends ${short(m.id)} to ${short(t.id)}`); steps.push({ say: e.say || `${f.name} sends ${m.name.toLowerCase()}`, from: short(f.id), to: short(t.id), send: short(m.id), data: e.data || {}, ...(e.moves ? { moves: e.moves } : {}) }); });
    odd.forEach(o => console.log('not expected, ' + o)); if (!steps.length) stop('Nothing could be turned into a story.');
    P.save(`stories/${id}.yaml`, `# Recorded from a real run by: diorama learn\n` + Y.dump({ name: opt.name || id.replace(/-/g, ' ').replace(/^./, c => c.toUpperCase()), recorded: new Date().toISOString().slice(0, 10), steps, ends: { say: opt.ends || 'That is what really happened', good: true } }, { flowLevel: 3, lineWidth: 400 }));
    const seen = new Set(steps.map(s => s.from + s.send + s.to)); console.log(`wrote stories/${id}.yaml: ${steps.length} steps, ${seen.size} different messages${odd.length ? `, ${odd.length} the map did not expect` : ''}`); if (odd.length) process.exitCode = 1;
  },
  change() {
    const [id, base, head] = a, R = require('../lib/review.cjs'); if (!head) stop('change <id> <base> <head>'); const r = R.review(P, M, { base, head }); if (!r) stop('Those do not look like commits'); if (!r.files) stop('Nothing differs between those two');
    const old = P.list(`changes/${id}.yaml`), commits = R.commits(P.repo, base, head), bare = (o, keep) => Object.fromEntries(Object.entries(o).map(([k, { code: _, ...v }]) => [keep ? M.find(short(k)) ? short(k) : k : k, { ...(keep && old.parts && (old.parts[short(k)] || old.parts[k]) && (old.parts[short(k)] || old.parts[k]).now ? { now: (old.parts[short(k)] || old.parts[k]).now } : {}), ...v }])), parts = bare(r.parts, true);
    const out = `# Made by: diorama change ${id} ${base} ${head}\n# "say", "why" and each part's "now" are written by a person or an agent, and kept when this is made again.\n` + Y.dump({ name: opt.name || old.name || id.replace(/-/g, ' ').replace(/^pr/i, 'PR'), say: old.say || commits.map(c => c.say).join('. ').slice(0, 300), ...(old.why ? { why: old.why } : {}), base, head, files: r.files, add: r.add, del: r.del, tests: r.tests, commits, parts, messages: r.messages.map(short), unmapped: bare(r.loose), ...(old.before ? { before: old.before } : {}) }, { flowLevel: 3, lineWidth: 400 }); P.save(`changes/${id}.yaml`, out); console.log(out);
    const todo = Object.keys(parts).filter(k => !parts[k].now); if (todo.length) console.log(`# Say in plain words what is different now for: ${todo.join(', ')} (a list under "now")`);
  },
  // an agent says what is different now, for the person who reviews it
  did() {
    const [who, ...w] = a, f = opt.in && /^[\w-]+$/.test(opt.in) && path.join(P.D, 'live', opt.in + '.json'); if (!f || !fs.existsSync(f)) stop('did <part> "what is different now" --in <session>'); const n = get(who), t = w.join(' ').trim(); if (!t) stop('Say what is different now'); const free = lock(f), S = JSON.parse(fs.readFileSync(f, 'utf8'));
    S.did = { ...S.did, [n.id]: [t.slice(0, 300)] }; S.owe = (S.owe || []).filter(x => x !== n.id); P.save(`live/${opt.in}.json`, JSON.stringify(S)); free(); console.log(`noted for ${n.name}`);
  },
  // one step of the work. The session need not exist yet, so an agent without hooks can still be seen
  task() {
    const SAID = { planning: 'plan', building: 'build', testing: 'test', reviewing: 'review' }, [name, word = 'todo'] = a, state = SAID[word] ? 'doing' : word; if (!name || !W.STATES.includes(state) || !opt.in || !/^[\w-]+$/.test(opt.in)) stop('task "<step>" todo|planning|building|testing|reviewing|done|blocked --in <session>'); const on = list(opt.on && opt.on.split(',')).map(x => get(x.trim())), odd = on.find(n => n.type !== 'part'); if (odd) stop(`${odd.name || odd.must} is not a part. A step touches parts`);
    const f = path.join(P.D, 'live', opt.in + '.json'), free = lock(f); try { const S = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : { id: opt.in, name: opt.who || 'Agent', state: 'working', parts: {}, loose: [], told: [], fresh: [], edited: [], trail: [] }, id = ((S.tasks || []).find(t => t.name === W.cut(name)) || {}).id || 's-' + W.slug(name), was = (S.tasks || []).find(t => t.id === id); W.put(S, { id, name: W.cut(name), state, under: W.cut(opt.under), note: state === 'blocked' ? W.cut(opt.note) || undefined : undefined, on: { ...(was && was.on), ...Object.fromEntries(on.map(n => [n.id, (was && was.on[n.id]) || { did: 'planned' }])) } }); const me = S.tasks.find(t => t.id === id); if (opt.after) me.after = opt.after.split('|').map(x => (S.tasks.find(t => t.name === W.cut(x)) || {}).id).filter(x => x && x !== id); if (me.state === 'doing' && SAID[word]) W.pass(S, SAID[word], Date.now()); if (opt.job) S.title = W.cut(opt.job); S.at = Date.now(); if (S.state === 'done') S.state = 'working'; P.save(`live/${opt.in}.json`, JSON.stringify(S)); } finally { free(); } console.log('ok');
  },
  say() { const [plan, on, what, ...t] = a, W = M.plans[plan] && P.map(plan), n = W && W.find(on || ''); if (!n || n.type !== 'part' || !['start', 'step', 'guess', 'done'].includes(what)) stop('say <plan> <part> start|step|guess|done [text] [--pct 50] [--who Name]'); const f = `plans/${plan}.log.yaml`; P.save(f, Y.dump([...P.list(f), { who: opt.who || 'Agent', on: short(n.id), do: what, ...(opt.pct ? { pct: +opt.pct } : {}), ...(t.length ? { say: t.join(' ') } : {}) }])); console.log('ok'); },
  ask() {
    const n = get(a[0]), q = a.slice(1).join(' '); if (!q) stop('ask <name> "question" --options "a|b"'); const f = 'talk/questions.yaml'; P.save(f, Y.dump([...P.list(f), { on: n.id, q, options: (opt.options || 'OK').split('|'), who: opt.who || 'Claude' }])); const until = Date.now() + (+opt.wait || 540) * 1000;
    (function look() { const x = P.list(f).filter(x => x.on === n.id && x.q === q).pop(); if (x && x.a) return console.log(x.a); if (Date.now() > until) return console.log('No answer yet. Choose the safest option, say so, and carry on.'); setTimeout(look, 700); })();
  },
  inbox() { const L = P.list('talk/notes.yaml'), n = L.filter(x => !x.read); n.forEach(x => { console.log(`${x.on}: ${x.text}`); x.read = true; }); if (n.length) P.save('talk/notes.yaml', Y.dump(L)); },
  hooks() {
    const codex = opt.for === 'codex'; if (opt.for && !/^(codex|claude)$/.test(opt.for)) stop('--for codex, or leave it out for Claude'); const c = `node "${path.join(ROOT, 'bin/diorama.cjs')}" hook`, env = (codex ? 'DIORAMA_AGENT=Codex ' : '') + (path.basename(P.D) === '.diorama' && !process.env.DIORAMA_DIR ? '' : `DIORAMA_DIR="${P.D}" `), h = (m, t = 10) => [{ ...(m ? { matcher: m } : {}), hooks: [{ type: 'command', command: env + c, timeout: t }] }];
    const every = { SessionStart: h(), UserPromptSubmit: h(), PermissionRequest: h(), SubagentStart: h(), SubagentStop: h(), Stop: h(null, 20), SessionEnd: h() }, H = codex ? { ...every, PostToolUse: h('Bash|apply_patch|update_plan') } : { ...every, PreToolUse: h('AskUserQuestion|ExitPlanMode'), PostToolUse: h('mcp__.*([Pp]laywright|[Bb]rowser).*|Read|Edit|MultiEdit|Write|NotebookEdit|Bash|Grep|Glob|Agent|TaskCreate|TaskUpdate|TodoWrite|AskUserQuestion|ExitPlanMode'), PostToolUseFailure: h(), Notification: h() }, ours = x => (x.hooks || []).some(k => /diorama\.cjs" hook/.test(k.command || ''));
    if (a[0] === 'print') return console.log(JSON.stringify({ hooks: H }, null, 2));
    if (!['install', 'remove'].includes(a[0]) || !a[1] || !fs.existsSync(a[1])) stop('hooks print | hooks install <project folder> | hooks remove <project folder>   [--for codex]');
    const f = path.join(a[1], codex ? '.codex/hooks.json' : '.claude/settings.local.json'), S = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}; S.hooks = S.hooks || {}; for (const k of Object.keys(S.hooks)) { S.hooks[k] = S.hooks[k].filter(x => !ours(x)); if (!S.hooks[k].length) delete S.hooks[k]; }
    if (a[0] === 'install') for (const k in H) S.hooks[k] = [...(S.hooks[k] || []), ...H[k]]; if (!Object.keys(S.hooks).length) delete S.hooks; fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(S, null, 2) + '\n'); console.log((a[0] === 'install' ? 'added to ' : 'removed from ') + f); if (codex && a[0] === 'install') console.log('Now open Codex there and run /hooks to trust them. Until you do, Codex skips them.\nThe file names folders on this computer, so do not commit it.');
  },
  cost() { const n = get(a[0] || 'retry'), tok = s => Math.round(s.length / 4), near = [...new Set([n.id, ...M.wires.filter(w => w.from === n.id || w.to === n.id).flatMap(w => [w.from, w.to])])], refs = near.flatMap(i => M.nodes[i].code), t = r => tok((C.bodies(r) || []).join('\n')); console.log(`${n.id} and its ${near.length - 1} neighbours, in rough tokens (4 letters each)\n  diorama show         ${tok(show(M, n))}\n  the whole map        ${tok(Object.entries(P.read()).filter(([f]) => /^(areas|places)/.test(f)).map(x => x[1]).join(''))}\n  just the functions   ${refs.reduce((s, r) => s + t(r), 0)}\n  the whole files      ${[...new Set(refs.map(r => r.split('#')[0]))].reduce((s, r) => s + t(r), 0)}`); },
};
COMMANDS[cmd] ? COMMANDS[cmd]() : stop(`No command called "${cmd}".\n\n${HELP}`);

function start(dir) {
  const D = path.join(dir, '.diorama'); if (fs.existsSync(D)) stop(`${D} is already there.`); const put = (f, t) => { const p = path.join(D, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); };
  const at = git(dir, 'rev-parse', 'HEAD').trim().slice(0, 12); put('diorama.yaml', `name: ${JSON.stringify(path.basename(dir))}\nversion: 1\n${at ? `as_of: '${at}'   # the commit this map describes\n` : ''}lanes: [people, inputs, work, outputs]\n`); put('places.yaml', '# What runs where.\n{}\n'); put('talk/notes.yaml', '[]\n'); put('.gitignore', 'live/\ndist/\ntalk/\nrecordings/\n');
  put('areas/main.yaml', 'area: main\nname: Main\nmeans: "What this part of the system is for, in one sentence."\nlane: work\nthings: {}\nparts: {}\nmessages: {}\nrules: {}\n');
  console.log(`Began a map in ${D}\n\nNow ask your agent:\n  Run "node ${path.join(ROOT, 'bin/diorama.cjs')} format" and read it. Then map this project: areas, things, parts, messages and rules,\n  and the three stories that matter most. Link everything to code. Mark what you are unsure of with draft: true.\n  Run "diorama check" until it passes, then show me "diorama gaps".`);
}
