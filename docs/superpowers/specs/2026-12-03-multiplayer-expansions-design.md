# Multiplayer expansions

## What’s wanted

The owner asked for the multiplayer of the whole site and the galaxy to be
designed again and made better, with “expansions”, and for those to fit the
GUI easily. Asked what an expansion is, the owner chose both readings: a
plug-in pack (a self-contained thing to do together, declared in one place,
that shows up in the GUI by itself) and reach (the worlds with nobody else in
them get the others). The first four packs, all chosen: a scavenger hunt, tag,
a ready check with votes, and pings. The spec comes first, then the build, in
one session.

Said by the owner: the scope above, the four packs, spec then build.
Assumed here: nothing new on the wire may need a server (the site is static,
`docs/stack/multiplayer-nostr.md`); nothing free-form goes out in public (the
party’s chat stays the only free text, sealed); a visitor on an older build
must not be broken by a newer one’s words.

## What it rests on

`docs/superpowers/specs/2026-10-05-multiplayer-across-worlds-design.md` and
`2026-10-19-party-and-quick-chat-design.md`. Everyone online is in one room
(`universe/online/client.js`, `universe-v2`) held above the pages, signed with
the visit’s one key, so a pilot’s id is the same in every world’s room. A
pilot’s hello names where they are (`w`, `where.js`) and is said again at once
when that changes. A party is up to eight by invite, with a leader. Each
walkable world has a room of its own for where people stand
(`towns/travellers.js`, through `useTravellers`).

## What is wrong today

1. **Every shared thing is wired by hand.** The siege, the war, a battle’s
   objectives, Summon and quick chat each added an action to `client.js` or
   `partyLink.js`, a row to `RATES`, a reader, an event type, a field in
   `useOnline` and markup in a dialog. A new one costs six files before it
   does anything, so few get made.
2. **Nothing to do together but be there.** Outside the map’s dogfights and
   the two co-op games, the others are ghosts: you can see, ally, chat and
   summon, and that is all.
3. **The GUI has no place for more.** The party’s dialog has three fixed
   tabs; a world’s players chip says a count; a notice top centre knows two
   calls (a summons, the leader moving).
4. **Two worlds have nobody in them.** Hogwarts and the Road were built after
   the ghosts and never got them.

## Success

- A new thing to do together is one folder: a tested `rules.js`, a manifest,
  and a panel. It names no file outside its folder but the registry’s list.
- The four packs work between two browsers anywhere on the site: started from
  the party’s dialog or ⌘K, seen in every world’s players chip, answered from
  a notice.
- An older build hears nothing new and breaks nowhere; a stranger with a
  client of their own can’t start, win or end anything they have no right to.
- Hogwarts and the Road have the others in them (the second pull request).

## The design

### An expansion

An expansion is a plain object (`defineExpansion` checks it and freezes it):

```
{ id          two to eight lower-case letters; the wire’s namespace is `x-<id>`
  name, blurb what the Play tab calls it, and one sentence under that
  scope       whose words it hears: 'party' (the mates of your party, here),
              'mates' (those and your allies), 'place' (anyone whose hello
              names the place yours does) or 'room' (anyone)
  rate        [a second, at most at once]: what one pilot may send of it
  actions     the names `act` takes ('start', 'answer', …)
  init()      → state
  read(data)  → a message, checked and clamped, or null
  step(state, event, ctx) → { state, send, feed }
  view(state, ctx) → { active, chip, call, labels, … } }
```

`step` is pure and is the whole of a pack’s rules. An event is one of:
`{ type: 'act', name, args }` (you pressed something), `{ type: 'msg', msg,
from }` (a pilot’s word, already let in), `{ type: 'tick' }` (a second on),
`{ type: 'peer', id }` (a hello read: someone came, moved or changed party),
`{ type: 'gone', id }` and `{ type: 'self' }` (your own place or party
changed). `ctx` is what it may know: `now`, `me` ({ id, name, where }),
`peers` (the pilots here: { id, name, where, mate, ally }), `party` (the
link’s snapshot, or null), `rand`, and `near(id)` (metres to a pilot in the
world you’re both walking, or null where no world says). It answers with the
next state (the same object for no change), what to send (`{ data, to }`,
`to` for one pilot) and lines for the feed. Nothing else: no timers, no DOM,
no network, so every rule is tested in Node.

`view` is what the GUI may show, as plain values: whether it’s `active`, a
`chip` (a few words for a world’s players chip: “Hunt 2/5”), a `call` (a
notice top centre: `{ key, text, acts: [{ name, args, label, primary }] }`),
`labels` (a line over a pilot wherever they’re drawn: `{ [id]: text }`), and
whatever its own panel reads.

### The registry (`online/expansions/registry.js`)

One list, `EXPANSIONS`, in the order the Play tab shows them. Adding a pack
is adding its manifest to the list; nothing else names it. `byId(id)`.
`registry.test.js` holds every manifest to the shape above, to an id no
other has, and to a `read` that turns junk away.

### The link (`online/expansions/link.js`)

`createExpansionLink({ self, peers, party, feed, emit, now, rand, list })`,
made by `client.js` beside the party’s link and given the room the same way
(`wire({ action, admit })`). For each pack it makes the action `x-<id>` and
does once what each hand-wired feature did for itself:

- **Let in or not.** `admit('x', id)` first (known, not blocked, and within
  `RATES.x`, the whole of a pilot’s expansion traffic), then the pack’s own
  limiter at its `rate`, then `read`, then the scope: a `party` word only
  from a mate whose hello names your party, a `mates` word only from
  `isMate`, a `place` word only from someone whose hello names where you are.
  What fails any of these never reaches `step`.
- **Step and carry out.** The event goes to `step`; a new state is kept, its
  `send` goes out (within your own allowance of the same `rate`), its `feed`
  is said, and `{ type: 'x' }` is emitted so the page reads `snapshot()`.
- **Tell it of the world.** The client’s second-by-second timer is `tick()`;
  a hello read is `peer(id)`; a pilot gone is `gone(id)`; your own profile or
  party changing is `self()`.
- **Sensors.** A world that knows where people stand hands in
  `sense({ near(id) })` and gets back the way to take it out; `ctx.near`
  asks the one in place. `poke(id)` steps one pack now, for a world that
  wants a pack to look more often than once a second.
- **Labels.** `labelOf(id)` is the line a pack has over a pilot now; the
  client’s `quip(id)` gives a quick-chat line while one shows and this
  otherwise, so everything that draws a quip (the map’s tags, the galaxy’s,
  the page pointers, every world’s ghosts, the crews on foot, the planet
  flight) draws a label with no change of its own.

The client’s face for it is `client.x`: `{ snapshot() → [{ id, name, blurb,
scope, view }], act(id, name, …args) → whether it was taken, sense, poke }`.
`useOnline` keeps the snapshot as `online.x` and offers `online.xAct`.

A pack’s state lives in the link and goes with it: nothing is stored, as
nothing else in the room is. One who comes late is caught up by the pack’s
own beacon (below), not by the link.

### Places (`online/expansions/places.js`)

The places a pack may name over the wire: the universe’s core pages and
worlds and their inner pages (`universes.js`), Middle-earth’s chapters, and
the galaxy’s map. `PLACES` (where-keys), `isPlace(where)`,
`placeTitle(where)` (its name to head a row) and `pickPlaces(n, rand, not)`.
A place that isn’t on the list is never read from the wire, so a pack can
only send the party somewhere the site has. Each has a name no other has: of
pages that share one, the first on the map stands for them all, so a list
never says the same name twice.

### The four packs

Each is `online/expansions/<id>/` with `rules.js` (and its test), `index.js`
(the manifest) and `Panel.jsx`.

**Scavenger hunt** (`hunt`, party). The leader starts one of 3, 5 or 8
places, drawn by `pickPlaces`. `go { p, n, w: [places], s }`: the party,
the hunt’s id (a random number, so a hunt that has ended is known by it),
the places and the seconds till it starts (5). A hunt runs ten minutes at
most. A find is never claimed over the wire: everyone watching reads it from
where a member’s own signed hello says they are, once the hunt is on, so
nobody finds a place they aren’t in and there is no message to forge. The
first to find them all wins; at time, whoever found most, then whoever found
their last soonest. The leader says a beacon every five seconds, `st { p, n,
w, a: seconds since it started, f: each member’s found bits }`, which catches
up a late arrival and anyone a relay let down (finds are taken as a union: a
find is never unsaid), and `end { p, n, r: [[pilot, how many found], …], x }`
when it’s over or stopped (`x`), so the whole party reads one result; a mate
who hears none fifteen seconds past the end works it out. A new leader (the
party’s own succession) carries the beacon on. Chip: “Hunt 2/5”. Call at the
start: “Alpha started a scavenger hunt: 5 places · Open”. The panel lists
the places, yours ticked, each with Go, and the scoreboard.

**Tag** (`tag`, place). In a world you walk with someone else in it, Play
tag makes you it: `it { n }` (the game’s number). While you’re it, the world’s
sensor says who is within 2.5 m; the nearest is sent `tag { n, to }`. Being
tagged is yours to admit: if the tagger is who you hold as it and, by your
own measure, within 4 m (or the world can’t say), you answer `it { n + 1 }`,
and everyone who saw that tag believes you. The two words come from two
pilots and can cross on the way, so an `it` that arrives before its `tag` is
kept three seconds and believed when the tag follows; and one from a new
pilot is believed once whoever you held as it has been quiet seven seconds
(the tag was lost on the way). So no one can be made it by a claim, and no
one can take it who wasn’t tagged. No tag-backs for three seconds. Whoever
is it says `it` again every five seconds as the beacon, and may end the game
(`end { n }`); no beacon for fifteen, or it leaving the place, ends it for
everyone there too. Label: “It” over them. Chip: “You’re it” or “Bravo is
it”.

**Ready check and votes** (`ready`, party). The leader asks `ask { p, n, k:
'ready' }` or a vote on where to go next, `ask { p, n, k: 'vote', w: [two to
four places] }`. Each mate answers once, `ans { n, a }` (ready or not; or a
place’s index), from the notice or the panel. It closes when everyone here
has answered or after thirty seconds, and the leader says how it came out
(`res { n, r }`), so the party reads one result; a vote is won by the most
votes, the earlier place on a tie. Call: “Alpha asks: ready? · Ready · Not yet”, then
“Everyone’s ready” or “The party chose Bree · Go”.

**Pings** (`ping`, mates). Anyone to their allies and party: `ping { k }`,
one of three set calls (Look here, Meet here, Need a hand), at most one
every five seconds; where the pinger is isn’t said but read from their own
signed hello. A mate elsewhere gets the call “Alpha:
meet here · Bree · Go” (Go is the roster’s: the page, and after them where
you fly); everyone who draws the pinger sees the call over them for twenty
seconds.

### The GUI

- **The Play tab** (`online/expansions/PlayTab.jsx`), a fourth tab in the
  party’s dialog (`WORDS.play`), reached by `openParty({ tab: 'play' })`.
  One card a pack: its name, its blurb, and either its panel or the one line
  saying what it needs (“Start a party to play”, “Only the leader starts
  one”, “Only in a world you’re walking with someone”). Offline it’s the
  dialog’s way online, as the other tabs are. Panels load with the tab.
- **Calls.** `PartyHost` already keeps a live region top centre for a
  summons. A pack’s `call` shows there too, one for each pack with something
  to say (a mate’s ping isn’t kept back behind how the last hunt came out), a
  summons first;
  its buttons are `xAct` calls, and “Go” and “Open” are the host’s own (to a
  place; to the Play tab).
- **The players chip.** `src/lib/playNote.js` is a small store (`setPlayNote`,
  `usePlayNote`): `OnlineProvider` writes the first active pack’s `chip` into
  it and `runtime/hud/PlayersChip.jsx` adds it after the count (“2 others here
  · You’re it”). Every world’s chip gains it with no change to the world; the
  runtime still imports nothing from `src/components`.
- **The online corner** says the same chip beside Party.
- **⌘K.** One entry a pack, made from the registry’s names (“Play: Scavenger
  hunt”), opening the Play tab.
- **Tag’s sensor** is `useTravellers`: it hands the link `near(id)` from its
  own room’s rows and your last step, and pokes the pack four times a second
  while a game is on. Every world that uses it plays tag with no change.

### The wire, and older builds

A room drops an action it has no handler for, so a build without expansions
hears none of this. `RATES` gains `x: [6, 12]`. Every message is ids,
numbers and places from the list: nothing free-form. A party pack’s words
are addressed, not sealed, as a summons is: who is hunting and where the
places are can be read by anyone who can read the room.

### Reach (the second pull request)

Hogwarts and the Road get the others as every world has them: the page
holds the room (`useTravellers`) and hands it to the runtime module through
its `online()`, as the Death Star’s inside does. At Hogwarts the grounds are
one area and each room another (`hogwarts/rules/online.js`, drawn by
`play/others.js`); on the Road a stage is an area and a rider’s place the
metres along it, on the verge beside the company (`road/riders.rules.js`,
drawn by `road/riders.js`). Both draw with the node renderer’s ghost
(`ghostsOf.js`, `ghostNodes.js`) and a figure of a mesh or two, and keep to
the nearest few. Each gets the chip, in its Menu. Battlefront stays out: it
is `bf2-web`’s engine, not the site’s.

## Not in scope

- A pack’s state kept over a reload, or scores kept anywhere.
- Moving the siege, the war and the battles onto the registry: they work,
  and a move changes no behaviour (a repair for a later run).
- Tag where people fly (the map, the galaxy, the planet flight).
- Voice, video, or free text outside the party’s chat.

## Testing

- `registry.test.js`: every manifest’s shape; unique ids; junk read as null.
- `link.test.js`: the gates in order (unknown, blocked, over the rate, bad
  shape, wrong scope: none reach `step`); `send` goes out and is limited;
  `labelOf`, `sense`, `poke`; nothing after `dispose()`.
- Each `rules.test.js`: the pack’s rules as written above, and each lie it
  must turn away (a find by someone who isn’t there, an `it` from someone never
  tagged, an `ask` or `end` from a member who doesn’t lead, a second answer).
- `sim.test.js`: three clients’ links on one bus play each pack through.
- `places.test.js`: every place is one `cleanWhere` takes and `placeName`
  names; `pickPlaces` gives distinct places and leaves out `not`.
- `panels.test.jsx`: the Play tab’s cards, each pack’s panel drawn from views
  its rules really make and pressed, and the notices. `PartyDialog.test.jsx`
  gains the fourth tab, `PartyHost.test.jsx` the notices’ acts.
- `PlayersChip` and `playNote`: the note after the count, none without one.
- By hand and by `scripts/online-check.mjs` on the real relays (the steward
  runs it; CI doesn’t): two browsers in a party start a hunt and a ready
  check; two in Bree play tag.
