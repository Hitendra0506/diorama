// The camera and the clock. World units in, screen pixels out. No perspective, so text stays sharp.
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

const cam = { x: 0, y: 0, k: 1, yaw: 0, tilt: 0, fit: 1, moved: false };
const size = () => ({ w: stage.clientWidth, h: stage.clientHeight });
function project(x, y) { const { w, h } = size(), c = Math.cos(cam.yaw), s = Math.sin(cam.yaw), dx = x - cam.x, dy = y - cam.y; return { x: w / 2 + cam.k * (dx * c - dy * s), y: h / 2 + cam.k * Math.cos(cam.tilt) * (dx * s + dy * c) }; }
function unproject(X, Y) { const { w, h } = size(), c = Math.cos(cam.yaw), s = Math.sin(cam.yaw), a = (X - w / 2) / cam.k, b = (Y - h / 2) / cam.k / Math.cos(cam.tilt); return { x: cam.x + a * c + b * s, y: cam.y - a * s + b * c }; }
function applyCam() {
  const { w, h } = size(), three = cam.tilt > .01 || Math.abs(cam.yaw) > .001;
  world.style.transform = `translate(${w / 2}px,${h / 2}px) scale(${cam.k}) rotateX(${cam.tilt}rad) rotateZ(${cam.yaw}rad) translate(${-cam.x}px,${-cam.y}px)`;
  world.style.setProperty('--face', three ? `rotateZ(${-cam.yaw}rad) rotateX(${-cam.tilt}rad)` : 'rotateZ(0rad)'); world.style.setProperty('--ik', 1 / cam.k);
  stage.classList.toggle('three', three); stage.classList.toggle('far', cam.k < .62);
  stage.style.setProperty('--gx', (w / 2 - cam.x * cam.k) + 'px'); stage.style.setProperty('--gy', (h / 2 - cam.y * cam.k) + 'px'); stage.style.setProperty('--gs', 28 * cam.k * (cam.k < .62 ? 2 : 1) + 'px');
  $('#needle').style.transform = `rotate(${cam.yaw}rad)`; onCam();
}
let onCam = () => {};
// the camera that shows this box, allowing for turn and tilt
function frameBox(b, pad = 56, max = 1.15) { const { w, h } = size(), c = Math.abs(Math.cos(cam.yaw)), s = Math.abs(Math.sin(cam.yaw)), bw = b.w * c + b.h * s, bh = (b.w * s + b.h * c) * Math.cos(cam.tilt); return { x: b.x + b.w / 2, y: b.y + b.h / 2, k: clamp(Math.min((w - pad * 2) / bw, (h - pad * 2) / bh), .15, max) }; }
function fly(to, ms = 620, done) { const a = { ...cam }; tween('cam', ms, t => { for (const k in to) cam[k] = mix(a[k], to[k], t); applyCam(); }, done); }

// ---- hands: drag to move, wheel or pinch to zoom, right-drag or shift-drag to turn
function hands(onClick) {
  const P = new Map; let mode = null, last = null, far = 0, gap = 0, target = null;
  stage.addEventListener('contextmenu', e => e.preventDefault());
  stage.addEventListener('pointerdown', e => { if (e.target.closest('.card')) return; P.set(e.pointerId, e); tweens.delete('cam'); far = 0; target = e.target; last = e; mode = e.button === 2 || e.shiftKey || e.ctrlKey ? 'turn' : 'move'; if (P.size === 2) { const [a, b] = P.values(); gap = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); } });
  addEventListener('pointermove', e => {
    if (!P.has(e.pointerId)) return; P.set(e.pointerId, e);
    if (P.size === 2) { const [a, b] = P.values(), g = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), r = stage.getBoundingClientRect(); zoomAt((a.clientX + b.clientX) / 2 - r.left, (a.clientY + b.clientY) / 2 - r.top, g / gap); gap = g; far = 99; return; }
    const dx = e.clientX - last.clientX, dy = e.clientY - last.clientY; far += Math.abs(dx) + Math.abs(dy); last = e; if (far < 5) return; stage.classList.add('drag'); cam.moved = true;
    if (mode === 'turn') { cam.yaw += dx * .006; cam.tilt = clamp(cam.tilt + dy * .005, 0, 1.05); }
    else { const a = unproject(0, 0), b = unproject(dx, dy); cam.x -= b.x - a.x; cam.y -= b.y - a.y; } applyCam();
  });
  const up = e => { if (!P.delete(e.pointerId)) return; stage.classList.remove('drag'); if (far < 5 && e.type === 'pointerup' && e.button === 0) onClick(target, e); };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  stage.addEventListener('wheel', e => { if (e.target.closest('.card .scroll')) return; e.preventDefault(); tweens.delete('cam'); const r = stage.getBoundingClientRect(); if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 40 && !e.deltaX || e.deltaMode) zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.ctrlKey ? .012 : .0022))); else { const a = unproject(0, 0), b = unproject(e.deltaX, e.deltaY); cam.x += b.x - a.x; cam.y += b.y - a.y; cam.moved = true; applyCam(); } }, { passive: false });
  const c = $('#compass'); let cx = null;
  c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); cx = { x: e.clientX, y: e.clientY, yaw: cam.yaw, tilt: cam.tilt, far: 0 }; });
  c.addEventListener('pointermove', e => { if (!cx) return; const dx = e.clientX - cx.x, dy = e.clientY - cx.y; cx.far = Math.max(cx.far, Math.hypot(dx, dy)); if (cx.far > 3) { cam.yaw = cx.yaw + dx * .012; cam.tilt = clamp(cx.tilt + dy * .008, 0, 1.05); cam.moved = true; applyCam(); } });
  c.addEventListener('pointerup', () => { if (cx && cx.far <= 3) north(); cx = null; });
  c.addEventListener('keydown', e => { const d = { ArrowLeft: -.15, ArrowRight: .15 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); fly({ yaw: cam.yaw + d }, 200); } if (e.key === 'Enter') north(); });
}
const north = () => { const y = Math.atan2(Math.sin(cam.yaw), Math.cos(cam.yaw)); cam.yaw = y; tween('cam', 700, t => { cam.yaw = y * (1 - t) + Math.sin(t * Math.PI * 3) * .12 * (1 - t); applyCam(); }, null, easeOut); };
function zoomAt(X, Y, f) { const a = unproject(X, Y); cam.k = clamp(cam.k * f, .15, 3); const b = unproject(X, Y); cam.x += a.x - b.x; cam.y += a.y - b.y; cam.moved = true; applyCam(); }
