// What an agent is doing, step by step: planning, building, testing or reviewing. It is read from what the agent does, not asked for.
// Shared by the command line, the hooks and the page. It knows nothing about any one agent.
(function (root) {
  const STAGES = [['todo', 'To do', 'Not started'], ['plan', 'Planning', 'Reading and working out what to do'], ['build', 'Building', 'Changing files'], ['test', 'Testing', 'Running tests, or writing them'], ['review', 'Reviewing', 'Going back over its own changes'], ['done', 'Finished', 'The agent finished this step']].map(([id, name, means]) => ({ id, name, means }));
  const PHASES = ['plan', 'build', 'test', 'review'], REST = 3e5; // a gap longer than five minutes was a rest, not work
  const STATES = ['todo', 'doing', 'done', 'blocked'], TEST_FILE = /(^|\/)(tests?|__tests__|e2e)\/|\.(test|spec)\.|(^|\/)(test_|conftest)/, CODE = /\.(py|tsx?|jsx?|cjs|mjs|go|rs|java|kt|rb|cs|php|swift|c|cpp|h|sql|css|html|vue|svelte)$/;
  const code = f => CODE.test(f) && !TEST_FILE.test(f);

  // where a step is, and what backs it up. "Finished" is the agent's word, so what the tests said is always beside it
  function look(t, S) {
    const T = S.tests || {}, files = t.files || [], wrote = t.wrote || 0, log = t.log || [], last = log[log.length - 1], done = t.state === 'done', needs = files.some(code) && !!wrote, ran = Math.max(T.ran || 0, T.passed || 0, T.failed || 0), good = (T.passed || 0) >= wrote && (T.passed || 0) >= (T.failed || 0), bad = (T.failed || 0) >= wrote && (T.failed || 0) > (T.passed || 0);
    const proof = !needs ? '' : bad ? 'failed' : good ? 'passed' : ran >= wrote ? 'unknown' : 'none', did = PHASES.filter(p => log.some(e => e.do === p) || (p === 'build' && wrote) || (p === 'test' && needs && ran >= wrote));
    const stage = done ? 'done' : t.state === 'todo' || !t.state ? 'todo' : last ? last.do : wrote ? 'build' : 'plan', said = { passed: 'Tests passed after its last edit', failed: 'The last test run failed', unknown: 'Tests ran, but the result is not known', none: 'Not tested since its last edit' }[proof];
    return { ...t, on: t.on || {}, after: t.after || [], files, wrote, log, stage, did, proof, failing: proof === 'failed', say: done ? said || (wrote ? 'No code changed' : 'No file changes were seen') : stage === 'todo' ? '' : said && proof !== 'none' ? said : '' };
  }
  function workOf(S) {
    const other = S.other || (S.wrote ? { on: S.parts || {}, files: (S.edited || []).filter(f => !(S.tasks || []).some(t => (t.files || []).includes(f))), wrote: S.wrote } : { on: S.parts || {}, files: [] }), own = S.tasks || [], resting = /idle|done/.test(S.state), L = own.map(t => ({ ...t }));
    // no list of steps: what was asked is the one step. With a list, edits that belong to no step still get one
    if (!own.length) { if (S.title || other.files.length) L.push({ id: 'all', name: S.title || S.name || 'Work', state: resting ? 'done' : 'doing', whole: true, ...other }); }
    else if (other.files.length) L.push({ id: 'other', name: 'Changes outside the steps', state: resting ? 'done' : 'doing', whole: true, ...other });
    return sum(L.map(t => look(t, S)), S);
  }
  // a plan written on the map
  function planOf(plan, find) {
    return sum(plan.mine.map(id => { const log = plan.log.filter(e => { const n = find(e.on); return n && n.id === id; }), z = log[log.length - 1], n = find(id); return { id, name: n.name, on: { [id]: { did: 'planned' } }, after: [], files: [], log: [], did: z ? ['build'] : [], stage: !z ? 'todo' : z.do === 'done' ? 'done' : 'build', proof: '', failing: false, by: z && z.who, say: z && z.do === 'done' ? 'Said to be finished. Nothing has confirmed it' : (z && z.say) || '', state: !z ? 'todo' : z.do === 'done' ? 'done' : 'doing', planned: true }; }), {});
  }
  function sum(tasks, S) {
    const n = tasks.length, done = L => L.filter(t => t.stage === 'done').length, logs = [...tasks.flatMap(t => t.log), ...(tasks.some(t => t.whole) ? [] : (S.other || {}).log || [])], groups = [...new Set(tasks.map(t => t.under).filter(Boolean))].map(name => { const L = tasks.filter(t => t.under === name); return { name, n: L.length, done: done(L) }; });
    const phases = PHASES.map(id => ({ id, n: tasks.filter(t => t.did.includes(id)).length, ms: logs.filter(e => e.do === id).reduce((s, e) => s + e.to - e.at, 0) }));
    return { tasks, n, done: done(tasks), pct: n ? Math.round(done(tasks) / n * 100) : 0, phase: S.state === 'working' || S.state === 'waiting' ? S.phase || null : null, phases, groups, needs: needsOf(S, tasks) };
  }
  function needsOf(S, tasks = S.tasks || []) { return [...(S.state === 'waiting' ? [{ kind: (S.need || {}).kind || 'ok', say: (S.need || {}).say || 'It needs your OK to go on' }] : []), ...tasks.filter(t => t.state === 'blocked').map(t => ({ kind: 'blocked', task: t.id, say: `${t.name}${t.note ? ': ' + t.note : ' is blocked'}` }))]; }

  // ---- keeping the list, from whatever an agent says about its own steps
  const slug = s => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60) || 'step', cut = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 160), KNOWN = { pending: 'todo', in_progress: 'doing', completed: 'done', todo: 'todo', doing: 'doing', done: 'done', blocked: 'blocked' };
  function put(S, t) { const L = S.tasks = S.tasks || [], old = L.find(x => x.id === t.id), clean = Object.fromEntries(Object.entries(t).filter(([, v]) => v !== undefined && v !== '')); if (old) Object.assign(old, clean); else if (L.length < 200) L.push({ state: 'todo', on: {}, files: [], ...clean }); }
  const drop = (S, id) => { S.tasks = (S.tasks || []).filter(x => x.id !== id); };
  // the lists built into agents: Claude's tasks, its older to-do list, and Codex's plan. True when it was one of them
  function heard(S, tool, input, out) {
    const i = input || {};
    if (tool === 'TaskCreate') { const t = (out || {}).task; if (t && t.id) put(S, { id: 't' + t.id, name: cut(t.subject || i.subject), from: 'list' }); return true; }
    if (tool === 'TaskUpdate') { if (!i.taskId) return true; const id = 't' + i.taskId; if (i.status === 'deleted') drop(S, id); else if ((S.tasks || []).some(x => x.id === id) || i.subject) put(S, { id, name: i.subject && cut(i.subject), state: KNOWN[i.status], from: 'list' }); const mine = (S.tasks || []).find(x => x.id === id), wait = (x, on) => { x.after = [...new Set([...(x.after || []), on])]; }; if (mine) for (const b of i.addBlockedBy || []) wait(mine, 't' + b); for (const b of i.addBlocks || []) { const x = (S.tasks || []).find(x => x.id === 't' + b); if (x) wait(x, id); } return true; }
    const L = tool === 'TodoWrite' ? i.todos : tool === 'update_plan' ? i.plan : null; if (!L) return /^(TodoWrite|update_plan|TaskList|TaskGet)$/.test(tool || ''); if (!Array.isArray(L)) return true;
    const ids = L.map(x => 'l-' + slug(x.content || x.step)); S.tasks = (S.tasks || []).filter(x => !x.id.startsWith('l-') || ids.includes(x.id) || x.wrote); L.forEach((x, k) => put(S, { id: ids[k], name: cut(x.content || x.step), state: KNOWN[x.status], from: 'list' })); return true;
  }
  // an edit belongs to a step only when it is clear which one: exactly one is under way
  const under = S => { const now = (S.tasks || []).filter(t => t.state === 'doing'); return now.length === 1 ? now[0] : S.other = S.other || { on: {}, files: [] }; };
  // one more moment of planning, building, testing or reviewing. Without a phase it is more of the same
  function pass(S, phase, at) { const t = under(S), L = t.log = t.log || [], z = L[L.length - 1], p = phase || (z ? z.do : 'plan'), from = S.beat && at - S.beat < REST ? S.beat : at; if (z && z.do === p && from <= z.to + REST) { z.to = at; z.n++; } else L.push({ do: p, at: from, to: at, n: 1 }); if (L.length > 80) L.splice(0, L.length - 80); S.beat = at; S.phase = p; }
  // whose work was under way at that moment
  const during = (S, at) => (S.tasks || []).find(t => (t.log || []).some(e => at >= e.at - 1500 && at <= e.to + 1500));
  function touch(S, on, did, file, at) { const t = under(S); if (on) t.on = { ...t.on, [on]: { did: did === 'edited' || (t.on[on] || {}).did === 'edited' ? 'edited' : 'read', at } }; if (did === 'edited') { t.wrote = at; if (file && !t.files.includes(file)) t.files = [...t.files, file].slice(-60); } }

  // ---- did the tests pass? Only believed when the command's own ending is the tests' ending: a pipe or a second command hides it
  const TEST = /^(?:\w+=\S*\s+)*(?:(?:npx|bunx|uv run|poetry run|pipenv run|bundle exec|pnpm exec|yarn exec|python3? -m)\s+)?(?:pytest|jest|vitest|mocha|rspec|phpunit|tox|unittest|node --test|playwright test|(?:npm|pnpm|yarn|bun|go|cargo|make|mvn|gradle|\.\/gradlew|dotnet|mix|swift|deno) (?:run )?test\S*)(?=\s|$)/;
  // what a test run printed about itself. Agents pipe tests through grep or tail, which hides the exit code, so a pass needs a count of no failures, or a whole summary line
  function told(command, text) {
    const T = String(text || '').replace(/\x1b\[[\d;]*m/g, ''), bad = [...T.matchAll(/\b(\d+) (?:tests? )?(?:failed|failing|failures?|errors?)\b/gi), ...T.matchAll(/\b(?:fail|failed|failures|errors)[ :=]+(\d+)\b/gi)].map(m => +m[1]), good = [...T.matchAll(/\b(\d+) (?:tests? )?(?:passed|passing)\b/gi), ...T.matchAll(/\b(?:pass|passed)[ :=]+(\d+)\b/gi)].some(m => +m[1]);
    return bad.some(Boolean) ? false : good && (bad.length || !/\|\s*(?!tail\b)\w/.test(command)) ? true : null;
  }
  function tests(command, failed, background, text) {
    const parts = String(command || '').trim().split(/&&|\|\||;|\n/).map(s => s.trim()).filter(Boolean), isTest = s => TEST.test(s), first = parts.findIndex(isTest); if (first < 0) return null;
    const quiet = parts[first].replace(/\d?>&\d/g, '').replace(/"[^"]*"|'[^']*'/g, ''), hidden = /[|&]/.test(quiet) || /;|\|\||\n/.test(String(command).trim().replace(/;\s*$/, '')); if (background) return { ok: null }; if (hidden || failed == null) return { ok: told(command, text) };
    return failed && parts.some((s, i) => i !== first && !/^cd\s/.test(s)) ? { ok: null } : { ok: !failed };
  }
  const W = { STAGES, PHASES, STATES, pass, during, isTest: f => TEST_FILE.test(f), workOf, planOf, needsOf, heard, put, drop, touch, tests, slug, cut, code }; root.WORK = W; if (typeof module !== 'undefined') module.exports = W;
})(typeof window === 'undefined' ? globalThis : window);
