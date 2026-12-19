// Pure rules for the Star Destroyer bridge’s 3D tactical battle hologram: where the projector
// table stands on the bridge, how space is projected into the ship’s own frame on the table,
// hull silhouette classes, shield and hull damage readouts, and the live tactical snapshot fed
// every frame to ./holoTable.js and the HUD. Pure, no three.js and no React.

import { HULLS } from '../../../data/hulls';
import { effectsOf } from '../../../lib/capital/systems';
import { MOUNTS } from './damageRules';
import { forwardOf, toShip, turnToShip } from './space';
import { PLOT_TABLE } from '../bridgePlan';

// Placement on the forward starboard tactical bay of the Imperial-II bridge (metres in bridge.js’s
// frame, its place ../bridgePlan.js's PLOT_TABLE): clear of the command walk, the repeater lectern
// (x 0.74, z −6.55), Admiral Piett (x −1.6, z −6.9), the starboard crew pit rail (z −4.15 at x 2.55)
// and the forward viewports.
export const HOLO_TABLE = Object.freeze({
  at: PLOT_TABLE.at,
  radius: PLOT_TABLE.radius,
  clearance: PLOT_TABLE.clearance,
  deckY: 0.88,
  volumeY: 1.24,
  volumeRadius: 0.68,
  volumeHeight: 0.44,
  reach: 1.75,
  stand: Object.freeze({ x: 2.55, z: -4.85, yaw: 0 }),
  // Focused tactical command camera: heroic 3/4 framing beneath the bridge viewport windows.
  view: Object.freeze({
    position: Object.freeze([2.55, 1.54, -5.06]),
    target: Object.freeze([2.55, 1.24, -6.02]),
  }),
});

// Zoom ranges in space metres: close dogfight (4.5 km), standard fleet battle (9 km), wide sector (15 km).
export const HOLO_SCALES = Object.freeze([4500, 9000, 15000]);
export const DEFAULT_RANGE = HOLO_SCALES[1];

// Authentic Imperial tactical holoprojector palette tuned to hold rich colour under ACES/AgX and
// bloom without clipping to white (deep cobalt-cyan flagship, cyan TIE wings, coral-crimson hostiles).
export const HOLO_COLOURS = Object.freeze({
  imperial: 0x28b6f6,
  imperialRim: 0x78e4ff,
  grid: 0x2478b5,
  friendly: 0x42d4ff,
  player: 0xffcf6b,
  hostile: 0xe84a2a,
  hostileRim: 0xff8659,
  warning: 0xffc857,
  ion: 0x6ec6ff,
  boltEmpire: 0x4de690,
  boltHostile: 0xe84a2a,
  boltIon: 0x8ad4ff,
});

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

// Whether a walker standing at (x, z) on the bridge is clear of the holotable pedestal.
export function clearOfTable(x, z) {
  const r = HOLO_TABLE.radius + HOLO_TABLE.clearance;
  return Math.hypot(x - HOLO_TABLE.at[0], z - HOLO_TABLE.at[2]) >= r;
}

// Whether a walker is beside the tactical hologram table and looking toward it.
export function holoNear(room, x, z, yaw) {
  if (room !== 'bridge') return null;
  const dx = HOLO_TABLE.at[0] - x;
  const dz = HOLO_TABLE.at[2] - z;
  const d = Math.hypot(dx, dz);
  if (d > HOLO_TABLE.reach || d < 1e-4) return null;
  // Bridge camera forward vector for yaw (0 faces −z, +yaw turns port).
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const cos = (dx * fx + dz * fz) / d;
  return cos >= Math.cos(Math.PI * 0.45) ? 'holo' : null;
}

export function nextHoloRange(current) {
  const i = HOLO_SCALES.indexOf(current);
  return HOLO_SCALES[(i + 1) % HOLO_SCALES.length];
}

// Project a 3D point in battle space into the hologram projection volume (aligned with the ship’s
// own frame: bow −z, starboard +x, dorsal +y).
export function projectPoint(worldPos, shipPose, { range = DEFAULT_RANGE, radius = HOLO_TABLE.volumeRadius, height = HOLO_TABLE.volumeHeight, verticalGain = 1.35 } = {}) {
  const local = toShip(shipPose, worldPos);
  const dist = Math.hypot(local[0], local[1], local[2]);
  const horiz = Math.hypot(local[0], local[2]);
  const k = radius / Math.max(1, range);
  const clipped = horiz > range;
  const radialScale = clipped ? (radius * 0.98) / Math.max(1e-6, horiz) : k;
  const hx = local[0] * radialScale;
  const hz = local[2] * radialScale;
  const halfH = height * 0.5;
  const hy = clamp(local[1] * k * verticalGain, -halfH, halfH);
  // Bearing clockwise from bow (−z): 0° dead ahead, 90° starboard (+x), 180° astern, 270° port.
  const bearing = ((Math.atan2(local[0], -local[2]) * 180) / Math.PI + 360) % 360;
  return { pos: [hx, hy, hz], local, dist, bearing, clipped };
}

// Convert a world-space velocity vector into heading yaw in the ship’s frame (bow −z is yaw 0).
export function relativeYaw(velocity, shipPose) {
  if (!velocity) return 0;
  const v = turnToShip(shipPose, velocity);
  if (Math.hypot(v[0], v[2]) < 1e-4) return 0;
  return Math.atan2(-v[0], -v[2]);
}

// Dedicated hero centrepiece length for the Imperial-II Star Destroyer (0.58 m at 4.5 km,
// 0.52 m at default 9 km and 0.44 m at 15 km), keeping enemy ships arrayed around the flagship.
export function ownScaleForRange(range = DEFAULT_RANGE, radius = HOLO_TABLE.volumeRadius) {
  const k = radius / HOLO_TABLE.volumeRadius;
  return clamp(0.64 - Math.max(1, range) / 75000, 0.42, 0.6) * k;
}

// Scaled holographic length for a hull (metres) inside the table volume. Passing `own: true` gives
// the commanding centrepiece scale; enemy capitals follow a square-root fleet hierarchy around it
// (MC80 ~0.26 m, Nebulon-B ~0.13 m and CR90 Corvette ~0.09 m at 9 km) so every class stays crisp.
export function scaleForHull(metres, { range = DEFAULT_RANGE, radius = HOLO_TABLE.volumeRadius, small = false, own = false } = {}) {
  if (own) return ownScaleForRange(range, radius);
  const k = radius / HOLO_TABLE.volumeRadius;
  if (small) {
    const raw = (Math.max(1, metres) / Math.max(1, range)) * radius;
    return clamp(raw * 5.0, 0.026, 0.04);
  }
  const zoom = clamp(0.64 - Math.max(1, range) / 75000, 0.42, 0.6) / 0.52;
  return clamp(0.26 * Math.sqrt(Math.max(1, metres) / 1200) * zoom, 0.075, HOLO_TABLE.volumeRadius * 0.5) * k;
}

function applyStandoff(pos, minR, maxR) {
  const horiz = Math.hypot(pos[0], pos[2]);
  if (horiz >= minR) return pos;
  const cap = Math.min(minR, maxR);
  if (horiz < 1e-6) return [0, pos[1], -cap];
  const s = cap / horiz;
  return [pos[0] * s, pos[1], pos[2] * s];
}

const SHIP_LABELS = Object.freeze({
  moncal: 'Mon Calamari Cruiser',
  nebulon: 'Nebulon-B Frigate',
  corvette: 'CR90 Corvette',
  hammerhead: 'Hammerhead Corvette',
  venator: 'Venator Destroyer',
  lucrehulk: 'Lucrehulk Battleship',
  providence: 'Providence Dreadnought',
  munificent: 'Munificent Frigate',
  acclamator: 'Acclamator Assault Ship',
  interdictor: 'Interdictor Cruiser',
  lightcruiser: 'Arquitens Cruiser',
  gozanti: 'Gozanti Cruiser',
  destroyer: 'Imperial Star Destroyer',
});

export function displayShipName(foe) {
  if (foe?.name) return foe.name;
  return SHIP_LABELS[foe?.kind] ?? foe?.kind ?? 'Unknown contact';
}

// Map any galaxy ship kind to an accurate 3D holographic silhouette class.
export function hullSilhouetteKind(kind) {
  switch (kind) {
    case 'destroyer':
    case 'venator':
    case 'acclamator':
    case 'interdictor':
    case 'lightcruiser':
      return 'wedge';
    case 'moncal':
      return 'cruiser';
    case 'nebulon':
      return 'frigate';
    case 'corvette':
    case 'hammerhead':
    case 'gozanti':
      return 'corvette';
    case 'lucrehulk':
      return 'ring';
    case 'providence':
    case 'munificent':
      return 'carrier';
    default:
      return 'cruiser';
  }
}

// Map any fighter, freighter or shuttle kind to its distinct 3D holographic silhouette key.
export function fighterSilhouetteKind(kind, fallback = 'tie') {
  switch (kind) {
    case 'tie':
    case 'tie-fighter':
      return 'tie';
    case 'interceptor':
    case 'tieinterceptor':
      return 'interceptor';
    case 'tiebomber':
      return 'tiebomber';
    case 'tieadvanced':
      return 'tieadvanced';
    case 'tiedefender':
      return 'tiedefender';
    case 'tiestriker':
      return 'tiestriker';
    case 'xwing':
    case 'xwing65':
      return 'xwing';
    case 'ywing':
      return 'ywing';
    case 'awing':
      return 'awing';
    case 'bwing':
      return 'bwing';
    case 'uwing':
      return 'uwing';
    case 'falcon':
    case 'freighter':
      return 'falcon';
    case 'shuttle':
      return 'shuttle';
    default:
      return fallback;
  }
}

// Star Destroyer shield, hull-section and core-system damage state for the centrepiece hologram.
export function shieldState(ship, fight) {
  const sys = ship?.systems ?? {};
  const shields = sys.shields;
  const shieldMax = shields?.max || 100;
  const shieldVal = shields ? Math.max(0, shields.health) : shieldMax;
  const shieldUp = Boolean(effectsOf(sys).shields) && shieldVal > 0;
  const shieldShare = clamp(shieldVal / shieldMax, 0, 1);

  const sectionList = fight?.sections?.hull ?? [];
  let hullSum = 0;
  const brokenSections = [];
  for (const s of sectionList) {
    const h = fight?.hull?.health?.(s.id) ?? 1;
    hullSum += clamp(h, 0, 1);
    if (h <= 0) brokenSections.push(s.id);
  }
  const hullShare = sectionList.length ? hullSum / sectionList.length : 1;

  const L = HULLS.destroyer.metres;
  const damagedSystems = [];
  for (const [id, mount] of Object.entries(MOUNTS)) {
    const row = sys[id];
    if (!row) continue;
    const share = clamp((row.health ?? 0) / Math.max(1, row.max ?? 100), 0, 1);
    if (row.out || share < 0.85) {
      damagedSystems.push({
        id,
        out: Boolean(row.out),
        share,
        // Normalised ship-frame position (−0.5 … +0.5 along length) so holoTable maps it onto the miniature hull.
        norm: [mount.at[0] / L, mount.at[1] / L, mount.at[2] / L],
      });
    }
  }
  return { shieldShare, shieldUp, hullShare, brokenSections, damagedSystems };
}

// Build a complete, frame-ready tactical snapshot of the engagement outside the bridge.
export function tacticalSnapshot(watch, fight, { range = DEFAULT_RANGE, maxBolts = 96 } = {}) {
  const ship = watch.ship();
  const pose = watch.pose;
  const battle = fight.battle;
  const projOpts = { range, radius: HOLO_TABLE.volumeRadius, height: HOLO_TABLE.volumeHeight };
  const ownLen = ownScaleForRange(range, HOLO_TABLE.volumeRadius);
  const minR = ownLen * 0.64;
  const maxR = HOLO_TABLE.volumeRadius * 0.98;
  const ownStatus = shieldState(ship, fight);

  const capitals = [];
  const enemyFighters = [];
  let selectedTarget = null;

  for (const foe of battle.foes) {
    const p = projectPoint(foe.at, pose, projOpts);
    const pos = applyStandoff(p.pos, minR, maxR);
    if (foe.small) {
      enemyFighters.push({
        id: foe.id,
        kind: foe.kind,
        shape: fighterSilhouetteKind(foe.kind, 'xwing'),
        pos,
        yaw: relativeYaw(foe.velocity, pose),
        marked: fight.marked === foe.id,
        dist: p.dist,
      });
      continue;
    }
    const metres = foe.metres ?? foe.radius * 3;
    const hullShare = clamp(foe.hull / Math.max(1, foe.hullMax || foe.hull || 1), 0, 1);
    const shieldShare = foe.shieldsMax > 0 ? clamp(foe.shields / foe.shieldsMax, 0, 1) : 0;
    const selected = ship.target === foe.id;
    const item = {
      id: foe.id,
      name: displayShipName(foe),
      kind: foe.kind,
      shape: hullSilhouetteKind(foe.kind),
      pos,
      yaw: relativeYaw(foe.velocity, pose),
      length: scaleForHull(metres, projOpts),
      hullShare,
      shieldShare,
      selected,
      held: Boolean(foe.held),
      dist: p.dist,
      bearing: p.bearing,
      clipped: p.clipped,
      targetPart: selected ? ship.targetPart ?? null : null,
      liveGuns: foe.gunHealth ? foe.gunHealth.filter((h) => h > 0).length : 0,
      totalGuns: foe.gunHealth ? foe.gunHealth.length : 0,
    };
    capitals.push(item);
    if (selected) selectedTarget = item;
  }

  const friendlyCraft = [];
  for (const fr of battle.friends) {
    const p = projectPoint(fr.at, pose, projOpts);
    friendlyCraft.push({
      id: fr.id,
      kind: fr.kind,
      shape: fighterSilhouetteKind(fr.kind, 'tie'),
      role: fr.role ?? 'escort',
      pos: p.pos,
      yaw: relativeYaw(fr.velocity, pose),
      dist: p.dist,
      player: false,
    });
  }
  if (watch.fighter?.at) {
    const p = projectPoint(watch.fighter.at, pose, projOpts);
    const craftKind = watch.launchCraft ?? 'tieadvanced';
    friendlyCraft.push({
      id: 'player-craft',
      kind: craftKind,
      shape: fighterSilhouetteKind(craftKind, 'tieadvanced'),
      role: 'player',
      pos: p.pos,
      yaw: relativeYaw(forwardOf({ yaw: watch.fighter.yaw ?? 0, pitch: watch.fighter.pitch ?? 0 }), pose),
      dist: p.dist,
      player: true,
    });
  }

  // Latest bolts as short holographic tracer segments in table space.
  const bolts = [];
  const totalBolts = battle.bolts.length;
  const start = Math.max(0, totalBolts - maxBolts);
  for (let i = start; i < totalBolts; i++) {
    const b = battle.bolts[i];
    const head = projectPoint(b.at, pose, projOpts);
    const v = b.velocity;
    const step = b.kind === 'heavy' ? 0.24 : b.kind === 'ion' ? 0.22 : 0.14;
    const tailWorld = [b.at[0] - v[0] * step, b.at[1] - v[1] * step, b.at[2] - v[2] * step];
    const tail = projectPoint(tailWorld, pose, projOpts);
    const side = b.kind === 'ion' ? 'ion' : (b.by === 'ship' || b.by === 'strike' || b.by === 'fighter' ? 'empire' : 'hostile');
    bolts.push({ from: tail.pos, to: head.pos, side, kind: b.kind });
  }

  const active = ship.active ?? {};
  const activeAttacks = Object.keys(active);

  return {
    range,
    phase: fight.phase,
    end: fight.end,
    own: {
      length: ownLen,
      heading: ((Math.round((pose.yaw * 180) / Math.PI) % 360) + 360) % 360,
      speed: Math.round(ship.motion?.speed ?? 0),
      ...ownStatus,
      activeAttacks,
      broadsideSide: active.broadside != null ? (fight.sides?.broadside ?? 'starboard') : null,
    },
    capitals,
    enemyFighters,
    friendlyCraft,
    bolts,
    targetInfo: selectedTarget
      ? {
          id: selectedTarget.id,
          name: selectedTarget.name,
          distKm: (selectedTarget.dist / 1000).toFixed(1),
          bearing: String(Math.round(selectedTarget.bearing)).padStart(3, '0'),
          hullPct: Math.round(selectedTarget.hullShare * 100),
          shieldPct: Math.round(selectedTarget.shieldShare * 100),
          part: selectedTarget.targetPart,
          liveGuns: selectedTarget.liveGuns,
          totalGuns: selectedTarget.totalGuns,
          held: selectedTarget.held,
        }
      : null,
    counts: {
      enemyCapitals: capitals.length,
      enemyFighters: enemyFighters.length,
      friendlyWings: friendlyCraft.length,
      activeBolts: bolts.length,
    },
  };
}

// Concise, thin HUD line for the tactical hologram station.
export function holoReadout(snap) {
  if (!snap) return '';
  const sh = snap.own.shieldUp ? `Shields ${Math.round(snap.own.shieldShare * 100)}%` : 'Shields down';
  const hull = `Hull ${Math.round(snap.own.hullShare * 100)}%`;
  const rangeLabel = `${(snap.range / 1000).toFixed(snap.range % 1000 ? 1 : 0)} km plot`;
  if (snap.targetInfo) {
    const t = snap.targetInfo;
    const part = t.part ? ` · ${t.part.replace('gun:', 'gun ')}` : '';
    return `${rangeLabel} · ${sh} · ${hull} · Target ${t.name} ${t.distKm} km (${t.bearing}°, hull ${t.hullPct}%${part})`;
  }
  const contacts = snap.counts.enemyCapitals + snap.counts.enemyFighters;
  return `${rangeLabel} · ${sh} · ${hull} · ${contacts ? `${snap.counts.enemyCapitals} capitals, ${snap.counts.enemyFighters} fighters` : 'No hostiles on plot'}`;
}
