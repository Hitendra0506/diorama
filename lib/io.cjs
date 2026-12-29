// Where the map and the code are, and how the map is read and saved.
const fs = require('fs'), path = require('path'), Y = require('./js-yaml.umd.min.js'), { buildMap } = require('./model.js');
const ROOT = path.resolve(__dirname, '..');

function locate() {
  if (process.env.DIORAMA_DIR) return path.resolve(process.env.DIORAMA_DIR);
  for (let d = process.cwd(); ; d = path.dirname(d)) {
    if (fs.existsSync(path.join(d, '.diorama/diorama.yaml'))) return path.join(d, '.diorama');
    if (fs.existsSync(path.join(d, 'diorama.yaml')) && fs.existsSync(path.join(d, 'areas'))) return d;
    if (d === path.dirname(d)) return null;
  }
}
function open(dir) {
  const D = dir || locate(); if (!D) return null;
  const conf = Y.load(fs.readFileSync(path.join(D, 'diorama.yaml'), 'utf8')) || {};
  const repo = path.resolve(process.env.DIORAMA_REPO || path.resolve(D, conf.code || (path.basename(D) === '.diorama' ? '..' : '.')));
  const read = () => {
    const out = {};
    (function walk(d, p) { for (const f of fs.readdirSync(d).sort()) { if (!p && /^(live|dist|recordings)$/.test(f) || f[0] === '.') continue; const q = path.join(d, f); if (fs.statSync(q).isDirectory()) walk(q, p + f + '/'); else if (f.endsWith('.yaml')) out[p + f] = fs.readFileSync(q, 'utf8'); } })(D, '');
    return out;
  };
  // written whole or not at all, so a reader never sees half a file
  const save = (f, text) => { const p = path.join(D, f), tmp = p + '.' + process.pid; fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(tmp, text); fs.renameSync(tmp, p); };
  const list = f => { const p = path.join(D, f); return fs.existsSync(p) ? Y.load(fs.readFileSync(p, 'utf8')) || [] : []; };
  return { D, repo, conf, read, save, list, Y, map: plan => buildMap(read(), Y.load, { plan }) };
}
// agents use several tools at once, so two hooks may want the same session file. One waits for the other, but never for long
function lock(file) {
  const d = file + '.lock', free = () => { try { fs.rmdirSync(d); } catch (e) {} }; try { fs.mkdirSync(path.dirname(d), { recursive: true }); } catch (e) { return () => {}; }
  for (let i = 0; i < 80; i++) { try { fs.mkdirSync(d); return free; } catch (e) { if (e.code !== 'EEXIST') return () => {}; try { if (Date.now() - fs.statSync(d).mtimeMs > 3000) free(); } catch (e) {} Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10); } }
  return () => {};
}
module.exports = { open, lock, ROOT, Y };
