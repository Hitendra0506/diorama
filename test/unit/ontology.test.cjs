const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const O = require('../../lib/ontology.js'), { buildMap } = require('../../lib/model.js'), Y = require('../../lib/js-yaml.umd.min.js'), { open } = require('../../lib/io.cjs'), ROOT = path.join(__dirname, '../..');
const files = { 'diorama.yaml': 'name: T', 'places.yaml': 'shelf: {does: Holds, draft: true}\n',
  'areas/shop.yaml': 'area: shop\nthings:\n  order: {means: Bought, states: {start: OPEN, all: [OPEN], moves: [{to: OPEN, by: cart, draft: true}]}}\nparts:\n  cart: {does: Holds, sends: {bill: till}}\n  till: {does: Takes}\nmessages:\n  bill: {about: order}\n',
  'stories/s.yaml': 'name: S\ndraft: true\nsteps: [{say: Pay, from: cart, to: till, send: bill, draft: true}]\n', 'plans/p.yaml': 'name: P\ndraft: true\nareas: {}\n' };

test('anything may be a draft, as the docs promise', () => { const M = buildMap(files, Y.load); assert.deepEqual(M.errors, []); assert.equal(M.places.shelf.draft, true); assert.equal(M.stories.s.draft, true); });
test('an area cannot take the name stories and places use', () => { for (const a of ['story', 'place']) assert.match(buildMap({ 'diorama.yaml': 'name: T', [`areas/${a}.yaml`]: `area: ${a}\n` }, Y.load).errors[0].msg, /cannot be called/); });
test('the field table in the docs is the one the checker uses', () => assert.ok(fs.readFileSync(path.join(ROOT, 'docs/standard.md'), 'utf8').includes(O.fieldTable()), 'run: node -p "require(\'./lib/ontology.js\').fieldTable()" and paste it into docs/standard.md'));
test('every relation joins two types that exist', () => { assert.ok(O.RELATIONS.length > 5); for (const r of O.RELATIONS) { assert.ok(O.TYPES[r.from], r.from); assert.ok(O.TYPES[r.to], r.to); } });
test('the page carries an icon for every built-in kind', () => { const { page } = require('../../lib/server.cjs'), h = page(open(path.join(ROOT, 'examples/diorama-itself')), true, {}), icons = JSON.parse(h.match(/icons:(\{.*?\}),facts:/s)[1]); for (const i of Object.values({ ...O.PART, ...O.MESSAGE })) assert.ok(icons[i], i); });
