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

To come in this pull request.

## Left

- The shared Tiffin House day: it waits on the seam in [the design](../../specs/2026-12-13-dickansh-multiplayer-design.md), section 2, from the Tiffin game’s files.
- A friend sat at a table in the Tiffin House is drawn standing where they stood beside the chair, not seated.
- Voice outside the picture hall, and a TURN server for strict networks: the owner’s say (a cost).
- The link’s hardening (a relay of the owner’s, presence sealed, signatures checked): a decision for the whole site.
- Played only on the fake relays: one evening with friends on the public ones.
