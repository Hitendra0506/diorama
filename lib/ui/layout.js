// Where things go. Boxes hold boxes to any depth; inside each, work runs left to right.
// The order in the files is kept wherever it can be, so the map looks the same each time you open it.
const GAP = { col: 118, row: 50, pad: 30, head: 54, lane: 118, area: 56, foot: 48, ground: 96 };

function layout(V, { open, show, sizeOf, early = () => false, foot = () => 0, keep = () => true }) {
  const kids = id => (V.kids[id] || []).filter(k => !show || show.has(k)), isOpen = id => open.has(id) && kids(id).length > 0;
  const chain = id => { const out = [id]; while (V.up[id]) out.unshift(id = V.up[id]); return out; };
  const visible = id => { for (const x of chain(id)) { if (show && !show.has(x)) return null; if (!isOpen(x)) return x; } return id; }; // a closed box stands in for what is in it
  const E = new Map;
  for (const e of V.edges) { if (!keep(e)) continue; const a = visible(e.from), b = visible(e.to); if (!a || !b || a === b || chain(a).includes(b) || chain(b).includes(a)) continue; const back = E.get(b + '>' + a), key = a + '>' + b; if (back) { back.items.push(e); back.both = true; } else { if (!E.has(key)) E.set(key, { id: key, a, b, items: [], both: false }); E.get(key).items.push(e); } }
  const edges = [...E.values()];

  function columns(ids, pairs) { // longest path, ignoring the lines that close a loop
    pairs = pairs.map(([a, b]) => early(b) && !early(a) ? [b, a] : [a, b]); const out = {}, seen = {}, dag = []; ids.forEach(i => out[i] = []); pairs.forEach(([a, b]) => out[a].includes(b) || out[a].push(b)); const indeg = i => early(i) ? -1 : pairs.filter(p => p[1] === i).length;
    const walk = i => { seen[i] = 1; for (const j of out[i]) if (seen[j] !== 1) { dag.push([i, j]); if (!seen[j]) walk(j); } seen[i] = 2; }; [...ids].sort((a, b) => indeg(a) - indeg(b) || ids.indexOf(a) - ids.indexOf(b)).forEach(i => seen[i] || walk(i));
    const r = {}; ids.forEach(i => r[i] = 0); for (let n = 0; n < ids.length; n++) dag.forEach(([a, b]) => r[b] = Math.max(r[b], r[a] + 1));
    for (let n = 0; n < 2; n++) ids.forEach(i => { const o = dag.filter(d => d[0] === i).map(d => r[d[1]]); if (o.length && !dag.some(d => d[1] === i)) r[i] = Math.min(...o) - 1; });
    const alone = ids.filter(i => !pairs.some(p => p.includes(i))); if (alone.length === ids.length) { const c = Math.ceil(ids.length / 4); ids.forEach((i, n) => r[i] = n % c); } else if (alone.length) { const last = Math.max(...Object.values(r)); alone.forEach(i => { const n = [...Array(last + 1).keys()].map(c => ids.filter(x => r[x] === c && !alone.includes(x) || alone.includes(x) && x !== i && r[x] === c && alone.indexOf(x) < alone.indexOf(i)).length); r[i] = n.indexOf(Math.min(...n)); }); }
    const used = [...new Set(ids.map(i => r[i]))].sort((a, b) => a - b); return used.map(c => ids.filter(i => r[i] === c));
  }
  // put every column at the height its neighbours suggest, keeping the order it settled on
  function settle(cols, box, links, rowGap) {
    const y = {}, mid = leaf => leaf.off, all = cols.flat(); cols.forEach(c => { let t = 0; const H = c.reduce((s, i) => s + box[i].h + rowGap, -rowGap); c.forEach(i => { y[i] = t - H / 2; t += box[i].h + rowGap; }); });
    const want = i => { const w = links.filter(l => l.a === i || l.b === i).map(l => l.a === i ? y[l.b] + l.ob - l.oa : y[l.a] + l.oa - l.ob); return w.length ? w.reduce((s, x) => s + x, 0) / w.length : y[i]; };
    for (let n = 0; n < 10; n++) for (const c of n % 2 ? [...cols].reverse() : cols) { const w = {}; c.forEach(i => w[i] = want(i)); if (n < 6) c.sort((a, b) => (w[a] + box[a].h / 2) - (w[b] + box[b].h / 2) || all.indexOf(a) - all.indexOf(b)); let t = -1e9; c.forEach(i => { y[i] = Math.max(w[i], t); t = y[i] + box[i].h + rowGap; }); const shift = c.reduce((s, i) => s + y[i] - w[i], 0) / c.length; c.forEach(i => y[i] -= shift); }
    return y;
  }
  function arrange(ids, root) {
    const box = {}; ids.forEach(i => box[i] = isOpen(i) ? arrange(kids(i), false) : { ...sizeOf(i), at: {} });
    ids.forEach(i => { if (isOpen(i)) { const b = box[i], at = {}; for (const [k, v] of Object.entries(b.at)) at[k] = { ...v, x: v.x + GAP.pad, y: v.y + GAP.head }; b.at = at; b.w += GAP.pad * 2; b.h += GAP.head + GAP.pad + foot(i, b.w); b.w = Math.max(b.w, 190); } });
    const own = id => { const c = chain(id); return ids.find(i => c.includes(i)); }, links = [];
    for (const e of edges) { const a = own(e.a), b = own(e.b); if (a && b && a !== b) links.push({ a, b, oa: a === e.a ? box[a].h / 2 : box[a].at[e.a].y + box[a].at[e.a].h / 2, ob: b === e.b ? box[b].h / 2 : box[b].at[e.b].y + box[b].at[e.b].h / 2 }); }
    let cols; const laned = root && ids.some(i => V.laneOf[i] >= 0); let names = null;
    if (laned) { const L = i => V.laneOf[i] ?? 1, used = [...new Set(ids.map(L))].sort((a, b) => a - b); cols = used.map(l => ids.filter(i => L(i) === l)); names = used; } else cols = columns(ids, links.map(l => [l.a, l.b]));
    const y = settle(cols, box, links, root ? GAP.area : GAP.row), at = {}; let x = 0; const lanes = [];
    cols.forEach((c, n) => { const w = Math.max(...c.map(i => box[i].w)); c.forEach(i => { const X = x + (w - box[i].w) / 2; at[i] = { x: X, y: y[i], w: box[i].w, h: box[i].h, open: isOpen(i), depth: chain(i).length - 1 }; for (const [k, v] of Object.entries(box[i].at)) at[k] = { ...v, x: v.x + X, y: v.y + y[i] }; }); lanes.push({ lane: names ? names[n] : null, x, w }); x += w + (root ? GAP.lane : GAP.col); });
    const top = Math.min(...Object.values(at).map(r => r.y)); for (const r of Object.values(at)) r.y -= top;
    return { at, w: Math.max(...Object.values(at).map(r => r.x + r.w)), h: Math.max(...Object.values(at).map(r => r.y + r.h)), lanes };
  }
  const roots = V.roots.filter(r => !show || show.has(r)), R = roots.length ? arrange(roots, true) : { at: {}, w: 10, h: 10, lanes: [] };
  // the machines stand in one row underneath, each inside whatever holds it
  const ground = (V.ground || []).filter(r => !show || show.has(r)), G = {}; let gw = 0, gh = 0;
  (function row(ids, x, depth) { let X = x, H = 0; const here = []; for (const id of ids) { const k = kids(id); let w, h; if (k.length) { const r = row(k, X + 14, depth + 1); w = Math.max(r.w + 28, 150); h = r.h + 46; } else { const s = sizeOf(id); w = s.w; h = s.h; } G[id] = { x: X, w, h, open: k.length > 0, depth, ground: true }; here.push(id); X += w + (depth ? 14 : 34); H = Math.max(H, h); } here.forEach(id => { G[id].bottom = depth; }); if (!depth) { gw = X - x - 34; gh = H; } return { w: X - x - (depth ? 14 : 34), h: H }; })(ground, 0, 0);
  const W = Math.max(R.w, gw), Y = R.h + GAP.ground, dy = (id, d) => Y + gh - d * 14; if (gw > R.w) { for (const r of Object.values(R.at)) r.x += (gw - R.w) / 2; }
  for (const [id, r] of Object.entries(G)) { r.x += (W - gw) / 2; r.y = dy(id, r.depth) - r.h; delete r.bottom; }
  const paths = route(R.at, edges); return { at: { ...R.at, ...G }, w: W, h: ground.length ? Y + gh : R.h, top: R.h, lanes: R.lanes, edges, visible, chain, paths };
}

// Lines run in the gaps between boxes, turn as little as they can, and keep apart when they share a gap.
function route(at, edges, shy = 40) { // shy: how far a line will go out of its way to run alone
  const solid = Object.entries(at).filter(([, r]) => !r.open).map(([id, r]) => ({ id, ...r })), rooms = Object.values(at).filter(r => r.open), holds = (r, b) => b.x >= r.x && b.x + b.w <= r.x + r.w && b.y >= r.y && b.y + b.h <= r.y + r.h, heads = Object.entries(at).filter(([, r]) => r.open).map(([id, r]) => ({ id, x: r.x, y: r.y + 6, w: Math.min(r.w, 170), h: 28 })), M = 24, ports = {};
  for (const e of edges) { const a = at[e.a], b = at[e.b]; let sa, sb; if (b.x > a.x + a.w + 8) { sa = 'r'; sb = 'l'; } else if (b.x + b.w + 8 < a.x) { sa = 'l'; sb = 'r'; } else if (b.y > a.y) { sa = 'b'; sb = 't'; } else { sa = 't'; sb = 'b'; } e.sa = sa; e.sb = sb; (ports[e.a + sa] = ports[e.a + sa] || []).push([e, 'pa', e.b]); (ports[e.b + sb] = ports[e.b + sb] || []).push([e, 'pb', e.a]); }
  for (const [k, L] of Object.entries(ports)) { const s = k.slice(-1), r = at[k.slice(0, -1)], flat = s === 'l' || s === 'r'; L.sort((p, q) => { const a = at[p[2]], b = at[q[2]]; return flat ? a.y + a.h / 2 - b.y - b.h / 2 : a.x + a.w / 2 - b.x - b.w / 2; }); const span = flat ? Math.min(r.h - 22, (L.length - 1) * 22) : Math.min(r.w - 50, (L.length - 1) * 34); L.forEach((p, i) => { const o = L.length > 1 ? span * (i / (L.length - 1) - .5) : 0; p[0][p[1]] = flat ? { x: s === 'l' ? r.x : r.x + r.w, y: r.y + r.h / 2 + o } : { x: r.x + r.w / 2 + o, y: s === 't' ? r.y : r.y + r.h }; }); }
  const D = { r: [1, 0], l: [-1, 0], b: [0, 1], t: [0, -1] }, uniq = L => [...new Set(L.map(v => Math.round(v * 2) / 2))].sort((a, b) => a - b);
  const gx = [], gy = []; for (const r of [...solid, ...Object.values(at).filter(r => r.open)]) { gx.push(r.x - M, r.x + r.w + M); gy.push(r.y - M, r.y + r.h + M); }
  for (const [g, lo, len] of [[gx, 'x', 'w'], [gy, 'y', 'h']]) { const e = solid.flatMap(r => [[r[lo], 1], [r[lo] + r[len], -1]]).sort((a, b) => a[0] - b[0]); let n = 0, from = null; for (const [v, d] of e) { if (n === 0 && from != null && v - from > 2 * M) g.push((v + from) / 2); n += d; if (n === 0) from = v; } }
  const busy = new Map, paths = {};
  const order = [...edges].sort((p, q) => Math.hypot(p.pa.x - p.pb.x, p.pa.y - p.pb.y) - Math.hypot(q.pa.x - q.pb.x, q.pa.y - q.pb.y));
  for (const e of order) {
    const s = { x: e.pa.x + D[e.sa][0] * M, y: e.pa.y + D[e.sa][1] * M }, t = { x: e.pb.x + D[e.sb][0] * M, y: e.pb.y + D[e.sb][1] * M }, X = uniq([...gx, s.x, t.x]), Y = uniq([...gy, s.y, t.y]), nx = X.length, ny = Y.length;
    const strange = rooms.filter(r => !holds(r, at[e.a]) && !holds(r, at[e.b])); const hit = (x1, y1, x2, y2) => { const a = Math.min(x1, x2), b = Math.max(x1, x2), c = Math.min(y1, y2), d = Math.max(y1, y2); let cost = 0; for (const r of solid) if (b > r.x - 5 && a < r.x + r.w + 5 && d > r.y - 5 && c < r.y + r.h + 5) return 1e9; for (const r of heads) if (b > r.x && a < r.x + r.w && d > r.y && c < r.y + r.h) cost += 160; for (const r of strange) if (b >= r.x && a <= r.x + r.w && d >= r.y && c <= r.y + r.h) cost += (b - a + d - c) * 1.6; return cost; };
    const at0 = (L, v) => L.indexOf(Math.round(v * 2) / 2), S = at0(X, s.x) + at0(Y, s.y) * nx, T = at0(X, t.x) + at0(Y, t.y) * nx, d0 = { r: 0, b: 1, l: 2, t: 3 }[e.sa], g = new Map([[S * 4 + d0, 0]]), from = new Map, heap = [[0, S * 4 + d0]], step = [[1, 0], [0, 1], [-1, 0], [0, -1]], endDir = { l: 0, t: 1, r: 2, b: 3 }[e.sb]; let end = null;
    const push = v => { let i = heap.push(v) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const top = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[i], heap[c]] = [heap[c], heap[i]]; i = c; } } return top; };
    const done = new Set; while (heap.length) { const [, n] = pop(); if (done.has(n)) continue; done.add(n); const c = n >> 2, d = n & 3, ix = c % nx, iy = (c / nx) | 0; if (c === T) { end = n; break; }
      for (let q = 0; q < 4; q++) { if (q === (d + 2) % 4) continue; const jx = ix + step[q][0], jy = iy + step[q][1]; if (jx < 0 || jy < 0 || jx >= nx || jy >= ny) continue; const h = hit(X[ix], Y[iy], X[jx], Y[jy]); if (h >= 1e9) continue; const m = (jx + jy * nx) * 4 + q, seg = (q % 2 ? 'v' + X[ix] + ':' + Math.min(Y[iy], Y[jy]) : 'h' + Y[iy] + ':' + Math.min(X[ix], X[jx])), cost = g.get(n) + Math.abs(X[ix] - X[jx]) + Math.abs(Y[iy] - Y[jy]) + (q !== d ? 46 : 0) + (jx + jy * nx === T && q !== endDir ? 46 : 0) + h + (busy.get(seg) || 0) * shy; if (cost < (g.get(m) ?? 1e18)) { g.set(m, cost); from.set(m, n); push([cost + Math.abs(X[jx] - t.x) + Math.abs(Y[jy] - t.y), m]); } } }
    let pts = []; if (end != null) { for (let n = end; n != null; n = from.get(n)) { const c = n >> 2; pts.unshift({ x: X[c % nx], y: Y[(c / nx) | 0] }); } for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], k = a.x === b.x ? 'v' + a.x + ':' + Math.min(a.y, b.y) : 'h' + a.y + ':' + Math.min(a.x, b.x); busy.set(k, (busy.get(k) || 0) + 1); } } else pts = [s, t];
    paths[e.id] = tidy([{ ...e.pa }, ...pts, { ...e.pb }]);
  }
  spread(paths); separate(paths, solid); const out = {}; for (const [k, p] of Object.entries(paths)) out[k] = { pts: p, d: round(p) }; return out;
}
function tidy(p) { const o = [p[0]]; for (let i = 1; i < p.length; i++) { const a = o[o.length - 1], b = p[i], z = o[o.length - 2]; if (Math.abs(a.x - b.x) < .6 && Math.abs(a.y - b.y) < .6) { continue; } if (z && (Math.abs(z.x - a.x) < .6 && Math.abs(a.x - b.x) < .6 || Math.abs(z.y - a.y) < .6 && Math.abs(a.y - b.y) < .6)) o[o.length - 1] = { ...b }; else o.push({ ...b }); } return o; }
function spread(paths) { // lines that share a gap sit side by side
  for (const ax of ['x', 'y']) { const ot = ax === 'x' ? 'y' : 'x', G = {}; for (const [id, p] of Object.entries(paths)) for (let i = 1; i < p.length - 2; i++) if (Math.abs(p[i][ax] - p[i + 1][ax]) < .6) { const k = Math.round(p[i][ax] / 4); (G[k] = G[k] || []).push({ id, i, lo: Math.min(p[i][ot], p[i + 1][ot]), hi: Math.max(p[i][ot], p[i + 1][ot]), lean: p[i - 1][ax] + p[i + 2][ax] - 2 * p[i][ax] }); }
    for (const L of Object.values(G)) { L.sort((a, b) => a.lo - b.lo); let run = [], hi = -1e9; const flush = () => { if (run.length > 1) { run.sort((a, b) => a.lean - b.lean); run.forEach((s, n) => { const o = (n - (run.length - 1) / 2) * Math.min(13, 62 / run.length); paths[s.id][s.i][ax] += o; paths[s.id][s.i + 1][ax] += o; }); } run = []; }; for (const s of L) { if (s.lo > hi - 2) { flush(); hi = -1e9; } run.push(s); hi = Math.max(hi, s.hi); } flush(); } }
}
// whatever still lies on top of another line moves to the nearest free spot, never through a box
function separate(paths, solid) {
  const segs = () => Object.entries(paths).flatMap(([id, p]) => p.slice(1).map((b, i) => { const a = p[i], x = Math.abs(a.x - b.x) < .6, ax = x ? 'x' : 'y', ot = x ? 'y' : 'x'; return { id, i, ax, ot, at: a[ax], lo: Math.min(a[ot], b[ot]), hi: Math.max(a[ot], b[ot]), free: i > 0 && i < p.length - 2 }; }));
  const clash = (s, at, all) => all.some(q => q.id !== s.id && q.ax === s.ax && Math.abs(q.at - at) < 6 && Math.min(q.hi, s.hi) - Math.max(q.lo, s.lo) > 6), blocked = (ax, at, lo, hi) => solid.some(r => { const [a, b, c, d] = ax === 'x' ? [r.x, r.w, r.y, r.h] : [r.y, r.h, r.x, r.w]; return at > a - 5 && at < a + b + 5 && hi > c - 2 && lo < c + d + 2; });
  for (let n = 0; n < 4; n++) { let moved = false; for (const s of segs()) { if (!s.free) continue; const all = segs(), now = all.find(q => q.id === s.id && q.i === s.i); if (!clash(now, now.at, all)) continue;
    for (const o of [9, -9, 18, -18, 27, -27, 36, -36]) { const at = now.at + o, P = paths[s.id], a = P[s.i - 1], d = P[s.i + 2]; if (clash(now, at, all) || blocked(s.ax, at, now.lo, now.hi)) continue; const side = e => ({ ax: s.ot, at: e === a ? P[s.i][s.ot] : P[s.i + 1][s.ot], lo: Math.min(e[s.ax], at), hi: Math.max(e[s.ax], at) }); if ([[a, s.i - 1], [d, s.i + 1]].some(([e, i]) => { const q = side(e); return (i > 0 && i < P.length - 2 && blocked(q.ax, q.at, q.lo, q.hi)); })) continue; P[s.i][s.ax] = at; P[s.i + 1][s.ax] = at; moved = true; break; } } if (!moved) break; }
}
function round(p, R = 12) { let d = `M${p[0].x} ${p[0].y}`; for (let i = 1; i < p.length - 1; i++) { const a = p[i - 1], b = p[i], c = p[i + 1], l1 = Math.hypot(a.x - b.x, a.y - b.y), l2 = Math.hypot(c.x - b.x, c.y - b.y), r = Math.min(R, l1 / 2, l2 / 2); if (r < .5) { d += `L${b.x} ${b.y}`; continue; } d += `L${b.x + (a.x - b.x) / l1 * r} ${b.y + (a.y - b.y) / l1 * r}Q${b.x} ${b.y} ${b.x + (c.x - b.x) / l2 * r} ${b.y + (c.y - b.y) / l2 * r}`; } const z = p[p.length - 1]; return d + `L${z.x} ${z.y}`; }
