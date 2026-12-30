// Puts a pretend agent on the Tiffin map, so you can see the Work page without starting a real one. It is gone after an hour.
//   node pretend-agent.cjs
const fs = require('fs'), path = require('path'), dir = path.join(__dirname, '.diorama/live'), now = Date.now(), min = 60000;
const on = (did, ...ids) => Object.fromEntries(ids.map(id => [id, { did, at: now }])), log = (ago, ...spans) => { let t = now - ago * min; return spans.map(([what, n]) => ({ do: what, at: t, to: t += n * min, n: 3 })); };
const put = (id, x) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, id + '.json'), JSON.stringify({ id, state: 'working', parts: {}, loose: [], told: [], fresh: [], edited: [], trail: [], at: now, ...x })); };
put('pretend-1', { name: 'Claude (pretend)', title: 'Let friends split the bill', now: 'payments/charge', verb: 'editing', phase: 'build', tests: { ran: now - 6 * min, passed: now - 6 * min },
  subs: { a: { name: 'Find every caller of charge', state: 'working', phase: 'plan', now: 'ordering/checkout' }, b: { name: 'Review the rounding', state: 'working', phase: 'review', now: 'payments/refunds' } },
  tasks: [
    { id: '1', name: 'Read how paying works today', state: 'done', under: 'Money', on: on('read', 'payments/charge', 'payments/card-events'), files: [], log: log(48, ['plan', 6]) },
    { id: '2', name: 'Work out each share', state: 'done', after: ['1'], under: 'Money', on: on('edited', 'ordering/checkout'), files: ['ordering.py'], wrote: now - 20 * min, log: log(42, ['plan', 3], ['build', 12], ['test', 2], ['review', 3]) },
    { id: '3', name: 'Charge several cards for one order', state: 'doing', after: ['2'], under: 'Money', on: { ...on('edited', 'payments/charge'), ...on('read', 'payments/card-events') }, files: ['payments.py'], wrote: now - min, log: log(10, ['plan', 2], ['build', 3], ['test', 1], ['build', 4]) },
    { id: '4', name: 'Refund only the share that failed', state: 'todo', after: ['3'], under: 'Money', on: on('planned', 'payments/refunds'), files: [] },
    { id: '5', name: 'Show who has paid', state: 'todo', after: ['2'], under: 'Screens', on: on('planned', 'screens/follow-screen'), files: [] },
    { id: '6', name: 'Write the message to friends', state: 'blocked', note: 'Needs your wording', under: 'Screens', on: {}, files: [] }] });
console.log('A pretend agent is on the map for an hour. Open the Work page.');
