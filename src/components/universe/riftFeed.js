// The open rift as a black hole (riftRules.js's well): it brings things of
// its own to take, and takes whatever else comes near. Rocks whirl in round
// its mouth, drawn out as they fall, and are swallowed; a moonlet drifts in
// slower and breaks up at its lip, its pieces drawn in after it; one of your
// universe's ordinary ships is dragged in on a curve (traffic.js's pulled)
// and swallowed whole, shrinking into the mouth, or torn apart at its lip,
// by the throw; and hunters near it are caught (hunterRules.js's pull: their
// guns jammed) and go one of the same two ways. None it takes counts as
// yours. The rocks and every piece are the meteors' (meteors.js): one draw.
//
// createRiftFeed({ meteors, hunters, traffic, side, reduced, rand }) → {
//   update(dt, rift, ship) → events: `rift` the set pieces' riftNow ({ at, r, open, seed }, or null), `ship`
//     where you are ({ x, y, z }: its whirlpool turns across your view of it, and what it brings is put round
//     the mouth as you see it); events [{ type: 'gulp', at, size }] (one swallowed: the rift flares) and
//     [{ type: 'torn', at, size, what: 'moon' | 'ship' | 'hunter' }] (one torn apart: the scene's blast),
//   clear() }
// `side()` is whose ordinary ship it drags in (the scene's side, or undefined for the traffic's own).
// With reduced motion it brings nothing of its own: it takes what's there.

import { RIFT_WELL, riftFate, riftFeed } from './riftRules';

// what's left of each torn apart, in rocks; how soon after it's open the ship comes; the hunters' three bands
// of pull (a share of the reach, and how fast: their pull drags at one speed); a piece's damage if it hits you
const PIECES = Object.freeze({ moon: 10, ship: 6, hunter: 5 });
const SHIP_AFTER = 0.8;
const BANDS = Object.freeze([Object.freeze([0.6, 8]), Object.freeze([0.3, 16]), Object.freeze([0.15, 28])]);
const DAMAGE = 3;
const KILL = 1e6;

const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function createRiftFeed({ meteors, hunters = null, traffic = null, side = () => undefined, reduced = false, rand = Math.random }) {
  let fed = null; // this rift's: { seed, t, brought, moon, ship: { id, fate } | null, fates }
  const axis = [0, 0, 1];
  const mouth = { x: 0, y: 0, z: 0 };

  // what's left of one torn apart: pieces flung from where it was, which the well then draws in
  const pieces = (at, size, n) =>
    Array.from({ length: n }, () => {
      const d = [rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1];
      const l = Math.hypot(d[0], d[1], d[2]) || 1;
      const speed = 3 + rand() * 6;
      return { at: d.map((v, k) => at[k] + (v / l) * size * 0.4), vel: d.map((v) => (v / l) * speed), size: Math.min(0.8, Math.max(0.2, size * (0.12 + rand() * 0.2))) };
    });
  const tear = (events, at, size, what) => {
    events.push({ type: 'torn', at, size, what });
    meteors.add(pieces(at, size, PIECES[what]), { damage: DAMAGE });
  };

  return {
    update(dt, rift, ship) {
      const events = [];
      if (!rift) {
        fed = null;
        return events;
      }
      if (!fed || fed.seed !== rift.seed) fed = { seed: rift.seed, t: 0, brought: false, moon: null, ship: null, fates: new Map() };
      if (!(rift.open > 0)) return events;
      const { at, r, open } = rift;
      if (ship) {
        const l = far([ship.x, ship.y, ship.z], at) || 1;
        axis[0] = (ship.x - at[0]) / l;
        axis[1] = (ship.y - at[1]) / l;
        axis[2] = (ship.z - at[2]) / l;
      }

      // what it brings, once it's open (and its ship a moment after)
      if (open >= 0.9) fed.t += dt;
      if (!fed.brought && open >= 0.9 && ship) {
        fed.brought = reduced ? {} : riftFeed(at, [ship.x, ship.y, ship.z], r, rand);
        if (!reduced) {
          meteors.add(fed.brought.rocks, { damage: DAMAGE });
          fed.moon = meteors.add([fed.brought.moon], { damage: DAMAGE * 3 })[0] ?? null;
        }
      }
      if (fed.brought?.ship && !fed.ship && fed.t >= SHIP_AFTER) {
        const id = traffic?.pulled(fed.brought.ship, RIFT_WELL.ship, side() ?? undefined);
        fed.ship = { id: id || null, fate: riftFate(rand) };
      }

      // the rocks (its own, a torn one's pieces, a meteor stream's that strays near)
      for (const g of meteors.well(at, axis, r, open, dt)) events.push({ type: 'gulp', at: g.at.toArray(), size: g.size });

      // the moonlet, broken up at the lip (or shot first: gone)
      if (fed.moon) {
        const m = meteors.targets.find((x) => x.id === fed.moon);
        if (!m) fed.moon = null;
        else if (far(m.at.toArray(), at) < RIFT_WELL.lip * r + m.size) {
          const t = meteors.take(fed.moon);
          fed.moon = null;
          tear(events, t.at.toArray(), t.size, 'moon');
        }
      }

      // the ship it drags in: shrunk away into the mouth (whole), or torn apart short of it
      if (fed.ship?.id) {
        const id = fed.ship.id;
        if (traffic.progress(id) === null) {
          events.push({ type: 'gulp', at: [...at], size: 1.5 });
          fed.ship.id = null;
        } else if (fed.ship.fate === 'torn') {
          const lead = traffic.chart.find((g) => g.id === id);
          if (lead && far([lead.x, lead.y, lead.z], at) < RIFT_WELL.lip * r * 1.3) {
            traffic.end(id);
            tear(events, [lead.x, lead.y, lead.z], 1.2, 'ship');
            fed.ship.id = null;
          }
        }
      }

      // hunters near it: caught, dragged in faster the nearer, and at the mouth taken whole or torn apart
      if (hunters?.count) {
        mouth.x = at[0];
        mouth.y = at[1];
        mouth.z = at[2];
        const reach = RIFT_WELL.reach * r;
        for (const [share, speed] of BANDS) hunters.pull(mouth, reach * share, speed * open, 0.3, 1);
        for (const h of [...hunters.targets]) {
          const d = far([h.at.x, h.at.y, h.at.z], at);
          if (d > RIFT_WELL.lip * r) continue;
          if (!fed.fates.has(h.id)) fed.fates.set(h.id, riftFate(rand));
          const fate = fed.fates.get(h.id);
          if (fate === 'whole' && d > RIFT_WELL.gulp * r * 2) continue;
          const hit = hunters.damage(h.id, KILL);
          if (!hit?.down) continue;
          if (fate === 'torn') tear(events, hit.at.toArray(), hit.size ?? 1, 'hunter');
          else events.push({ type: 'gulp', at: hit.at.toArray(), size: hit.size ?? 1 });
        }
      }
      return events;
    },

    clear() {
      fed = null;
    },
  };
}
