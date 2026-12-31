const { test } = require('node:test'), assert = require('node:assert/strict'), path = require('path');
const { buildMap } = require('../../lib/model.js'), Y = require('../../lib/js-yaml.umd.min.js'), { open } = require('../../lib/io.cjs');
const AREA = `area: shop
things:
  order: {means: What was bought, states: {start: OPEN, all: [OPEN, PAID], moves: [{to: OPEN, by: cart}, {from: OPEN, to: PAID, by: till}]}}
parts:
  cart: {does: Holds what you want, sends: {bill: till}}
  till: {does: Takes money}
messages:
  bill: {about: order}
rules:
  no-extra: {must: Never take too much, about: order, check: {message: bill, total: cents, at_most: owed}}
`;
const STORY = cents => `steps: [{say: Pay, from: cart, to: till, send: bill, data: {cents: ${cents}}, moves: {order: OPEN}}]\ngiven: {owed: 100}\n`;
const map = (area, more = {}) => buildMap({ 'diorama.yaml': 'name: T', 'areas/shop.yaml': area, ...more }, Y.load);

test('a small map has no mistakes and joins its parts', () => { const M = map(AREA); assert.deepEqual(M.errors, []); assert.deepEqual(M.wires, [{ from: 'shop/cart', to: 'shop/till', message: 'shop/bill' }]); });
test('an unknown field is an error with a suggestion', () => assert.match(map(AREA.replace('does: Takes money', 'doess: Takes money')).errors[0].msg, /Did you mean "does"/));
test('a state that does not exist is an error', () => assert.ok(map(AREA.replace('to: PAID', 'to: PIAD')).errors.some(e => /PIAD/.test(e.msg))));
test('a story may not use a connection that is not on the map', () => assert.ok(map(AREA, { 'stories/s.yaml': STORY(100).replace('from: cart, to: till', 'from: till, to: cart') }).errors.some(e => /does not send/.test(e.msg))));
test('a story over the limit breaks the rule, one at the limit does not', () => { const broken = c => map(AREA, { 'stories/s.yaml': STORY(c) }).stories.s.steps[0].broken; assert.ok(broken(101)); assert.equal(broken(100), null); });
for (const name of ['tiffin/.diorama', 'diorama-itself']) test(`the ${name} example has no mistakes, in any plan`, () => { const P = open(path.join(__dirname, '../../examples', name)), M = P.map(); assert.deepEqual(M.errors, []); for (const p of Object.keys(M.plans)) assert.deepEqual(P.map(p).errors, []); });

test('a big thing is made of smaller ones, and each keeps its short name', () => { const M = require('../../lib/model.js').buildMap({ 'diorama.yaml': 'name: T', 'areas/a.yaml': 'area: a\nthings:\n  bill: {means: Owed, things: {line: {means: One row}}}\nparts:\n  desk: {does: Asks, seam: Tests put a fake here, sends: {ask: till}}\n  till: {does: Takes, parts: {drawer: {does: Holds}}}\nmessages:\n  ask: {about: line}\n' }, require('../../lib/js-yaml.umd.min.js').load); assert.deepEqual(M.errors, []); assert.equal(M.messages['a/ask'].about, 'a/line'); assert.deepEqual(M.nodes['a/bill'].kids, ['a/line']); assert.equal(M.nodes['a/line'].up, 'a/bill'); assert.deepEqual(M.edge('a/till').takes.map(e => e.message), ['a/ask']); assert.equal(M.nodes['a/desk'].seam, 'Tests put a fake here'); assert.deepEqual(M.when('a/till').map(w => w.by), ['a/desk']); });
