import { afterEach, describe, expect, it } from 'vitest';
import { release } from '../../../lib/capital/flown';
import { TOUR_DECK } from '../deckStations';
import { START } from '../people';
import { createFight } from './fight';
import { createWatch } from './watch';
import {
  clearOfTable,
  DEFAULT_RANGE,
  fighterSilhouetteKind,
  HOLO_SCALES,
  HOLO_TABLE,
  holoNear,
  holoReadout,
  hullSilhouetteKind,
  nextHoloRange,
  ownScaleForRange,
  projectPoint,
  relativeYaw,
  scaleForHull,
  shieldState,
  tacticalSnapshot,
} from './holoRules';
import { addFriend } from './battle';

afterEach(() => release('destroyer'));

const SIDE = {
  ships: [
    { kind: 'moncal', metres: 1200, name: 'Home One', guns: [[0.1, 0.05, -0.2], [-0.1, 0.05, 0.1]] },
    { kind: 'nebulon', metres: 300, name: 'Redemption' },
    { kind: 'corvette', metres: 150, name: 'Tantive IV' },
  ],
  fighters: [{ kind: 'xwing', metres: 13.4 }],
};

describe('bridge tactical hologram table placement and clearance', () => {
  it('stands clear of the helm, the repeater, Admiral Piett, Vader and the crew pit rail', () => {
    const [tx, , tz] = HOLO_TABLE.at;
    const cmd = TOUR_DECK.stations.command;
    // Helm command station must be completely clear of the table and outside its prompt reach.
    expect(Math.hypot(tx - cmd.x, tz - cmd.z)).toBeGreaterThan(HOLO_TABLE.reach + 1.0);
    expect(clearOfTable(cmd.x, cmd.z)).toBe(true);
    // Repeater lectern at (0.74, −6.55) and Admiral Piett at (−1.6, −6.9)
    expect(Math.hypot(tx - 0.74, tz - -6.55)).toBeGreaterThan(HOLO_TABLE.radius + 0.6);
    expect(clearOfTable(START.piett.x, START.piett.z)).toBe(true);
    expect(clearOfTable(START.vader.x, START.vader.z)).toBe(true);
    // Standing point is outside pedestal collision and within bridge forward walkable area.
    expect(clearOfTable(HOLO_TABLE.stand.x, HOLO_TABLE.stand.z)).toBe(true);
    expect(clearOfTable(tx, tz)).toBe(false);
    // Pit edge at x = 2.55 is z = −4.8 + (2.55 − 1.2) * (1.3 / 2.7) = −4.15; deck is walkable for z < edge − 0.28.
    const pitEdge = -4.8 + (HOLO_TABLE.stand.x - 1.2) * (1.3 / 2.7) - 0.28;
    expect(HOLO_TABLE.stand.z).toBeLessThan(pitEdge);
    expect(Math.hypot(HOLO_TABLE.stand.x, HOLO_TABLE.stand.z)).toBeLessThan(7.91);
  });

  it('offers the hologram prompt only beside the table when facing it, never at the helm or other rooms', () => {
    expect(holoNear('bridge', HOLO_TABLE.stand.x, HOLO_TABLE.stand.z, 0)).toBe('holo');
    // Facing away (aft, yaw π) refuses the prompt.
    expect(holoNear('bridge', HOLO_TABLE.stand.x, HOLO_TABLE.stand.z, Math.PI)).toBeNull();
    // Standing at the helm never triggers the hologram prompt.
    const cmd = TOUR_DECK.stations.command;
    expect(holoNear('bridge', cmd.x, cmd.z, cmd.yaw)).toBeNull();
    // Other rooms never trigger it.
    expect(holoNear('hangar', HOLO_TABLE.stand.x, HOLO_TABLE.stand.z, 0)).toBeNull();
  });

  it('cycles through the three tactical range scales', () => {
    expect(nextHoloRange(HOLO_SCALES[0])).toBe(HOLO_SCALES[1]);
    expect(nextHoloRange(HOLO_SCALES[1])).toBe(HOLO_SCALES[2]);
    expect(nextHoloRange(HOLO_SCALES[2])).toBe(HOLO_SCALES[0]);
  });
});

describe('spatial projection into the ship’s frame', () => {
  it('places bow, starboard, port and dorsal contacts on the exact viewport-aligned hologram axes', () => {
    const level = { at: [0, 0, 0], yaw: 0, pitch: 0 };
    const bow = projectPoint([0, 0, -4500], level, { range: 9000, radius: 0.62 });
    expect(bow.pos[0]).toBeCloseTo(0, 6);
    expect(bow.pos[2]).toBeCloseTo(-0.31, 6);
    expect(bow.bearing).toBeCloseTo(0, 6);
    expect(bow.clipped).toBe(false);

    const starboard = projectPoint([4500, 0, 0], level, { range: 9000, radius: 0.62 });
    expect(starboard.pos[0]).toBeCloseTo(0.31, 6);
    expect(starboard.pos[2]).toBeCloseTo(0, 6);
    expect(starboard.bearing).toBeCloseTo(90, 6);

    const port = projectPoint([-4500, 900, 0], level, { range: 9000, radius: 0.62 });
    expect(port.pos[0]).toBeCloseTo(-0.31, 6);
    expect(port.pos[1]).toBeGreaterThan(0);
    expect(port.pos[2]).toBeCloseTo(0, 6);
    expect(port.bearing).toBeCloseTo(270, 6);
  });

  it('rotates contacts in lockstep with the Star Destroyer’s helm turn', () => {
    // Turning 90° to starboard brings a ship that was abeam to starboard straight ahead off the bow.
    const turned = { at: [0, 0, 0], yaw: Math.PI / 2, pitch: 0 };
    const p = projectPoint([4500, 0, 0], turned, { range: 9000, radius: 0.62 });
    expect(p.pos[0]).toBeCloseTo(0, 5);
    expect(p.pos[2]).toBeCloseTo(-0.31, 5);
    expect(p.bearing).toBeCloseTo(0, 4);
  });

  it('clamps out-of-range contacts to the perimeter ring and marks them clipped', () => {
    const far = projectPoint([25000, 5000, 0], { at: [0, 0, 0], yaw: 0, pitch: 0 }, { range: 9000, radius: 0.62, height: 0.44 });
    expect(far.clipped).toBe(true);
    expect(Math.hypot(far.pos[0], far.pos[2])).toBeCloseTo(0.62 * 0.98, 5);
    expect(Math.abs(far.pos[1])).toBeLessThanOrEqual(0.22 + 1e-9);
  });

  it('scales the hero flagship prominently with enemy capitals tiered beneath it and classifies silhouettes', () => {
    const sd = scaleForHull(1600, { range: DEFAULT_RANGE, own: true });
    const sdClose = ownScaleForRange(HOLO_SCALES[0]);
    const sdWide = ownScaleForRange(HOLO_SCALES[2]);
    const enemySd = scaleForHull(1600, { range: DEFAULT_RANGE });
    const mc = scaleForHull(1200, { range: DEFAULT_RANGE });
    const neb = scaleForHull(300, { range: DEFAULT_RANGE });
    const corv = scaleForHull(150, { range: DEFAULT_RANGE });
    expect(sd).toBeCloseTo(0.52, 5);
    expect(sd).toBeGreaterThan(0.48);
    expect(sdClose).toBeCloseTo(0.58, 5);
    expect(sdWide).toBeCloseTo(0.44, 5);
    expect(mc).toBeGreaterThanOrEqual(0.24);
    expect(mc).toBeLessThanOrEqual(0.27);
    expect(neb).toBeCloseTo(0.13, 2);
    expect(corv).toBeCloseTo(0.092, 2);
    expect(sd).toBeGreaterThan(enemySd);
    expect(enemySd).toBeGreaterThan(mc);
    expect(mc).toBeGreaterThan(neb);
    expect(neb).toBeGreaterThan(corv);
    expect(hullSilhouetteKind('destroyer')).toBe('wedge');
    expect(hullSilhouetteKind('moncal')).toBe('cruiser');
    expect(hullSilhouetteKind('nebulon')).toBe('frigate');
    expect(hullSilhouetteKind('corvette')).toBe('corvette');
    expect(hullSilhouetteKind('lucrehulk')).toBe('ring');
    expect(hullSilhouetteKind('providence')).toBe('carrier');

    expect(fighterSilhouetteKind('tie')).toBe('tie');
    expect(fighterSilhouetteKind('interceptor')).toBe('interceptor');
    expect(fighterSilhouetteKind('tiebomber')).toBe('tiebomber');
    expect(fighterSilhouetteKind('tieadvanced')).toBe('tieadvanced');
    expect(fighterSilhouetteKind('xwing')).toBe('xwing');
    expect(fighterSilhouetteKind('xwing65')).toBe('xwing');
    expect(fighterSilhouetteKind('ywing')).toBe('ywing');
    expect(fighterSilhouetteKind('awing')).toBe('awing');
    expect(fighterSilhouetteKind('falcon')).toBe('falcon');
    expect(fighterSilhouetteKind('shuttle')).toBe('shuttle');
    expect(fighterSilhouetteKind('unknown', 'xwing')).toBe('xwing');
  });

  it('computes relative heading yaw from ship frame velocity', () => {
    const level = { at: [0, 0, 0], yaw: 0, pitch: 0 };
    expect(relativeYaw([0, 0, -20], level)).toBeCloseTo(0, 6);
    expect(relativeYaw([20, 0, 0], level)).toBeCloseTo(-Math.PI / 2, 6);
  });
});

describe('live tactical snapshot and damage telemetry', () => {
  it('tracks enemy capitals, distinct fighter shapes, friendly squadrons, bolts, shields and damage', () => {
    const watch = createWatch();
    const fight = createFight(watch);
    fight.arm(SIDE, { range: 4800, squadron: 3 });
    watch.spawn('command');
    fight.nextTarget();
    addFriend(fight.battle, { id: 'tie-1', kind: 'tie', at: [100, -60, -200], target: 'moncal-1' });
    watch.step(0.05);
    fight.step(0.05);

    const snap = tacticalSnapshot(watch, fight);
    expect(snap.capitals).toHaveLength(3);
    expect(snap.enemyFighters).toHaveLength(3);
    expect(snap.enemyFighters.every((f) => f.shape === 'xwing')).toBe(true);
    expect(snap.friendlyCraft).toHaveLength(1);
    expect(snap.friendlyCraft[0].shape).toBe('tie');
    expect(snap.targetInfo).toMatchObject({ id: 'moncal-1', name: 'Home One', hullPct: 100 });
    expect(snap.own.shieldUp).toBe(true);
    expect(snap.own.shieldShare).toBe(1);
    expect(holoReadout(snap)).toContain('Home One');
    expect(holoReadout(snap)).toContain('Shields 100%');

    // Damage shields and engines: reflected immediately in shieldState and snapshot.
    watch.holder.hurt('shields', 1000);
    watch.holder.hurt('engines', 1000);
    const dmg = shieldState(watch.ship(), fight);
    expect(dmg.shieldUp).toBe(false);
    expect(dmg.damagedSystems.some((s) => s.id === 'engines' && s.out)).toBe(true);
    expect(holoReadout(tacticalSnapshot(watch, fight))).toContain('Shields down');
  });

  it('includes the player’s flown craft with starboard-matching Three.js yaw', () => {
    const watch = createWatch();
    const fight = createFight(watch);
    // Fighter flying straight starboard (+X in world: yaw +π/2) needs Three.js rotation.y = −π/2.
    watch.fighter = { at: [250, -120, -600], yaw: Math.PI / 2, pitch: 0, speed: 120 };
    watch.launchCraft = 'interceptor';
    const snap = tacticalSnapshot(watch, fight);
    const player = snap.friendlyCraft.find((c) => c.player);
    expect(player).toBeDefined();
    expect(player.kind).toBe('interceptor');
    expect(player.shape).toBe('interceptor');
    expect(player.yaw).toBeCloseTo(-Math.PI / 2, 5);
  });

  it('enforces minimum radial standoff clearance so hostiles never clip inside the flagship or shield', () => {
    const watch = createWatch();
    const fight = createFight(watch);
    fight.arm(SIDE, { range: 200, squadron: 2 });
    const snap = tacticalSnapshot(watch, fight, { range: HOLO_SCALES[2] });
    const minR = snap.own.length * 0.64;
    expect(snap.own.length).toBeCloseTo(0.44, 5);
    expect(snap.capitals.length).toBeGreaterThan(0);
    expect(snap.enemyFighters.length).toBeGreaterThan(0);
    for (const c of snap.capitals) {
      expect(Math.hypot(c.pos[0], c.pos[2])).toBeGreaterThanOrEqual(minR - 1e-6);
    }
    for (const f of snap.enemyFighters) {
      expect(Math.hypot(f.pos[0], f.pos[2])).toBeGreaterThanOrEqual(minR - 1e-6);
    }
  });

  it('marks by: fighter bolts as friendly empire tracers on the holotable', () => {
    const watch = createWatch();
    const fight = createFight(watch);
    fight.battle.bolts.push(
      { kind: 'fighter', by: 'fighter', at: [0, 0, -400], velocity: [0, 0, -900] },
      { kind: 'heavy', by: 'foe', at: [100, 0, -400], velocity: [0, 0, 600] },
    );
    const snap = tacticalSnapshot(watch, fight);
    expect(snap.bolts.find((b) => b.kind === 'fighter')?.side).toBe('empire');
    expect(snap.bolts.find((b) => b.kind === 'heavy')?.side).toBe('hostile');
  });
});
