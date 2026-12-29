// What a map can say. The one list of types, their fields and how they relate: the checker, the docs and the page all read this.
// To grow it, add a field here and a line of help. Never rename or remove one within version 1.
(function (root) {
  // '' means the name says enough. Anything else is help, shown in the docs
  const TYPES = {
    area: { area: '', name: '', means: '', icon: '', lane: '', loose: '`true` draws its parts without a box', things: '', parts: '', messages: '', rules: '' },
    thing: { name: '', means: '', why: '', icon: '', shape: '', fields: '', relations: '', states: '', aka: 'other words for it', not_same_as: '', things: 'smaller things it is made of' },
    relation: { verb: '', to: '', inverse: '', each: '', inverse_each: '' },
    states: { field: '', start: '', all: '', moves: '', final: 'nothing follows these' },
    move: { from: '', to: '', by: '', why: '', when: 'what has to be true' },
    part: { name: '', does: '', why: '', kind: '', icon: '', code: '', runs_on: '', sends: '', parts: '', lane: '', uses: 'a person uses this screen', seam: 'where it can be swapped without editing it, and for what' },
    message: { name: '', why: '', about: '', kind: '', show: '', shape: '', fields: '', via: 'what carries it: `queue`, `store`, or any word a place `carries`' },
    rule: { must: '', why: '', about: '', check: '', broken: '', test: '' },
    place: { name: '', does: '', why: '', kind: '', icon: '', code: '', parts: '', lane: '', carries: 'queue, store, email…', starts: 'parts it wakes up', watch: 'a risk worth knowing' },
    story: { name: '', icon: '', order: '', given: '', start: '', steps: '', ends: '', what_if: '', note: '', recorded: '', also: 'words to find it by' },
    step: { id: '', say: '', from: '', to: '', send: '', data: '', moves: '', now: '' },
    plan: { name: '', icon: '', areas: '', story: '', demo: '' },
  };
  const KEYS = Object.fromEntries(Object.entries(TYPES).map(([t, f]) => [t, [...Object.keys(f), 'draft']]));
  const RELATIONS = [
    ['area', 'owns', 'thing', true], ['area', 'owns', 'part', true], ['area', 'owns', 'message', true], ['area', 'owns', 'rule', true],
    ['part', 'holds', 'part', true], ['part', 'sends', 'message', true], ['part', 'runs on', 'place', true], ['place', 'holds', 'place', true],
    ['message', 'is about', 'thing', false], ['rule', 'is about', 'thing', false], ['thing', 'relates to', 'thing', true], ['thing', 'holds', 'thing', true],
    ['move', 'changes', 'thing', false], ['move', 'is made by', 'part', true], ['story', 'has', 'step', true], ['step', 'carries', 'message', false], ['step', 'makes', 'move', true],
  ].map(([from, verb, to, many]) => ({ from, verb, to, many }));

  // built-in kinds. `icon` and `look` are hints for a viewer; anything may extend one with `is`.
  const PART = { block: 'box', screen: 'app-window', job: 'cog', step: 'dot', source: 'radio', queue: 'list', store: 'database', files: 'folder', clock: 'calendar-clock', service: 'server', container: 'container', cloud: 'cloud', outside: 'building-2', person: 'user-round' };
  const MESSAGE = { data: 'braces', record: 'database', job: 'mail', file: 'file-text', money: 'banknote', click: 'mouse-pointer-click', signal: 'activity' };

  const fieldTable = () => ['| On | Fields |', '| --- | --- |', ...Object.entries(TYPES).map(([t, f]) => { const plain = Object.keys(f).filter(k => !f[k]), told = Object.keys(f).filter(k => f[k]); return `| ${t} | \`${plain.join(' ')}\`${told.map(k => `, \`${k}\` (${f[k]})`).join('')} |`; })].join('\n');
  const O = { TYPES, KEYS, RELATIONS, PART, MESSAGE, fieldTable }; root.ONTOLOGY = O; if (typeof module !== 'undefined') module.exports = O;
})(typeof window === 'undefined' ? globalThis : window);
