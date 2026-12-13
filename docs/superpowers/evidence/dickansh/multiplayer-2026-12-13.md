# Dickansh’s world together: the numbers (2026-12-13)

Presence inside the Tiffin House and the picture hall’s quiz, “Who knows him best?” ([the design](../../specs/2026-12-13-dickansh-multiplayer-design.md)). Measured on the repository’s fake relays (`scripts/lib/fake-relays.mjs`) in headless Chromium, software GL; never on the public relays.

## How it was measured

```
node scripts/dickansh-together.mjs            # the quiz: four browsers, the host leaving mid-game, then alone
node scripts/dickansh-together.mjs --tiffin   # and two friends in the Tiffin House, one at a station
npx vitest run src/components/dickansh/quiz   # the rules, the table and the link, in Node
```

The pictures go to `lab/dickansh-together/` and are remade by the script, not committed.

## The numbers

The quiz, four browsers (2026-12-13, the tenth run, `main` at `362e977f` merged): Asha by mouse, Bo a tablet by touch (744 × 1133), Cy with a controller (emulated: a standard pad whose buttons the check holds until the page has read them), Dee joining late. Every page draws the world at `low` in software GL, four at once, so a page can stand still for seconds; the times below are mostly that, and are the worst a real device would meet.

| what | measured |
| --- | --- |
| the lobby | one table, Asha hosting; Bo ready by a tap, Cy by the controller’s A |
| the start, from the host’s screen to the others’ | 4.4 s, 4.6 s |
| an answer, from the friend’s own screen to the host’s value | 0.2, 0.8, 2.4 s |
| and back to the friend’s screen | 0.3, 4.0, 7.7 s |
| a late joiner | Dee, at question 4, from nought |
| the host leaving (a closed browser: no goodbye) to a friend holding the table | 9.3 s (eight seconds of quiet, then the next beat) |
| the board at the end | the same in all three, the host who left greyed |
| a set word, with every canvas hidden, to the others’ screens | 0.3 to 2.2 s (the world still drew 143 to 183 frames meanwhile: hiding the canvas doesn’t stop it) |
| a set word on the link alone, between pages not drawing (the seventh run’s quiet moments) | 6 to 18 ms |
| words sent by a friend who doesn’t host | 154 to 161 over the run (about 0.6 a second), 65 bytes each sealed |
| words sent by the host | about 1.2 a second (a value whole each second and on every change), 838 bytes each sealed |
| bundles on the relays carrying the quiz | 2,860 over the run, 578 characters on average, 2,019 at most (under 16,000) |
| alone again | a game of one’s own, nothing sent, the best kept as `tp-dickansh-quiz` |

The rules, the table and the link in Node: 48 tests (`quiz.test.js`, `quiztable.test.js`, `quizlink.test.js`), among them the messages’ shapes and size (a value with eight at the table under 1,600 characters, under 2,200 sealed), the host hand-over, a late joiner, duplicates and old answers dropped, two tables made one, a host only stalled keeping the table, and junk dropped. The points: `proofs/Proofs/Quiz.lean`, `lake build` clean.

What the browser runs found, each fixed in this pull request: a heartbeat with nothing changed didn’t count as hearing the host, so a friend took the table every four seconds; two hosts of one table (one only stalled) each kept their own value, and friends followed whichever counted higher, so the board split; the card drove the controller itself as well as the site’s pad navigation, so A pressed twice (Ready on and straight off), and B pressed as a question’s time ran out left the table.

## Left

- The shared Tiffin House day: it waits on the seam in [the design](../../specs/2026-12-13-dickansh-multiplayer-design.md), section 2, from the Tiffin game’s files.
- A friend sat at a table in the Tiffin House is drawn standing where they stood beside the chair, not seated.
- Voice outside the picture hall, and a TURN server for strict networks: the owner’s say (a cost).
- The link’s hardening (a relay of the owner’s, presence sealed, signatures checked): a decision for the whole site.
- Played only on the fake relays: one evening with friends on the public ones.
- Touch and the controller were checked on an emulated tablet (744 × 1133) and an emulated standard pad; a real tablet and a real pad want a game each.
- The times above are software GL’s, four pages drawing at once; read them again on real chips, where the link alone took milliseconds.
