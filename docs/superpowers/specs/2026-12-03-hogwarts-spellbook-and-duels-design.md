# Hogwarts: the spellbook, the dark spells and duels between players

## What’s wanted

The owner, in their words: “Make it so we can have duels against other
players and we can collect dark spells and stuff”, and then: “Work with the
other sessions to put it in the gui for achievements and unlocks etc”. So
three things: spells to find and keep (dark ones above all, and something for
a player who doesn’t want those); a duel between two real players who are
both in the world; and both of those in the site’s own achievements and
unlocks and in the menu the world already wears, not only in a panel of
their own.

Said by the owner: the above. Assumed here: no server (the site is static,
`docs/stack/multiplayer-nostr.md`), so nobody is trusted; nothing is added to
the first download; the spells, their looks, their sounds and the duel are
this world’s own, copied from no film or game.

## What it rests on

`2026-10-21-hogwarts-world-design.md` (§4.5 the wand, §4.7 the duelling club,
§4.9 the cards), `2026-12-03-multiplayer-expansions-design.md` (packs), and in
code: `rules/spells.js` (the wheel’s nine), `rules/duel.js` (the club’s rounds
against Malfoy), `rules/cards.js` and `play/cards.js` (twenty things hidden in
rooms, a spot each with E to take it), `play/school.js` (the one save,
`tp-hogwarts`, and the `tell('achievement')` path to `useAchievements`).

## Two pull requests

1. **The spellbook and collecting** (this spec’s first half).
2. **Duels between players** (the second half), from main once the first is in.

## 1. The spellbook and collecting

### The spells (`rules/grimoire.js`)

Ten spells to find, none taught. Seven are dark; three are rarer school
spells, so someone who won’t touch the dark ones still has things to find.
Each is a row in the same shape as `rules/spells.js`’s (`id`, `word`,
`colour`, `move`, `icon`, `cooldown`, `bolt`), with what it does in a duel
(`duel`), its price (`price`), where it hides (`where`), what you read when
you find it (`page`) and how it looks and sounds (`look`, `sound`, read by
`play/wandfx.js` and `play/spellSounds.js`). `spellById` knows them, so the
wand can flourish them like any other.

| spell | in a duel | its price | where it hides |
| --- | --- | --- | --- |
| Spinacorda | a barbed bolt: a shield it meets breaks (no throw-back, their Protego cools 4 s) | 10 house points a cast | the chained book in the Restricted Section, opened after curfew |
| Nocticula | a bolt with no light: drawn only in its last two metres, so it can’t be read | only after dark (20:00–05:00); by day a grey puff and the cooldown spent | the forest’s edge after dark, with Lumos lit |
| Fulgur Atrum | the fastest bolt there is (30 m/s) | one cast in four goes off in your hand: you lose the round | the Shrieking Shack |
| Vinculum | slow and wide; it doesn’t take the round, it binds: no spell at all for 2.5 s | it leaves you open: your own Protego cools 3 s | the passage under the Willow |
| Mutesco | it hushes: every bolt they have cools 4 s (Protego still answers) | once a duel | the Room of Requirement |
| Larvaris | a false Stupefy, drawn as one to them: harmless if it lands | thrown back on the beat it turns real, at you | the Potions dungeon |
| Contraria | a brass ward for 2 s: every bolt that reaches you goes back, shield or not | 20 house points, and no casting while it’s up | behind a portrait on the Grand Staircase |
| Finite (school) | frees you at once of a bind or a hush | none (cooldown 5 s) | the Ravenclaw common room, past the eagle’s riddle |
| Murus (school) | a flat wall for 2 s that nothing breaks, Spinacorda included; it never throws back | a slow wall (cooldown 6 s) | the Owlery |
| Celeritas (school) | three seconds of every cooldown at twice the pace | cooldown 12 s | the stone circle at dusk (18:00–21:00) |

The prices make the choice interesting: points (Spinacorda, Contraria),
the hour (Nocticula), chance (Fulgur Atrum), exposure (Vinculum), scarcity
(Mutesco), being read (Larvaris).

### Finding one (`play/grimoire.js`)

A room’s spell is laid the way a card is (`play/cards.js`): a loose page in
the air by the place its row names, turning slowly with a faint glow of the
spell’s colour, “E Read · A loose page”. Two are found by being somewhere:
the forest’s edge after dark with your wand lit, the stone circle at dusk.
One is found by an event the room already tells: the Restricted Section’s
chained book opened after curfew (`'restricted' { opened, night }`).

The moment is small and not a pop-up: the page’s line said in the bubble
the room’s people speak in (“A whisper”), the spell’s own sound, and the
wand’s light turning the spell’s colour for a few seconds. The toast says
only “A new spell in your spellbook: Vinculum.”

Kept in `tp-hogwarts` beside the term’s keys: `grimoire: { found, carry,
light, finish }` and `duels: { club: { won, lost } }` (the second pull request
adds `players`). A key it doesn’t know is kept as it was.

### Using one

In a duel the keys 1, 2 and 3 cast the spells you carry (the spellbook picks
up to three; the first three found until you pick). The duelling club takes
them now: `rules/duel.js`’s rounds learn the found spells’ effects from one
place (`rules/arts.js`), and Malfoy reads what he can (he can’t see
Nocticula, he shields a Larvaris as he would a Stupefy, a bind stops his
wand). Outside a duel a found spell is a flourish and nothing else: none of
them is for the corridors.

### The spellbook (`hud/Spellbook.jsx`, lazy)

From the world’s Menu, “The spellbook”, drawn as the Chocolate Frog binder
is (the parchment, its own close and Esc). Three tabs:

- **Spells**: the wheel’s nine, then the found ones grouped (school spells,
  dark spells), each with what it does in a duel, its price, and where it
  was found; a spell still to find is an empty line with its hint. Carry or
  put down (three at most).
- **Duels**: the duelling club’s record (and, with the second pull request,
  the record against players).
- **Unlocks**: what this world’s achievements open, each locked one with how
  to earn it; the open ones to pick (the wand’s light, its finish).

### Achievements and unlocks

In the site’s `ACHIEVEMENTS` (`src/components/Achievements.jsx`), fired
through `tell('achievement')`, so they show in the site’s toast and its list:

| id | name | earned by |
| --- | --- | --- |
| `hp-dark` | Forbidden reading | the first dark spell found |
| `hp-dark-all` | The whole shelf | all seven dark spells found |
| `hp-spells-all` | A full spellbook | all ten found, the light and the dark |
| `hp-club-dark` | Fighting dirty | the duelling club won with a found spell landing the last round |

What they open (`rules/unlocks.js`, pure, each with its hint):

- `hp-dark` → the wand’s light “Nightshade” (Lumos and the tip in violet).
- `hp-dark-all` → the ship paint “Nocturne” in the shipyard (`universe/paint.js`,
  the way the other worlds’ paints are earned), with its hint there.
- `hp-spells-all` → the wand finish “Silvered”.
- `hp-club-dark` → the wand’s light “Ember”.

The second pull request adds the player duels’ achievements and the title
over you.

## 2. Duels between players

### Where it lives

A new pack, `duel`, in `universe/online/expansions/duel/` (scope `place`:
only someone whose hello names the place you are in is heard), drawn by the
Hogwarts world. The pack’s rules are the duel’s pure rules: the rounds and the
spells’ effects come from `hogwarts/shared/duel.js` (a re-export of
`rules/duel.js`’s shared parts and `rules/arts.js`), so the club and a duel
between players are one set of rules and the universe imports Hogwarts only
through its `shared/` face.

### The wire

- `ask { n, w? }`: a challenge to one pilot within 12 m (`ctx.near`), `n` a
  duel id. Nothing happens to anyone who hasn’t answered `yes`.
- `yes { n, k: [carried] }` / `no { n }`: the answer; the challenger’s `go {
  n, s: seed, k, night }` starts it three seconds on.
- `c { n, i, s: spell, t }`: a cast, the i-th, at duel time t.
- `hit { n, r, s }`: “your spell landed on me in round r”: being hit is yours
  to admit, never anyone’s to claim, as tag has it.
- `bye { n }`: out of it.

### No one is trusted

Each browser runs both sides of the duel from the same seed and checks every
cast it reads: a spell the caster carries or the wheel’s three, its cooldown
by the shared rules, the order (`i` one past the last), the time (not before
the last, not more than the lag window ahead of now), the rate. A cast that
fails is dropped; a duellist whose casts keep failing is out of it. Being hit
is the target’s to say, so a cheat can at worst refuse to lose (and be
blocked); they can never make you lose, change your save, your points or
anything outside the duel. A duellist not heard from for fifteen seconds has
left: no result.

### What’s seen

The duel’s line runs between the two where they stood (or the duelling
stage, if you’re by it); each side draws both duellists’ bolts in the colours
and looks of the first half. Spectators: not this time (what `play/others.js`
sends is where people stand, not what they cast), said so in the PR.

### Achievements and unlocks (second half)

`hp-duel` (first duel won against a player) → the title “Duellist” over you
to other players; `hp-duel-streak` (three in a row) → “Champion”;
`hp-duel-clean` (won without a dark spell) → the wand’s light “Dawn”;
`hp-duel-unbroken` (won with your shield never broken and never hit) → the
wand finish “Ironwood”.

## Not in scope

Touch controls for carried spells in a duel (the wheel stays the club’s
three); spectators; new models, voices or clips (none needed: everything here
is built from the wand’s existing parts).

## Testing

Every rule pure and tested beside its file: the table and finding
(`rules/grimoire.test.js`), the duel’s effects (`rules/arts.test.js`,
`rules/duel.test.js`), the unlocks, the save’s keys. The second half adds a
two-sided simulated duel with a liar, a lagger, a duplicator and a leaver
(`expansions/duel/sim.test.js`). Pictures: the spellbook, a find, a duel from
both sides, in `docs/superpowers/evidence/hogwarts/`.
