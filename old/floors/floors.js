// The floors view: the one place where depth means something. Work stands on top, the things it looks after are directly
// below it, and the machines are on the ground. Cards always stand upright and face you, so nothing has to be read at an angle.
const FL = { yaw: -.32, tilt: .5, k: 1, x: 0, y: 0, pos: {}, H: 290, W: 300, D: 230, moved: false };
const floorsEl = () => $('#floors');
function flProject(x, z, h) { const { w, h: H } = size(), c = Math.cos(FL.yaw), s = Math.sin(FL.yaw), X = x * c + z * s, Z = -x * s + z * c; return { x: w / 2 + FL.k * (X - FL.x), y: H / 2 + FL.k * (Z * Math.sin(FL.tilt) - h * Math.cos(FL.tilt) - FL.y), d: Z }; }

function floorsBuild() {
  const st = cur(), on = st ? cast() : null, keep = id => !on || on.has(id), order = id => { const l = V.laneOf[id]; return (l ?? 1) * 1000 + Object.keys(M.areas).indexOf(id); };
  const A = Object.values(M.areas).filter(a => !a.loose && keep(a.id)).sort((a, b) => order(a.id) - order(b.id)), rows = A.length > 5 ? 2 : 1, cols = Math.ceil(A.length / rows) || 1, w = FL.W, d = FL.D, g = 34, WW = cols * (w + g) - g, DD = rows * (d + g) - g, P = FL.pos = {}; FL.cards = []; FL.tiles = [];
  const card = (id, x, z, h, kind, extra = {}) => { P[id] = { x, z, h }; FL.cards.push({ id, kind, ...extra }); };
  const grid = (ids, cx, cz, h, kind, wide = 2) => ids.forEach((id, i) => { const r = Math.floor(i / wide), n = Math.min(wide, ids.length - r * wide), R = Math.ceil(ids.length / wide); card(id, cx + (i % wide - (n - 1) / 2) * (w / wide) * .96 + (r % 2 ? 10 : -10) * (ids.length > wide), cz + (r - (R - 1) / 2) * Math.min(96, (d - 24) / R), h, kind); });
  A.forEach((a, i) => {
    const c = Math.floor(i / rows), r = i % rows, x = c * (w + g) - WW / 2 + w / 2, z = r * (d + g) - DD / 2 + d / 2, parts = a.parts.filter(keep), things = thingsOf(a.id), full = st || S.sel === a.id || (S.sel && M.nodes[S.sel] && M.nodes[S.sel].area === a.id) || (S.change && chg() && chg().touched.some(x => M.nodes[x].area === a.id));
    FL.tiles.push({ x, z, w, d, h: FL.H * 2, hue: hueOf(a.id), id: a.id, name: full ? a.name : '' }); if (things.length) FL.tiles.push({ x, z, w, d, h: FL.H, hue: hueOf(a.id) });
    if (full) grid(parts.slice(0, 8), x, z + 8, FL.H * 2, 'part'); else { P[a.id] = { x, z, h: FL.H * 2 }; FL.cards.push({ id: a.id, kind: 'area', sub: parts.length }); parts.forEach(p => P[p] = { x, z, h: FL.H * 2 }); } P[a.id] = P[a.id] || { x, z, h: FL.H * 2 };
    grid(things.slice(0, 6), x, z, FL.H, 'thing');
  });
  const side = (f, x) => { const L = Object.values(M.nodes).filter(n => n.type === 'part' && f(n) && keep(n.id)); L.forEach((n, i) => card(n.id, x, (i - (L.length - 1) / 2) * Math.max(80, DD / Math.max(3, L.length)), FL.H * 2, n.person ? 'person' : 'part out')); };
  side(n => n.person, -WW / 2 - 130); side(n => n.outside, WW / 2 + 130);
  const leaves = []; (function walk(ids) { for (const id of ids) { const k = (V.kids[id] || []).filter(keep); if (k.length) walk(k); else leaves.push(id); } })(V.ground.filter(keep)); const G = {}; leaves.forEach(id => { let t = id; while (V.up[t]) t = V.up[t]; (G[t] = G[t] || []).push(id); });
  const N = Object.entries(G), gap = 40, unit = Math.min(150, (WW + 160 - gap * N.length) / Math.max(1, leaves.length)), tot = leaves.length * unit + gap * (N.length - 1); let x = -tot / 2; for (const [top, ids] of N) { const bw = ids.length * unit; FL.tiles.push({ x: x + bw / 2, z: 0, w: bw + 14, d: DD * .62, h: 0, hue: 225, name: ids.length > 1 || ids[0] !== top ? node(top).name : '', id: top, ground: true }); P[top] = { x: x + bw / 2, z: 0, h: 0 }; ids.forEach((id, i) => { card(id, x + unit * (i + .5), (i % 2 ? 1 : -1) * (ids.length > 1 ? DD * .13 : 0), 0, 'place'); for (let u = V.up[id]; u; u = V.up[u]) P[u] = P[u] || P[id]; }); x += bw + gap; }
  FL.span = { w: WW + 320, d: DD + 60 }; FL.rim = { x: WW / 2 + 190, z: DD / 2 + 26 };
  const E = floorsEl(); E.innerHTML = `<svg id="flo"></svg><svg id="flb"></svg><div id="flc">${FL.cards.map(c => { const n = node(c.id); return `<button class="fc ${c.kind}" data-go="${c.id}" data-id="${c.id}" style="--h:${hueOf(c.id)}">${ico(n.icon)}<span>${esc(n.name)}</span><em></em></button>`; }).join('')}</div><div id="flp" hidden></div>`;
  FL.els = Object.fromEntries($$('.fc', E).map(e => [e.dataset.id, e])); floorsFit(); floorsMark();
}
// where something is, or whatever stands for it here
const flAt = id => { while (id && !FL.pos[id]) { const n = node(id); id = V.up[id] || (n && n.up) || (n && n.area); } return id ? FL.pos[id] : null; };
function floorsFit() { if (!FL.rim) return; if (FL.moved) return floorsDraw(); const { w, h } = size(); FL.k = 1; FL.x = FL.y = 0; const R = FL.rim, q = [0, FL.H * 2].flatMap(hh => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => flProject(a * R.x, b * R.z, hh))), x0 = Math.min(...q.map(p => p.x)), x1 = Math.max(...q.map(p => p.x)), y0 = Math.min(...q.map(p => p.y)) - 30, y1 = Math.max(...q.map(p => p.y)) + 20; FL.k = clamp(Math.min((w - 60) / (x1 - x0), (h - 50) / (y1 - y0)), .25, 1.5); FL.x = (x0 + x1) / 2 - w / 2; FL.y = (y0 + y1) / 2 - h / 2; floorsDraw(); }
function floorsDraw() { if (!FL.rim) return;
  const poly = (x, z, w, d, h) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const p = flProject(x + a * w / 2, z + b * d / 2, h); return `${p.x.toFixed(1)},${p.y.toFixed(1)}`; }).join(' '), R = FL.rim, names = ['Machines it runs on', 'Things it looks after', 'Work it does'];
  let h = ''; [0, 1, 2].forEach(f => { const y = f * FL.H, lab = flProject(-R.x, R.z, y); h += `<polygon class="floor" points="${poly(0, 0, R.x * 2, R.z * 2, y)}"/><polygon class="edge" points="${[[-1, 1], [1, 1]].map(([a, b]) => flProject(a * R.x, b * R.z, y)).concat([[1, 1], [-1, 1]].map(([a, b]) => flProject(a * R.x, b * R.z, y - 9))).map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}"/>` + FL.tiles.filter(t => t.h === y).map(t => { const p = flProject(t.x - t.w / 2 + 8, t.z + t.d / 2, t.h); return `<polygon class="tile ${t.ground ? 'ground' : ''}" style="--h:${t.hue}" points="${poly(t.x, t.z, t.w, t.d, t.h)}"/>${t.name && FL.k > .5 ? `<text class="tn" style="--h:${t.hue}" x="${p.x}" y="${p.y - 5}">${esc(t.name)}</text>` : ''}`; }).join('') + `<text class="fn" x="${lab.x}" y="${lab.y + 24}">${names[f]}</text>`; });
  $('#flo').innerHTML = h; for (const c of FL.cards) { const p = flProject(FL.pos[c.id].x, FL.pos[c.id].z, FL.pos[c.id].h), e = FL.els[c.id]; e.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-100%)`; e.style.zIndex = Math.round(p.d + 2000 + FL.pos[c.id].h * 4); } floorsBeams();
}
const beam = (a, b, cls) => { a = flAt(a); b = flAt(b); if (!a || !b || a === b) return ''; const p = flProject(a.x, a.z, a.h), q = flProject(b.x, b.z, b.h), up = 34; if (a.h === b.h) { const m = 34 * FL.k + Math.abs(p.x - q.x) * .07; return `<path class="${cls}" d="M${p.x} ${p.y}Q${(p.x + q.x) / 2} ${(p.y + q.y) / 2 + m} ${q.x} ${q.y}"/>`; } const [t, l] = a.h > b.h ? [p, q] : [q, p], y0 = t.y, y1 = l.y - up, my = (y0 + y1) / 2; return `<path class="${cls}" d="M${t.x} ${y0}C${t.x} ${my} ${l.x} ${my} ${l.x} ${y1}"/>`; };
// what hangs together: a part, what it changes, and where it runs
function floorsLinks(id) {
  const n = node(id); if (!n) return []; const L = [], parts = Object.values(M.nodes).filter(x => x.type === 'part'), states = (p, f) => Object.values(M.nodes).filter(t => t.states).forEach(t => t.states.moves.forEach(m => m.by.forEach(b => M.within(b, p) && f(t.id, b))));
  if (n.type === 'place') parts.filter(x => x.runs.some(r => M.within(r, id))).forEach(x => L.push([x.id, id]));
  else if (n.type === 'thing') { if (n.states) n.states.moves.forEach(m => m.by.forEach(b => { L.push([b, id]); const h = M.home(b); if (h) L.push([b, h]); })); M.relations.forEach(r => (r.from === id || r.to === id) && L.push([r.from, r.to])); }
  else { parts.filter(x => M.within(x.id, id)).forEach(x => { const h = M.home(x.id); if (h && node(h).type === 'place') L.push([x.id, h]); }); states(id, (t, b) => L.push([b, t])); M.wires.forEach(w => { if (M.within(w.from, id) !== M.within(w.to, id)) L.push([w.from, w.to]); }); } return L;
}
const flPath = s => !s.message || s.from === s.to ? [s.from] : [s.from, ...M.carriers(s.message), s.to];
function floorsBeams() { const st = cur(); let h = ''; if (st && S.step >= 0 && S.step < st.steps.length) { const s = st.steps[S.step], p = flPath(s); p.slice(1).forEach((b, i) => h += beam(p[i], b, 'on')); Object.keys(s.moves).forEach(t => h += beam(s.to, t, 'move')); } else { const id = S.hover || S.sel; if (id && node(id)) { const seen = new Set; floorsLinks(id).forEach(([a, b]) => { const x = beam(a, b, 'on'); if (!seen.has(x)) { seen.add(x); h += x; } }); } } $('#flb').innerHTML = h; }
function floorsMark() { if (!FL.rim) return;
  const st = cur(), s = st && st.steps[clamp(S.step, 0, st.steps.length - 1)], id = S.hover || S.sel, hot = new Set; if (st && S.step < st.steps.length) { flPath(s).forEach(x => hot.add(flAt(x))); Object.keys(s.moves).forEach(x => hot.add(flAt(x))); } else if (!st && id && node(id)) { hot.add(flAt(id)); floorsLinks(id).flat().forEach(x => hot.add(flAt(x))); }
  else if (!st && chg()) chg().touched.forEach(x => hot.add(flAt(x)));
  for (const c of FL.cards) { const e = FL.els[c.id], v = s && s.states[c.id], busy = live.some(x => !x.sample && x.state === 'working' && x.now && flAt(x.now) === FL.pos[c.id]); e.classList.toggle('hot', hot.has(FL.pos[c.id])); e.classList.toggle('dim', hot.size > 0 && !hot.has(FL.pos[c.id])); e.classList.toggle('sel', S.sel === c.id); e.classList.toggle('busy', busy); $('em', e).textContent = v ? nice(v) : ''; }
  floorsBeams();
}
// one step on all levels at once: down to what carries it, and up again to whoever picks it up
function floorsStep(s, done) {
  floorsMark(); const p = $('#flp'), P = flPath(s).map(flAt).filter(Boolean); p.hidden = false; p.className = s.broken ? 'bad' : ''; p.style.setProperty('--h', s.broken ? 27 : s.message ? hueM(s.message) : 170); p.innerHTML = envelope(s.message, 'p');
  const at = (a, b, t) => { const lift = a.h === b.h ? Math.sin(t * Math.PI) * 46 : 0, q = flProject(mix(a.x, b.x, t), mix(a.z, b.z, t), mix(a.h, b.h, t) + lift); p.style.transform = `translate(${q.x}px,${q.y - 34}px)`; }; let i = 0; FL.redo = () => at(P[Math.min(i, P.length - 1)], P[Math.min(i, P.length - 1)], 0);
  const leg = () => { if (i >= P.length - 1) { FL.redo(); return go.w = setTimeout(done, calm.matches ? 0 : 120); } const a = P[i], b = P[i + 1]; tween('travel', (P.length > 2 ? 720 : 950) / S.speed, t => at(a, b, t), () => { i++; leg(); }); }; at(P[0], P[0], 0); leg();
}
function floors(on) { S.floors = on; store.set('floors', on ? 1 : ''); stage.classList.toggle('floors', on); floorsEl().hidden = !on; $('#packet').hidden = true; $('#over').innerHTML = ''; FL.moved = false; modes(); if (on) floorsBuild(); else place({ still: true }); if (S.story) go(S.step); }
const modes = () => $$('#mode button').forEach(b => b.setAttribute('aria-selected', (b.dataset.mode === 'floors') === !!S.floors));
