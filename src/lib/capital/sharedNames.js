// A capital ship's systems read out under the names every other ship's damage goes by (the shared contract,
// `lib/combat/flight/shipDamage.js`: engines, wings, guns, shields, each a health from 1 to 0), so one reader
// (a readout, a hull's marks, another player's picture of her) reads a fighter and a Star Destroyer alike.
// Pure, no three.js.
//
//   sharedNames(systems) → { engines, wings, guns, shields }
//     engines, shields: that system's share left. guns: the batteries' shares together (whole on a hull with
//     none). wings: the engines again, for a capital ship turns on her engines and has no other.
//
// One difference is kept on purpose: a capital system knocked out reads 0 until the crews have it back past
// BACK_AT, where the shared contract's own effects never reach nothing (a knocked-out system loses its ability:
// the owner's brief). Bridge, hangar, sensors and tractor have no shared name and stay the capital ship's own.

const share = (s) => (!s ? 1 : s.out ? 0 : Math.min(1, Math.max(0, s.health / s.max)));

export function sharedNames(systems = {}) {
  let guns = 0;
  let count = 0;
  for (const id of Object.keys(systems)) {
    if (!id.startsWith('battery:')) continue;
    guns += share(systems[id]);
    count += 1;
  }
  const engines = share(systems.engines);
  return { engines, wings: engines, guns: count ? guns / count : 1, shields: share(systems.shields) };
}
