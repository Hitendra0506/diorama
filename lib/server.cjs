// The canvas: one page, served to this machine only, or written out as a single file.
const fs = require('fs'), path = require('path'), http = require('http'), { ROOT } = require('./io.cjs'), { code } = require('./code.cjs'), { fresh } = require('./fresh.cjs'), { ask } = require('./ask.cjs'), { review, ofSession } = require('./review.cjs');
const CORE = ['lib/ontology.js', 'lib/model.js', 'lib/work.js']; // the same files Node runs, in this order
const ui = f => fs.readFileSync(path.join(ROOT, 'lib/ui', f), 'utf8');
const recorded = P => { const d = path.join(P.D, 'recordings'); if (!fs.existsSync(d)) return []; return fs.readdirSync(d).filter(f => f.endsWith('.session.json')).map(f => ({ ...JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')), state: 'idle', sample: true })); };
function facts(P) { const M = P.map(); if (M.errors.length) return {}; const C = code(P.repo), F = C.facts(M, P.conf); const r = C.compare(M, F), proof = {}; for (const t of Object.values(M.nodes)) if (t.states) proof[t.id] = t.states.moves.map(m => m.seen || {}); const N = fresh(P, M); return { ...F, ...r, proof, fresh: N.all(), lost: N.lost() }; }

const slim = L => L.map(({ review, had, base, top, ...x }) => x);
// the code behind a change: a pull request by its id, an agent's work by @ and its id
function reviewOf(P, id, L) { const M = P.map(); if (M.errors.length) return null; if (id[0] !== '@') { const c = M.changes[id]; return c && c.base ? review(P, M, c) : null; } const s = L.find(x => '@' + x.id === id); return !s ? null : s.review || ofSession(P, M, s, L.some(x => x !== s && !x.sample && x.state !== 'done' && x.top === s.top)); }
function page(P, live, F) {
  const files = P.read(), scripts = ['engine.js', 'layout.js', 'space.js', 'chat.js', 'board.js', 'diagrams.js', 'app.js'].map(ui), want = new Set, core = CORE.map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  for (const s of [...scripts, ui('index.html'), core]) for (const m of s.match(/['"`][a-z0-9-]+['"`]/g) || []) want.add(m.slice(1, -1));
  for (const m of Object.values(files).join('\n').match(/icon: [a-z0-9-]+/g) || []) want.add(m.slice(6));
  const icons = {}; for (const n of want) { const p = path.join(ROOT, 'icons', n + '.svg'); if (fs.existsSync(p)) icons[n] = fs.readFileSync(p, 'utf8').replace(/<!--.*?-->/s, '').replace(/^[\s\S]*?<svg[\s\S]*?>/, '').replace('</svg>', '').trim().replace(/\s+/g, ' '); }
  const js = x => JSON.stringify(x).replace(/</g, '\\u003c'), tag = s => s.replace(/<\/script/g, '<\\/script');
  const boot = `const BOOT={v:${js(live ? version() : '')},files:${js(files)},icons:${js(icons)},facts:${js(F)},live:${live},sessions:${js(slim(recorded(P)))},reviews:${js(live ? {} : Object.fromEntries([...Object.keys(P.map().changes), ...recorded(P).map(x => '@' + x.id)].map(k => [k, reviewOf(P, k, recorded(P))]).filter(x => x[1])))},repo:${js(path.basename(P.repo))}};`;
  const put = { STYLE: ui('style.css').replace('FONT_DATA', fs.readFileSync(path.join(ROOT, 'assets/instrument-sans.woff2')).toString('base64')), LIBS: tag(fs.readFileSync(path.join(ROOT, 'lib/js-yaml.umd.min.js'), 'utf8').replace(/\/\/# source.*/, '')) + '\n' + tag(core), BOOT: boot, APP: scripts.map(tag).join('\n') };
  const h = ui('index.html').replace(/\/\*(STYLE|LIBS|BOOT|APP)\*\//g, (_, k) => put[k]); return live ? h : h.replace('</body>', () => `<script type="text/plain" id="three">${tag(fs.readFileSync(path.join(ROOT, 'lib/three.min.js'), 'utf8'))}</script></body>`);
}

const version = () => [...CORE, ...fs.readdirSync(path.join(ROOT, 'lib/ui')).map(f => 'lib/ui/' + f)].map(f => Math.round(fs.statSync(path.join(ROOT, f)).mtimeMs)).join('').split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36);
function serve(P, port, show) {
  let F = facts(P), busy = false, asking = 0;
  const refresh = () => { if (busy || Date.now() - (F.when || 0) < 20000) return; busy = true; setImmediate(() => { try { F = facts(P); } catch (e) { F.when = Date.now(); } busy = false; }); };
  const live = () => { const d = path.join(P.D, 'live'); if (!fs.existsSync(d)) return []; return fs.readdirSync(d).filter(f => f.endsWith('.json')).map(f => { try { return JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')); } catch (e) { return null; } }).filter(x => x && (x.state === 'done' || Date.now() - x.at < 36e5)).map(x => ({ ...x, state: x.state === 'working' && Date.now() - x.at > 6e5 ? 'idle' : x.state })).sort((a, b) => b.at - a.at); };
  const str = x => typeof x === 'string' && x.length && x.length < 4000;
  const server = http.createServer((q, r) => { try { answer(q, r); } catch (e) { console.error(e.message); if (!r.headersSent) r.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' }); r.end(e.message); } });
  function answer(q, r) {
    const end = (c, b = '', t = 'text/plain') => { r.writeHead(c, { 'content-type': t + '; charset=utf-8', 'cache-control': 'no-store' }); r.end(b); };
    const body = f => { let b = ''; q.on('data', d => { b += d; if (b.length > 1e6) q.destroy(); }); q.on('end', () => { try { f(JSON.parse(b)); } catch (e) { end(400, e.message); } }); };
    // only this machine, and only this page: other sites cannot send the custom header
    if (!/^(localhost|127\.0\.0\.1):\d+$/.test(q.headers.host || '')) return end(403);
    const url = q.url.split('?')[0];
    if (q.method === 'GET' && url === '/') { refresh(); return end(200, page(P, true, F), 'text/html'); }
    if (q.method === 'GET' && url === '/three.js') return end(200, fs.readFileSync(path.join(ROOT, 'lib/three.min.js')), 'text/javascript');
    if (q.headers['x-diorama'] !== '1') return end(403);
    if (q.method === 'GET' && url === '/state') { refresh(); return end(200, JSON.stringify({ v: version(), files: P.read(), live: slim([...live(), ...recorded(P)]), when: F.when }), 'application/json'); }
    if (q.method === 'GET' && url === '/facts') return end(200, JSON.stringify(F), 'application/json');
    if (q.method === 'GET' && url === '/review') { const r = reviewOf(P, new URL(q.url, 'http://x').searchParams.get('id') || '', [...live(), ...recorded(P)]); return r ? end(200, JSON.stringify(r), 'application/json') : end(200, 'null', 'application/json'); }
    if (q.method === 'PUT' && url === '/file') return body(({ name, text }) => { if (!/^((areas|stories|plans)\/)?[\w-]+\.yaml$/.test(name) || typeof text !== 'string') return end(400); P.Y.load(text); P.save(name, text); end(204); });
    if (q.method === 'POST' && url === '/note') return body(({ on, text }) => { if (!str(on) || !str(text)) return end(400); P.save('talk/notes.yaml', P.Y.dump([...P.list('talk/notes.yaml'), { on, text }])); end(204); });
    if (q.method === 'POST' && url === '/answer') return body(({ on, q: t, a }) => { const L = P.list('talk/questions.yaml'), x = L.find(x => x.on === on && x.q === t && !x.a); if (!x || !str(a)) return end(400); x.a = a; P.save('talk/questions.yaml', P.Y.dump(L)); end(204); });
    if (q.method === 'POST' && url === '/ask') return body(x => { if (!str(x.text) || x.about && (typeof x.about !== 'string' || x.about.length > 20000) || !Array.isArray(x.on || [])) return end(400, 'That question could not be read'); if (asking >= 2) return end(429, 'Two questions are already running'); asking++; r.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' }); let open = true; const stop = ask(P, x, m => { if (!open) return; if (m === null) { open = false; asking--; return r.end(); } r.write(JSON.stringify(m) + '\n'); }, show); r.on('close', () => { if (open) { open = false; asking--; stop(); } }); });
    end(404);
  }
  server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is in use. Try: diorama serve ${port + 1}` : e.message); process.exit(1); });
  server.listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
}
module.exports = { serve, page, facts };
