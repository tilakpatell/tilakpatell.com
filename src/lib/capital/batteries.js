// A capital ship's batteries: where each is mounted, the arc it can lay its fire in, its reload and
// its heat. Three kinds, each with its own use: the heavy guns (slow, hard-hitting bolts against
// ships), the point-defence guns (fast, light, against fighters only) and the ion guns (against
// shields and systems, not hull). Pure, no three.js; directions are in the ship's frame
// (+x starboard, +y up, −z the bow), angles in radians.
//
//   KINDS: { heavy, defence, ion } → { speed, reload, heat, cool, heatMax, resume, damage, against, small }
//     speed m/s of the bolt, reload s between shots, heat a shot, cool a second, heatMax at which it
//     locks, resume (a share of heatMax) under which a locked battery may fire again, damage a hit,
//     against what its damage strips ('hull' | 'shields'), small: true when it fires only at fighters
//   createBattery({ id, kind, at: [x, y, z], facing: yaw, arc: { yaw, up, down } }) → battery
//     facing: the yaw of the arc's middle (0 the bow, +π/2 starboard); arc.yaw the half width either
//     side of it, arc.up and arc.down how far it elevates and depresses
//   inArc(battery, dir) → bool   whether a direction from the battery (ship frame) is in its arc
//   canFire(battery, now, { target } = {}) → { ok, why }   'reload' | 'heat' | 'arc' | 'size' | null
//     target: { dir, small } where given, its direction from the battery and whether it is a fighter
//     (`small: false`, a ship, is refused to point-defence as 'size'; a gun laid by hand gives a
//     direction and no `small`, and fires: what its bolt can harm is the bolt's business)
//   A shot's heat is more than a battery sheds in its own reload (a heavy gun 30 against 24, an ion
//     gun 36 against 30), so a gun fired as fast as it loads does overheat: a heavy gun after 17
//     shots, 68 s; held fire is a choice with a cost, as the brief asks of a battery's heat.
//   fire(battery, now) → battery   the shot taken: heat added, reload started, locked at heatMax
//   cool(battery, dt) → battery    heat shed at `cool` a second; unlocked once under resume × heatMax
//   layoutFor(length, { heavy = 6, defence = 4, ion = 2 }) → [battery]
//     a hull's batteries, by its length alone: heavy and ion guns in pairs on each beam, firing to their
//     own side across a half circle, and point-defence guns spread along the spine, each covering the
//     full turn above. A hull's own table, read from its model, takes over where it has one.

export const KINDS = Object.freeze({
  heavy: Object.freeze({ speed: 600, reload: 4, heat: 30, cool: 6, heatMax: 100, resume: 0.4, damage: 40, against: 'hull', small: false }),
  defence: Object.freeze({ speed: 1800, reload: 0.15, heat: 3, cool: 14, heatMax: 100, resume: 0.5, damage: 2, against: 'hull', small: true }),
  ion: Object.freeze({ speed: 700, reload: 6, heat: 36, cool: 5, heatMax: 100, resume: 0.35, damage: 30, against: 'shields', small: false }),
});

const TAU = Math.PI * 2;
const wrap = (a) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;

export function createBattery({ id, kind = 'heavy', at = [0, 0, 0], facing = 0, arc = { yaw: Math.PI / 2, up: Math.PI / 3, down: Math.PI / 12 } }) {
  if (!Object.hasOwn(KINDS, kind)) throw new Error(`no battery kind ${kind}`);
  return { id, kind, at: [...at], facing, arc: { ...arc }, heat: 0, locked: false, next: 0 };
}

// the yaw of a direction in the ship's frame: 0 toward the bow (−z), +π/2 toward starboard (+x)
const yawOf = (d) => Math.atan2(d[0], -d[2]);
const pitchOf = (d) => Math.atan2(d[1], Math.hypot(d[0], d[2]));

export function inArc(battery, dir) {
  const off = Math.abs(wrap(yawOf(dir) - battery.facing));
  const up = pitchOf(dir);
  return off <= battery.arc.yaw + 1e-9 && up <= battery.arc.up + 1e-9 && up >= -battery.arc.down - 1e-9;
}

export function canFire(battery, now, { target } = {}) {
  const k = KINDS[battery.kind];
  if (battery.locked) return { ok: false, why: 'heat' };
  if (now < battery.next) return { ok: false, why: 'reload' };
  if (target) {
    // (a gun laid by hand names no target: only a target known to be a ship is too big for point-defence)
    if (k.small && target.small === false) return { ok: false, why: 'size' };
    if (target.dir && !inArc(battery, target.dir)) return { ok: false, why: 'arc' };
  }
  return { ok: true, why: null };
}

export function fire(battery, now) {
  const k = KINDS[battery.kind];
  const heat = Math.min(k.heatMax, battery.heat + k.heat);
  return { ...battery, heat, locked: heat >= k.heatMax, next: now + k.reload };
}

export function cool(battery, dt) {
  const k = KINDS[battery.kind];
  const heat = Math.max(0, battery.heat - k.cool * Math.max(0, dt));
  return { ...battery, heat, locked: battery.locked && heat > k.resume * k.heatMax };
}

export function layoutFor(length, { heavy = 6, defence = 4, ion = 2 } = {}) {
  const L = Math.max(100, length);
  const beam = L * 0.18; // (a gun's distance out from the centreline: a capital hull is about a third as wide as it is long)
  const out = [];
  const pairs = (kind, n, from, to, tag) => {
    for (let i = 0; i < n; i++) {
      const z = -L / 2 + L * (from + ((to - from) * (i + 0.5)) / n);
      for (const side of [1, -1])
        out.push(createBattery({ id: `${tag}-${side > 0 ? 's' : 'p'}${i + 1}`, kind, at: [side * beam * (0.4 + 0.6 * (z / L + 0.5)), L * 0.02, z], facing: (side * Math.PI) / 2, arc: { yaw: Math.PI / 2, up: Math.PI / 3, down: Math.PI / 12 } }));
    }
  };
  pairs('heavy', Math.ceil(heavy / 2), 0.45, 0.95, 'heavy');
  pairs('ion', Math.ceil(ion / 2), 0.3, 0.6, 'ion');
  for (let i = 0; i < defence; i++) out.push(createBattery({ id: `defence-${i + 1}`, kind: 'defence', at: [0, L * 0.05, -L / 2 + (L * (i + 0.5)) / defence], facing: 0, arc: { yaw: Math.PI, up: Math.PI / 2, down: Math.PI / 6 } }));
  return out;
}
