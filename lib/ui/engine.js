// The camera and the clock. World units in, screen pixels out.
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t;
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, easeOut = t => 1 - Math.pow(1 - t, 3);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const tweens = new Map; let ticking = false;
function tween(name, ms, step, done, curve = ease) {
  if (calm.matches || document.hidden) ms = 0; tweens.delete(name); if (!ms) { step(1); done && done(); return; }
  tweens.set(name, { t0: performance.now(), ms, step, done, curve }); if (!ticking) { ticking = true; requestAnimationFrame(frame); }
}
function frame(now) { ticking = false; if (tweens.size) { ticking = true; requestAnimationFrame(frame); } for (const [k, w] of [...tweens]) { if (tweens.get(k) !== w) continue; const t = clamp((now - w.t0) / w.ms, 0, 1); w.step(w.curve(t)); if (t === 1 && tweens.get(k) === w) { tweens.delete(k); w.done && w.done(); } } }

const cam = { x: 0, y: 0, k: 1, fit: 1, moved: false };
const size = () => ({ w: stage.clientWidth, h: stage.clientHeight });
function project(x, y) { if (SP.on) return spProject(x, y); const { w, h } = size(); return { x: w / 2 + (x - cam.x) * cam.k, y: h / 2 + (y - cam.y) * cam.k }; }
function unproject(X, Y) { if (SP.on) return spUnproject(X, Y); const { w, h } = size(); return { x: cam.x + (X - w / 2) / cam.k, y: cam.y + (Y - h / 2) / cam.k }; }
function applyCam() { SP.dirty = true; if (SP.on) spSane();
  const { w, h } = size(); world.style.transform = `translate(${w / 2}px,${h / 2}px) scale(${cam.k}) translate(${-cam.x}px,${-cam.y}px)`; world.style.setProperty('--ik', Math.min(1 / cam.k, 1.4)); stage.classList.toggle('far', cam.k < .58);
  stage.style.setProperty('--gx', (w / 2 - cam.x * cam.k) + 'px'); stage.style.setProperty('--gy', (h / 2 - cam.y * cam.k) + 'px'); stage.style.setProperty('--gs', 28 * cam.k * (cam.k < .62 ? 2 : 1) + 'px'); onCam();
}
let onCam = () => {};
// the camera that shows this box. Big windows may go closer, so the map uses the room it has
function frameBox(b, pad = 56, max = 0) { if (SP.on) return spFrame(b, Math.min(pad, 60)); const { w, h } = size(); return { x: b.x + b.w / 2, y: b.y + b.h / 2, k: clamp(Math.min((w - pad * 2) / b.w, (h - pad * 2) / b.h), .15, max || clamp(w / 1250, 1.15, 1.7)) }; }
function fly(to, ms = 620, done) { const a = { ...cam }; tween('cam', ms, t => { for (const k in to) cam[k] = mix(a[k], to[k], t); applyCam(); }, done); }

// ---- hands: drag to move, wheel or pinch to zoom. In 3D a drag turns the world, a right-drag or two fingers move it, and the wheel goes in and out
function hands(onClick) {
  const P = new Map; let last = null, far = 0, gap = 0, mid = null, target = null;
  stage.addEventListener('contextmenu', e => e.preventDefault());
  stage.addEventListener('pointerdown', e => { if (e.target.closest('.card,#pad,#note')) return; P.set(e.pointerId, e); tweens.delete('cam'); far = 0; target = e.target; last = e; if (P.size === 2) { const [a, b] = P.values(); gap = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); mid = null; } });
  addEventListener('pointermove', e => {
    if (!P.has(e.pointerId)) return; P.set(e.pointerId, e);
    if (P.size === 2) { const [a, b] = P.values(), g = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), r = stage.getBoundingClientRect(); zoomAt((a.clientX + b.clientX) / 2 - r.left, (a.clientY + b.clientY) / 2 - r.top, g / gap); gap = g; far = 99; const m = { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }; if (mid) shift(m.x - mid.x, m.y - mid.y); mid = m; return; }
    const dx = e.clientX - last.clientX, dy = e.clientY - last.clientY; far += Math.abs(dx) + Math.abs(dy); last = e; if (far < 5) return; stage.classList.add('drag'); cam.moved = true;
    if (SP.on && !(e.buttons & 6 || e.shiftKey)) { tweens.delete('turn'); SP.az -= dx * .006; SP.el += dy * .005; return applyCam(); } shift(dx, dy);
  });
  const up = e => { if (!P.delete(e.pointerId)) return; stage.classList.remove('drag'); if (P.size) last = [...P.values()][0]; if (far < 5 && e.type === 'pointerup' && e.button === 0) onClick(target, e); };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  stage.addEventListener('wheel', e => { if (e.target.closest('.card .scroll')) return; e.preventDefault(); tweens.delete('cam'); const r = stage.getBoundingClientRect(); if (SP.on || e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 40 && !e.deltaX || e.deltaMode) zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.ctrlKey ? .012 : SP.on ? .0012 : .0022))); else { const a = unproject(0, 0), b = unproject(e.deltaX, e.deltaY); cam.x += b.x - a.x; cam.y += b.y - a.y; cam.moved = true; applyCam(); } }, { passive: false });
}
function shift(dx, dy) { if (SP.on) Object.assign(cam, spSlide(-dx, -dy)); else { cam.x -= dx / cam.k; cam.y -= dy / cam.k; } cam.moved = true; applyCam(); }
function zoomAt(X, Y, f) { const a = unproject(X, Y); cam.k = SP.on ? clamp(cam.k * f, .1, 3.6) : clamp(cam.k * f, .15, 3); const b = unproject(X, Y); cam.x += a.x - b.x; cam.y += a.y - b.y; cam.moved = true; applyCam(); }
