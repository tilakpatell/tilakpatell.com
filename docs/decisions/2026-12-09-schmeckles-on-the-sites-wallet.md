# Schmeckles are built on the site’s wallet now, behind one adapter

## Context

The Rick and Morty adventure’s last phase, P13 (Schmeckles to earn and spend: episode pay, perks, coordinates and tints at a counter), was designed on 2026-10-19 to fit “the owner’s currency”, then being built on a branch of the owner’s, or wait for it (`docs/superpowers/specs/2026-10-19-rm-adventure-design.md`). Seven weeks on, that currency is not on `main`, and P13 has waited the whole time (the worlds’ hand-off). Meanwhile the site’s one wallet, `src/components/universe/economy.js` (`tp-pilot`: credits, xp, levels, a `rickmorty` side in `SIDE_RATES`), is on `main`, and the Rick and Morty worlds already pay into it through `useEarn`. Credits earned in C-137 can be spent only in the universe’s hangar.

Two ways were weighed:

- **Keep waiting.** Nothing is lost, but the worlds keep no economy of their own, the games’ `perks` stay unread, and the lane for what comes after the story (R5 of `docs/superpowers/specs/2026-12-09-rm-feel-and-depth-design.md`) would have only curios and Encore to give.
- **Build on the wallet, behind one adapter.** `adventure/purse.js` is the only file that reads or writes the wallet; everything else asks the purse.

## Decision

The owner, asked on 2026-12-09, chose the second: Schmeckles are built now on the site’s wallet, behind `adventure/purse.js`, by lane R5. Schmeckles are the wallet’s credits as the Rick and Morty worlds show them, not a second balance; `pay.js` decides what pays and `perks.js` what is bought, both pure and tested, their rates proved in Lean.

## Consequences

- One balance for the whole site: what is earned in C-137 can be spent at Rick’s bench or in the hangar.
- When the owner’s own currency lands, only `purse.js` changes, and its tests say whether the rest still holds.
- `economy.js`’s Rick and Morty keys are R5’s to change while the lane runs; other lanes ask.

## Revisit when

- The owner’s currency reaches `main`: the purse moves onto it.
- The Rick and Morty worlds need a balance apart from the hangar’s (a sink only they can spend).
