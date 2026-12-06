// The aids a fight takes from the hold: a shield cell puts some of the
// shields back at once, an ammo pack fills the heavy weapon's rack. Each is
// made at a station's works (works.js) and used from the Cargo tab, as a hull
// patch is; the scene applies only what applyAid says (scene.js's handle
// applyAid). Pure: the ship's state comes in, the new values go out.
//
// AIDS = { cells: { shield }, ammo: {} }; aidOf(good) → 'shield' | 'ammo' | null
// applyAid(good, ship) → { ok, why, shield?, ammo? } (ship: { shield, shieldMax,
//   ammo, ammoMax, heavy, onFoot, crashed, diving, spooling, docked });
//   why: 'unknown' | 'foot' | 'crashed' | 'diving' | 'spooling' | 'docked' |
//   'full' | 'noheavy' (each said by words.js's AIDS.why)

export const AIDS = Object.freeze({
  cells: Object.freeze({ shield: 40 }),
  ammo: Object.freeze({}),
});

export const aidOf = (good) => (good === 'cells' ? 'shield' : good === 'ammo' ? 'ammo' : null);

const num = (v) => (Number.isFinite(v) ? v : 0);

export function applyAid(good, ship = {}) {
  const kind = aidOf(good);
  if (!kind) return { ok: false, why: 'unknown' };
  // (where it can't be used at all: walking, wrecked, going down into a world, a jump spooling up)
  if (ship.onFoot) return { ok: false, why: 'foot' };
  if (ship.crashed) return { ok: false, why: 'crashed' };
  if (ship.diving) return { ok: false, why: 'diving' };
  if (ship.spooling) return { ok: false, why: 'spooling' };
  if (kind === 'shield') {
    // (docked, the shields come back by themselves and the dock repairs: a cell's for a fight)
    if (ship.docked) return { ok: false, why: 'docked' };
    const max = num(ship.shieldMax);
    const now = num(ship.shield);
    if (!(now < max)) return { ok: false, why: 'full' };
    return { ok: true, why: null, shield: Math.min(max, now + AIDS.cells.shield) };
  }
  if (!ship.heavy) return { ok: false, why: 'noheavy' };
  const max = num(ship.ammoMax);
  if (!(num(ship.ammo) < max)) return { ok: false, why: 'full' };
  return { ok: true, why: null, ammo: max };
}
