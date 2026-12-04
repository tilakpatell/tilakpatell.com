// Hogwarts' face for a duel between players (docs/superpowers/specs/
// 2026-12-03-hogwarts-spellbook-and-duels-design.md §2): the duelling club's
// rules, lent to the site's duel pack (universe/online/expansions/duel/), so
// the club and a duel between two students are one set of rules. Pure.

export { BASE, NEUTRAL, artOf, backfires, cast as castArt, lands, modsOf, reach, side, why } from '../rules/arts';
export { DUEL } from '../rules/duel';
export { CARRY, foundById } from '../rules/grimoire';
