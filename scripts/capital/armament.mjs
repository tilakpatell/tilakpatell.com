// The capital ships' guns, counted: for every capital and frigate kind the site draws, and each of the three
// fights that arm one, how many guns of each kind the rules fire, how many are drawn as a model at a mount,
// which file at what size, and whether a drawn gun turns, lifts, fires from its own muzzle and goes dark
// when knocked out. Read from the site's own tables, nothing drawn: the count a later change is held to.
// Printed by scripts/capital-armament.mjs; held by ./armament.test.mjs.
//
// The three fights, each with its own rules:
//   tour   the Star Destroyer flown from her stations (src/runtime/imperial/capital/): her batteries,
//          destroyerGuns.js's destroyerBatteries (heavy, ion and point-defence, lib/capital/batteries.js's KINDS)
//   foe    the ships she fights there and on the map's roam (damageRules.js): each fires heavy bolts from
//          its own guns in turn (galaxy/capitalHardpoints.js's gunsOf), or from its middle with none
//   map    the universe map's battles (universe/battleCapitals.js): each turret of universe/wars.js's TURRETS
//          fires turbolasers at capital ships and flak at fighters
//
//   SHIPS                 the kinds counted: src/data/hulls.js's capital and frigate rows, and wars.js's Executor
//   armament(src) → [row] one row a ship, fight and battery kind:
//     { ship, fight, battery, rules, drawn, file, metres, turns, lifts, muzzle, dark, looked, code }
//     rules: how many fire; drawn: how many of them stand as a model at their mount; file: what is drawn;
//     metres: its size on the ruler; turns, lifts: it turns to its target and lifts its barrels;
//     muzzle: its bolt leaves the barrel's mouth, not the mount's foot or the plating; dark: drawn as
//     out once the rules knock it out; looked: its place on the plating seen on a graphics card;
//     code: the ship has no model of its own (hulls.js's `code: true`)
//   gapsOf(rows) → [{ key, ship, fight, battery, what, missing, weight }] worst first
//     what: 'undrawn' (fires from no drawn gun), 'muzzle', 'lift', 'dark', 'kind' (a drawn gun of one
//     kind fired by the rules as another), 'looked'; weight ranks them: an undrawn gun first, by the
//     ship's length and how many are missing
//   UNDRAWN_ALLOWED       today's 'undrawn' gaps by key: the list may only shrink (./armament.test.mjs)

export const FIGHTS = Object.freeze(['tour', 'foe', 'map']);
const WHAT = Object.freeze({ undrawn: 100, kind: 40, muzzle: 20, lift: 10, dark: 10, looked: 1 });

// What a drawn gun does, by where it comes from (each line read from the code that draws it):
//   house: lib/three/destroyerTurrets.js mounts it, turretsAim.js turns, lifts, recoils and fires it from each
//     of its eight mouths in turn; nothing darkens it when its battery is knocked out (the rules' systems)
//   own: capitalFoes.js's splitTurrets cuts the model's own turret into pieces that turn; there are no
//     barrels to lift, the bolt leaves gunAt (the mount's foot), fightDraw.js darkens it when out
//   kit: capitalFoes.js's kitTurrets stands the gun kit's file; fightDraw.js turns its `Turret` and lifts
//     its `Barrels`; the bolt leaves gunAt (the mount's foot); darkened when out
const DOES = Object.freeze({
  house: Object.freeze({ turns: true, lifts: true, muzzle: true, dark: true }),
  own: Object.freeze({ turns: true, lifts: false, muzzle: false, dark: true }),
  kit: Object.freeze({ turns: true, lifts: true, muzzle: false, dark: true }),
});
// the kit's guns by the battery kind each is designed as (capital-kit-mounts.mjs's plan)
export const KIT_KIND = Object.freeze({ 'heavy-twin': 'heavy', 'heavy-twin-sep': 'heavy', 'point-defence': 'defence', 'ion-cannon': 'ion' });
// No gun of any ship has yet been judged on a graphics card (the record: 2026-12-16, the kit seen in no browser).
const LOOKED = Object.freeze(new Set());

const count = (list, pick) => list.filter(pick).length;

// hulls.js's rows that fly as a capital ship or a frigate (its `row(…, 'capital' | 'frigate')`; a row keeps
// how it flies, not the word, so they are named here and the test holds the list to the table)
export const SHIPS = Object.freeze(['corvette', 'gozanti', 'nebulon', 'lightcruiser', 'moncal', 'destroyer', 'hammerhead', 'interdictor', 'acclamator', 'munificent', 'providence', 'venator', 'lucrehulk', 'federation', 'fedcruiser', 'fedbattleship', 'councildread', 'madrigal', 'superlab', 'hacienda']);

export function shipsOf({ HULLS, TURRETS }) {
  const out = SHIPS.filter((kind) => HULLS[kind]).map((kind) => ({ kind, metres: HULLS[kind].metres, code: Boolean(HULLS[kind].code) }));
  // (the Executor fights in the map's battles and has no row of her own: hulls.js is the one table, so no length here)
  for (const kind of Object.keys(TURRETS)) if (kind === 'executor' && !out.some((s) => s.kind === kind)) out.push({ kind, metres: null, code: false });
  return out;
}

export function armament({ HULLS, TURRETS, destroyerBatteries, HARDPOINTS, DESTROYER, KIT_MOUNTS, TURRET, ownModel }) {
  const out = [];
  const row = (ship, fight, battery, rules, drawn, file, metres, does, extra = {}) =>
    out.push({ ship: ship.kind, fight, battery, rules, drawn, file, metres, turns: Boolean(drawn && does?.turns), lifts: Boolean(drawn && does?.lifts), muzzle: Boolean(drawn && does?.muzzle), dark: Boolean(drawn && does?.dark), looked: LOOKED.has(`${fight}:${ship.kind}:${battery}`), code: ship.code, length: ship.metres, ...extra });
  for (const ship of shipsOf({ HULLS, TURRETS })) {
    // ── the tour: the Destroyer's own batteries ──
    if (ship.kind === 'destroyer') {
      const bs = destroyerBatteries(ship.metres);
      row(ship, 'tour', 'heavy', count(bs, (b) => b.kind === 'heavy'), Object.keys(DESTROYER).length, 'public/models/imperial/turrets/turbolaser.glb', TURRET.span, DOES.house);
      for (const k of ['ion', 'defence']) row(ship, 'tour', k, count(bs, (b) => b.kind === k), 0, null, null, null);
    }
    // ── a foe in the capital fight: heavy bolts from each of its guns, or from its middle ──
    if (!ship.code && ship.metres) {
      const own = HARDPOINTS[ship.kind];
      const kit = KIT_MOUNTS[ship.kind];
      if (ship.kind === 'destroyer') row(ship, 'foe', 'heavy', Object.keys(DESTROYER).length, Object.keys(DESTROYER).length, 'public/models/imperial/turrets/turbolaser.glb', TURRET.span, DOES.house);
      else if (Array.isArray(own)) row(ship, 'foe', 'heavy', own.length, own.length, ownModel(ship.kind), null, DOES.own);
      else if (kit) {
        row(ship, 'foe', 'heavy', kit.length, count(kit, (m) => KIT_KIND[m.gun] === 'heavy'), null, null, DOES.kit, { kit: true });
        for (const gun of Object.keys(KIT_KIND)) {
          const on = kit.filter((m) => m.gun === gun);
          if (!on.length) continue;
          const sizes = [...new Set(on.map((m) => Math.round(m.size * ship.metres * 10) / 10))];
          row(ship, 'foe', `kit:${gun}`, 0, on.length, `public/models/gen3d/gun-kit-${gun}.glb`, sizes.length === 1 ? sizes[0] : sizes, DOES.kit, { firesAs: 'heavy', designed: KIT_KIND[gun] });
        }
      } else row(ship, 'foe', 'heavy', 1, 0, null, null, null, { fromMiddle: true });
    }
    // ── the map's battles: each turret fires turbolasers and flak; the Destroyer mounts her eight octuple houses ──
    const turrets = TURRETS[ship.kind];
    if (turrets?.length) {
      if (ship.kind === 'destroyer') row(ship, 'map', 'turret', turrets.length, Object.keys(DESTROYER).length, 'public/models/imperial/turrets/turbolaser.glb', TURRET.span, DOES.house);
      else row(ship, 'map', 'turret', turrets.length, 0, null, null, null);
    }
    // (a ship no fight arms is still counted, so the table shows her)
    if (!out.some((r) => r.ship === ship.kind)) row(ship, 'none', 'none', 0, 0, null, null, null);
  }
  // a kit row's heavy count is the guns fired (every kit gun fires heavy); its `drawn` counts the heavy designs
  // only, so the gap there is the 'kind' gap below, not an undrawn one: every kit gun stands drawn
  for (const r of out) if (r.kit) r.drawnAny = KIT_MOUNTS[r.ship].length;
  return out;
}

export function gapsOf(rows) {
  const gaps = [];
  const gap = (r, what, missing) => gaps.push({ key: `${r.fight}:${r.ship}:${r.battery}`, ship: r.ship, fight: r.fight, battery: r.battery, what, missing, weight: WHAT[what] * 1e6 + (r.length ?? 19000) * missing });
  for (const r of rows) {
    const drawn = r.drawnAny ?? r.drawn;
    if (r.rules > drawn) gap(r, 'undrawn', r.rules - drawn);
    if (r.firesAs && r.designed !== r.firesAs) gap(r, 'kind', r.drawn);
    if (!drawn || r.battery === 'heavy' && r.kit) continue;
    if (!r.muzzle) gap(r, 'muzzle', drawn);
    if (!r.lifts) gap(r, 'lift', drawn);
    if (!r.dark) gap(r, 'dark', drawn);
    if (!r.looked) gap(r, 'looked', drawn);
  }
  return gaps.sort((a, b) => b.weight - a.weight || a.key.localeCompare(b.key));
}

// Today's ships that fire a battery from no drawn gun. A change that draws one takes its key off; the test
// fails on a key here that is no longer a gap, and on a new gap not here.
export const UNDRAWN_ALLOWED = Object.freeze([
  'map:acclamator:turret', 'map:corvette:turret', 'map:councildread:turret', 'map:executor:turret',
  'map:federation:turret', 'map:fedbattleship:turret', 'map:gozanti:turret', 'map:hacienda:turret', 'map:hammerhead:turret',
  'map:interdictor:turret', 'map:lightcruiser:turret', 'map:lucrehulk:turret', 'map:madrigal:turret', 'map:moncal:turret',
  'map:munificent:turret', 'map:nebulon:turret', 'map:providence:turret', 'map:superlab:turret', 'map:venator:turret',
  'tour:destroyer:defence', 'tour:destroyer:ion',
]);
