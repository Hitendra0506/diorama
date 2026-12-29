# The map format, version 1 (draft)

Files are for agents. The canvas is for people. Both read the same map.

> **A system is things changing state, because parts pass messages, under rules.**

Everything below follows from that sentence. A story is one run of it. An area is who owns the words.

## What it is for

1. **Hold what code cannot say.** What an invoice is, which rule must never break, why a step exists. If code already says it, link to the code.
2. **Cost little to read.** An agent asks for one block and gets a few lines, not the whole map.
3. **Be checkable.** Every fact is either confirmed in the code, seen in a recording, or shown as only stated.
4. **Fit any system.** A website, a command line tool, a factory controller. Nothing in the core assumes the web.

## Five ideas

| Idea | Question it answers | Example |
| --- | --- | --- |
| **Area** | Which part of the business is this? | Billing |
| **Thing** | What do we keep track of? | Invoice |
| **Part** | What does the work? Parts hold parts, as deep as you like | Auto-pay |
| **Message** | What passes between parts, and which thing is it about? | Saved charge, about a Charge |
| **Story** | What happens, in order, with real-looking values? | Rent is paid automatically |

Three more hang off these: **rules** (what must hold), **places** (where parts run) and **plans** (what does not exist yet).

Things are the **ontology**. Every message carries a thing, every story moves things from state to state, and every rule is
about a thing. That is what lets one picture do the work of three: the parts, the machines they stand on, and the things
they change, with each thing showing its state as a story plays.

## The data model

A map is a graph. Areas own things, parts, messages and rules. Parts nest, run on places, and send messages to other parts.
Each message is about one thing. Things relate to each other and have states; a move is a change of state made by a part.
A story is a path over connections that exist, with sample values. A plan adds to the same graph before the code exists.

```
Area     1 ── n  Thing, Part, Message, Rule
Part     0 ── n  Part            (parts inside parts, any depth)
Part     n ── n  Place           (runs_on)
Connection    =  Part + Message + Part    (written as `sends`)
Message  n ── 1  Thing           (about)
Thing    0 ── n  Thing           (smaller things it is made of, any depth)
Thing    n ── n  Thing           (a relation, named in both directions)
Move     n ── 1  Thing           Move n ── n Part (by)
Rule     n ── 1  Thing
Story    1 ── n  Step            Step n ── 1 Connection, 0 ── n Move
```

**Worked out, never written:** how sure we are, which rules break, what a change touches, what nobody has explained yet,
and every interface.

**Interfaces.** The interface of an area, or of any part, is the set of messages that cross its edge, with their shapes. `diorama show billing`
lists what it takes in and gives out. A message that crosses an edge with no linked fields is reported as a question.

**A change** is the difference between two moments, sorted by part. An agent's session and a pull request are the same thing
here: what is different now, which rules guard it, and what it could affect. Only the sentence saying what is different
is written (`now`, or `diorama did`). Lines, functions, fields and messages are read from the code.

**What we left out, and why.** *Command*, *event* and *read model* are all messages; the direction and
the story tell them apart. Timeouts and retry counts go stale when copied, so link to them. Owners belong in CODEOWNERS.

## Files

```
.diorama/
  diorama.yaml        name, lanes, your own kinds, where the code is
  areas/billing.yaml  one area: its things, parts, messages and rules, together
  places.yaml         what runs where
  stories/*.yaml      one story each
  plans/*.yaml        work that is not built yet, in the same words as an area
  changes/*.yaml      what a pull request touched (made by a tool)
  talk/*.yaml         notes to agents, questions from them
  checked.yaml        which claims were checked, by whom, and what the code looked like then (made by a tool)
  pins.yaml           optional: nudge the automatic layout
```

One file per area keeps a question about billing inside one file. Split an area when its file gets long.
Nothing about position, size or colour belongs in an area file.

## Names

- An id is lower case with dashes. Its full name is `area/id`, such as `billing/invoice`.
- Inside an area, write the short id. Elsewhere, the short id works if only one area uses it. If two do, the checker asks for the full one.
- The same word may exist in two areas and mean two things. Keep both, and say so with `not_same_as`.
- Moving a part inside another never changes its id, so nothing that points at it breaks.

## An area

```yaml
area: billing
name: Billing
means: Works out what customers owe, and collects it.

things:
  charge:
    means: One attempt to take money from a card. Not a payment, which is money received.
    aka: [attempt]
    shape: app/models.py#ChargeAttempt     # fields, states and table are read from here
    relations:
      - {verb: collects, to: invoice, inverse: is collected by, each: one, inverse_each: many}
    states:
      field: status
      start: PENDING
      all: [PENDING, SUCCEEDED, FAILED]
      moves:
        - {to: PENDING, by: auto-pay}                      # no "from": this is where it is created
        - {from: PENDING, to: SUCCEEDED, by: charge-card}
        - {from: FAILED, to: PENDING, by: retry}

parts:
  retry:
    does: Tries a failed charge again
    why: Cards are often declined for a day and work the next
    runs_on: api
    code: app/billing.py#retry_charge*
    sends: {saved-charge: charge-card}                     # message: who gets it
    parts: {}                                              # parts inside parts

messages:
  saved-charge: {about: charge, kind: record, show: amount_cents, shape: app/models.py#ChargeAttempt}

rules:
  never-overcharge:
    must: Never charge more than is owed
    why: A customer may pay part of an invoice before we charge the card
    about: charge
    check: {message: saved-charge, total: amount_cents, at_most: owed_cents}
    broken: Charges {total} when only {limit} is owed
```

**Breaking it down.** Do not draw one big diagram of every table. Start from the words people use, and ask of each: what is it, what is
it made of, what does it store, who changes it, and when? Put a smaller thing inside a bigger one with `things` when it has no life of its
own, as an invoice line has none without its invoice. Use a relation when each can exist alone. A table is evidence for a thing, linked with
`shape`, and not a thing by itself: a join table is usually a relation.

**Three depths.** *Places* are the high-level design: what runs where, and what carries messages between them. *Parts* are the modules, as deep as
you like, and their interfaces are worked out. A *seam* is where a part can be swapped without editing it, such as a fake card reader in
tests. Write `seam` only when somebody chose it on purpose, and say what else fits there.

**Relations** are written once, on one side, with a name for each direction. The tool works out the other side.
`each` is how many of the far thing one of these has; `inverse_each` is the reverse.

**Why** is the one thing code almost never says, and in [one survey](https://ecs.wgtn.ac.nz/foswiki/pub/Events/PLATEAU/2010Program/plateau10-latoza-slides.pdf) of 179 developers the reasons behind code were
the largest group of hard questions. Any thing, part, message, move, rule or place can have a `why`: one sentence, or a link to the decision.
Leave it out rather than guess.

**Rules are not facts.** `must` says what should hold. Whether it does hold is worked out, never written down. Two checks exist:

- `{message, total, at_most}`: in every story, the total may not pass the given limit.
- `{message, only_from}`: only these parts may send this message. Checked against every connection.

A rule with neither can name its tests with `test:`. A rule with nothing is shown as not confirmed.

### Every field

| On | Fields |
| --- | --- |
| area | `area name means icon lane things parts messages rules`, `loose` (`true` draws its parts without a box) |
| thing | `name means why icon shape fields relations states not_same_as`, `aka` (other words for it), `things` (smaller things it is made of) |
| relation | `verb to inverse each inverse_each` |
| states | `field start all moves`, `final` (nothing follows these) |
| move | `from to by why`, `when` (what has to be true) |
| part | `name does why kind icon code runs_on sends parts lane`, `uses` (a person uses this screen), `seam` (where it can be swapped without editing it, and for what) |
| message | `name why about kind show shape fields`, `via` (what carries it: `queue`, `store`, or any word a place `carries`) |
| rule | `must why about check broken test` |
| place | `name does why kind icon code parts lane`, `carries` (queue, store, email…), `starts` (parts it wakes up), `watch` (a risk worth knowing) |
| story | `name icon order given start steps ends what_if note recorded`, `also` (words to find it by) |
| step | `id say from to send data moves now` |
| plan | `name icon areas story demo` |

Anything may also have `draft: true`.

## A story

```yaml
name: Staff retry a failed charge
given: {owed_cents: 50000}
start: {Still owed: $500}
steps:
  - id: save
    say: Retry sends the saved amount again
    from: retry
    to: charge-card
    send: saved-charge
    data: {attempt_id: 31, amount_cents: 50000}
    moves: {charge: PENDING}          # checked against the lifecycle above
    now: {Still owed: $500}           # what a person would say is true after this step
ends: {say: "Owed $500, charged $500", good: true}
```

A step may only use a message that really exists between those two parts. A what-if borrows the start of another story:
`what_if: {of: retry, same_until: save}`.

## Recordings

A recording is one line per message. Anything that can write a line can make one: a test, a log, a device, OpenTelemetry.

```json
{"who": "retry", "to": "charge-card", "what": "saved-charge", "data": {"amount_cents": 50000}}
```

`diorama learn run.jsonl --as retry` turns it into a story, and reports anything the map did not expect.
A message that was not recorded proves nothing: the run may simply not have reached it.

## A change

```yaml
name: PR 42
say: Auto-pay skips cancelled bills
why: Somebody who cancelled could have been charged
base: 4f1c2ab
head: 9e07d31
parts:
  auto-pay: {now: [Skips bills that were cancelled]}
before: {}            # for a story that plays differently now: what its steps used to say
```

`diorama change` fills in everything else.

## How sure are we?

Worked out each time, never typed in:

| Mark | Meaning |
| --- | --- |
| **Found in code** | The link opens, and the states and fields match |
| **Seen running** | Seen in a real run |
| **Not confirmed** | Somebody wrote it, and nothing has confirmed it |
| **Draft** | An agent wrote it (`draft: true`) and no person has agreed |
| **Wrong** | The code says otherwise |

**Is it still true?** Evidence goes out of date, so each claim also knows whether its code changed. Say which commit the map was
written from, with `as_of: '1a2b3c4d'` in `diorama.yaml` (a commit, always in quotes). From then on:

| State | Meaning |
| --- | --- |
| **Current** | Somebody checked it, and neither the words nor the code changed since |
| **Needs rechecking** | The code or the words changed since it was checked, or since `as_of` |
| **Never checked** | Nobody has checked it, and nothing is known to have changed |
| **Missing** | A link does not open |
| **Only stated** | There is no code behind it |

A part depends on its own links, or its parent's when it has none, or those of the parts inside it. A link to a folder means everything in it. A rule depends on its test and on the parts that send the
message it checks. A story depends on the parts it passes through, and a problem it found "may be fixed" once their code changes.
Blank lines and comment lines are not a change in Python and plain JavaScript; elsewhere every line counts. `diorama stale` lists what to recheck, and `diorama checked <name>` records that you
read the code and that one claim is right. An agent signs as itself, not as you.

**Gaps** are worked out too: a state nothing ever moves to, a message no story uses, a part with no code, a rule nothing
checks. They are questions for a person, not errors.

**The code asks back.** A reader looks for every place that really changes a state, such as `attempt.status = "FAILED"`,
and compares it with the map. Moves it finds are marked *found in code*. When that part's code only
mentions the state, the move is marked as *named there*, which is weaker. Movers the map does not know are listed as questions.
Today the reader understands Python (dataclasses, Pydantic, SQLAlchemy). Other languages get link checks only.

**Coverage** goes the other way. `diorama coverage` lists the endpoints, background jobs and pages in the code that no part
claims. Full coverage means nothing was forgotten. It does not mean every sentence on the map is right.

## Growing it

- **Your own kinds.** Say what they are based on, so an older viewer can still draw them:
  `kinds: {sensor: {is: source, icon: radio}}`. The built-in kinds of part are `block, screen, job, step, queue, store, files,
  clock, service, container, cloud, outside, person`. The built-in kinds of message are `data, record, job, file, money, click, signal`.
- **Your own fields.** Any key starting with `x-` is kept and never read.
- **Your own columns.** `lanes` says what the map's columns are, from left to right.
- **Anything else unknown is an error**, with a suggestion. [One small study](https://arxiv.org/abs/2604.13108) found that YAML hid half of the mistakes planted in it.
- Within version 1, fields are only ever added. A retired name is never used again.

## What we took, and from whom

| From | Idea |
| --- | --- |
| C4, Structurizr | One model, many views. Story steps point at real connections |
| LikeC4 | Your own kinds, unlimited nesting |
| Ilograph | The same block under a different parent in each view |
| FINOS CALM | "Runs on" is a link, never the parent |
| AsyncAPI | Define a message once. Always name sender and receiver |
| Palantir Ontology | A relation has a name on each side. Actions move things between states |
| Context Mapper, domain-driven design | Areas own their words |
| SKOS | One proper name, plus the other words people use |
| SHACL | A rule carries its own message for when it breaks |
| Birdview, Archify | Evidence kept apart from claims |
| OpenAPI | `x-` fields |

## What we do not claim

There is good evidence that written-down meaning helps agents answer questions about data. We found **no** controlled test
showing that it helps them write code, and [one study](https://arxiv.org/abs/2602.11988) found that general overviews did not help and cost over 20% more. So the map hands out
small, specific facts at the moment they matter, and whether that helps is something to measure.
