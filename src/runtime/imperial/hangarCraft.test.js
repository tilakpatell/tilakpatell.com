import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { HULLS } from '../../data/hulls';
import { BERTHS, FIGHTER_BOX, berthsOf, fitFighter, mountOf, solidAt } from './berths';
import { BAY, ROOMS } from './shipPlan';
import { fighters } from './fighters';
import { ADVANCED_BOX, BERTH_ASSIGNMENTS, CRAFT, INTERCEPTOR_BOX, MARGIN, berthNear, berthPrompt, buildHangarBerths, footprintOf, mayLaunch, solidAtCraft } from './hangarCraft';

// a point `along` the nose and `lateral` across it (to the craft's right of its nose), from a berth's ball
const at = (b, along, lateral) => [b.position[0] + b.forward[0] * along + b.forward[2] * lateral, b.position[2] + b.forward[2] * along - b.forward[0] * lateral];
// a matrix's (column-major, three.js's order) image of a point, and a box's eight corners (./berths.test.js's)
const apply = (m, [x, y, z]) => [0, 1, 2].map((i) => m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i]);
const corners = ({ min, max }) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]]);
// a berthed craft's box at its true size, stood and turned on its berth as ./berths.js's mountOf stands the TIE
const plan = (berth, kind) => {
  const box = CRAFT[kind].box;
  return corners(box).map((p) => apply(mountOf(berth, fitFighter(box, HULLS[kind].metres)), p));
};
const span = (pts, i) => [Math.min(...pts.map((p) => p[i])), Math.max(...pts.map((p) => p[i]))];

describe('the hangar’s craft', () => {
  const berths = buildHangarBerths();

  it('keeps every berth where ./berths.js stands it, and everything berthsOf gave', () => {
    const plain = berthsOf();
    expect(berths).toHaveLength(8);
    berths.forEach((b, i) => {
      expect(b.position).toEqual(plain[i].position);
      expect(b.forward).toEqual(plain[i].forward);
      expect(b.yaw).toBe(plain[i].yaw);
      expect(b.boarding).toEqual(plain[i].boarding);
      expect(b.index).toBe(i);
    });
    expect(BERTHS.x).toBe(9.78);
    expect(BERTHS.rows).toEqual([-22.2, -9.4, 3.4, 16.2]);
    expect(BERTHS.turn).toBe(0.72);
  });

  it('names each craft once, by the ids HULLS and the launch rules use', () => {
    expect(Object.keys(CRAFT).sort()).toEqual(['interceptor', 'tie', 'tieadvanced']);
    for (const kind of Object.keys(CRAFT)) expect(HULLS[kind]).toBeDefined();
    expect(CRAFT.tie.box).toBe(FIGHTER_BOX);
    for (const a of BERTH_ASSIGNMENTS) expect(CRAFT[a.kind]).toBeDefined();
  });

  it('racks Lord Vader’s TIE Advanced x1 at port-fore, on the plan’s player berth', () => {
    const v = berths[0];
    expect(v).toMatchObject({ id: 'vader-tie-advanced', kind: 'tieadvanced', owner: 'vader', label: 'Vader’s TIE Advanced x1' });
    expect(v.metres).toBe(HULLS.tieadvanced.metres);
    expect(v.metres).toBe(9.2);
    expect(v.position[0]).toBe(-9.78);
    // the foremost row (the aperture is fore, −z)
    expect(v.position[2]).toBe(Math.min(...berths.map((b) => b.position[2])));
    // shipPlan.js's BAY: the player's berth is `hangar-port-0`, his room's port rack, the row at −22.2,
    // at the same place in the hull's frame (his room's origin plus the berth's place in it)
    expect(BAY.player).toBe('hangar-port-0');
    const p = BAY.berths.find((b) => b.id === BAY.player);
    const room = ROOMS.hangar.at;
    expect(p.room).toBe('hangar');
    expect(p.at[0]).toBeCloseTo(room[0] + v.position[0], 6);
    expect(p.at[2]).toBeCloseTo(room[2] + v.position[2], 6);
    expect(Math.abs(p.turn)).toBeCloseTo(BERTHS.turn, 2);
  });

  it('racks the Admiral’s flight lead at starboard-fore', () => {
    const p = berths[4];
    expect(p).toMatchObject({ id: 'piett-tie-fighter', kind: 'tie', owner: 'piett', label: 'TIE/ln Fighter (Flight Lead)' });
    expect(p.metres).toBe(HULLS.tie.metres);
    expect(p.metres).toBe(7.5);
    expect(p.position).toEqual([9.78, BERTHS.body, -22.2]);
  });

  it('fills the other six with TIE/ln fighters, the aft berths too, as the plan’s squadrons have it', () => {
    const rest = berths.filter((b) => b.index !== 0 && b.index !== 4);
    expect(rest).toHaveLength(6);
    for (const b of rest) {
      expect(b.kind).toBe('tie');
      expect(b.owner).toBe('wing');
      expect(b.metres).toBe(HULLS.tie.metres);
    }
    expect(berths[3].position[2]).toBe(16.2);
    expect(berths[7].position[2]).toBe(16.2);
    // (the Interceptors are squadron 1, the port hall's: none of his room's berths)
    expect(berths.some((b) => b.kind === 'interceptor')).toBe(false);
    expect(new Set(berths.map((b) => b.id)).size).toBe(8);
    expect(BERTH_ASSIGNMENTS.map((a) => a.berth)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('measures every craft off its own file and its own row in the table', () => {
    for (const kind of Object.keys(CRAFT)) {
      const f = footprintOf(kind), m = HULLS[kind].metres;
      // nothing reaches past half its row's metres either way, or out
      expect(Math.min(f.along[0], f.ball[0])).toBeGreaterThanOrEqual(-m / 2 - 1e-9);
      expect(Math.max(f.along[1], f.ball[1])).toBeLessThanOrEqual(m / 2 + 1e-9);
      expect(f.wing[1]).toBeLessThanOrEqual(m / 2 + 1e-9);
      expect(f.wing[0]).toBeLessThan(f.wing[1]);
    }
    expect(() => footprintOf('xwing')).toThrow();
  });

  // How the two files were measured (they are on main; this worktree leaves public/ out): each read with
  //   git show origin/main:public/models/imperial/tie-advanced.glb > <a temp file outside the repo>
  // (and tie-interceptor.glb), then opened with @gltf-transform/core's NodeIO, its extensions and the
  // meshopt decoder, every POSITION of every mesh taken through its node's world matrix, and the min and
  // max kept; the plan was binned (a cell a 48th of the span across, a 40th of the length along) to find
  // the panels and the ball. The temp files were deleted after. The TIE's FIGHTER_BOX read the same way
  // gives back ./berths.js's numbers to the millimetre, so the method is the one that measured it.
  it('stands the Advanced and the Interceptor at their files’ measured sizes', () => {
    expect(ADVANCED_BOX).toEqual({ min: [-2.894, -1.686, -2.58], max: [2.894, 1.685, 2.58] });
    expect(INTERCEPTOR_BOX).toEqual({ min: [-3.424, -2.639, -3.65], max: [3.424, 2.64, 3.65] });
    const size = (box, m) => box.max.map((v, i) => (v - box.min[i]) * fitFighter(box, m).scale);
    // the Advanced: its span is its row (9.2 m), 8.2 m long, 5.4 m tall
    const a = size(ADVANCED_BOX, HULLS.tieadvanced.metres);
    expect(a[0]).toBeCloseTo(9.2, 6);
    expect(a[2]).toBeCloseTo(8.2, 1);
    expect(a[1]).toBeCloseTo(5.36, 2);
    // the Interceptor: its length is its row (9.6 m), 9.0 m across
    const i = size(INTERCEPTOR_BOX, HULLS.interceptor.metres);
    expect(i[2]).toBeCloseTo(9.6, 6);
    expect(i[0]).toBeCloseTo(9.0, 1);
  });
});

describe('the craft at their true size on the berths', () => {
  const berths = buildHangarBerths();
  const [, , depth] = ROOMS.hangar.size;
  const WALL = ROOMS.hangar.size[0] / 2; // 18.4: the room's side walls
  const LANE = 15; // the wall-side walking lane, ./berths.test.js's
  // along each rack, the gap between one berth's craft and the next (metres, by the turned boxes)
  const gaps = () => [-1, 1].flatMap((side) => {
    const rack = berths.filter((b) => Math.sign(b.position[0]) === side).sort((a, b) => a.position[2] - b.position[2]);
    return rack.slice(1).map((b, k) => ({ between: [rack[k].index, b.index], gap: span(plan(b, b.kind), 2)[0] - span(plan(rack[k], rack[k].kind), 2)[1] }));
  });

  it('keeps every berthed craft inside the room, fore and aft and to the walls', () => {
    for (const b of berths) {
      const pts = plan(b, b.kind);
      expect(Math.max(...pts.map((p) => Math.abs(p[0])))).toBeLessThan(WALL);
      expect(span(pts, 2)[0]).toBeGreaterThan(-depth / 2);
      expect(span(pts, 2)[1]).toBeLessThan(depth / 2);
      // it stands on the deck, as the TIE does
      expect(span(pts, 1)[0]).toBeCloseTo(0, 6);
    }
  });

  it('keeps every TIE/ln berth clear of the wall-side lane, and TIE/ln neighbours more than 2 m apart', () => {
    for (const b of berths.filter((q) => q.kind === 'tie')) expect(Math.max(...plan(b, 'tie').map((p) => Math.abs(p[0])))).toBeLessThan(LANE);
    for (const { between, gap } of gaps()) if (between.every((i) => berths[i].kind === 'tie')) expect(gap).toBeGreaterThan(2);
  });

  // A shortfall, reported on #3001 and left as it is: the berths were measured for the 7.24 m TIE/ln, and the
  // brief moves none. The Advanced on berth 0, by its turned box, reaches 15.94 m out (0.94 m into the 15 m
  // wall-side lane, 2.46 m inside the wall) and comes within 1.63 m of the TIE on berth 1 (the TIE/ln's
  // berths keep more than 2 m). By every vertex of the file the same placing reaches 15.63 m out and keeps
  // 2.09 m from berth 1's TIE: into the lane by 0.63 m either way.
  it('measures the Advanced on berth 0 at its true size: into the wall-side lane, near its neighbour', () => {
    const v = berths[0];
    const pts = plan(v, 'tieadvanced');
    expect(Math.max(...pts.map((p) => Math.abs(p[0])))).toBeCloseTo(15.94, 2);
    expect(gaps().find((g) => g.between[0] === 0 && g.between[1] === 1).gap).toBeCloseTo(2.11, 2);
    // fore, 1.83 m from the room's fore wall
    expect(span(pts, 2)[0] + depth / 2).toBeCloseTo(1.83, 2);
    // and the walker's footprint (the file's panels and ball) leaves its boarding place and the flight line open
    expect(solidAtCraft(v.boarding[0], v.boarding[2], berths)).toBe(false);
  });

  // Why the Interceptors stand in the port hall and not here: on an aft berth (as #3511's first draft had
  // them) the turned box reaches 16.33 m out and comes within 1.16 m of the TIE on the berth ahead (by
  // every vertex: 16.03 m out, 1.62 m apart). Reported with the Advanced's; nothing is placed on it.
  it('would not clear an aft berth with an Interceptor on it', () => {
    const b = berths[3];
    const pts = plan(b, 'interceptor');
    expect(Math.max(...pts.map((p) => Math.abs(p[0])))).toBeCloseTo(16.33, 2);
    expect(span(pts, 2)[0] - span(plan(berths[2], 'tie'), 2)[1]).toBeCloseTo(1.65, 2);
  });
});

describe('a walker beside a berth', () => {
  const berths = buildHangarBerths();

  it('finds the berth whose boarding place is nearest, within reach', () => {
    for (const b of berths) expect(berthNear(berths, b.boarding[0], b.boarding[2])).toBe(b);
    const v = berths[0];
    expect(berthNear(berths, v.boarding[0] + 2, v.boarding[2])).toBe(v);
    expect(berthNear(berths, v.boarding[0] + 3, v.boarding[2])).toBeNull();
    expect(berthNear(berths, v.boarding[0] + 3, v.boarding[2], 3.5)).toBe(v);
    // the flight line's middle is near no berth
    expect(berthNear(berths, 0, 0)).toBeNull();
    expect(berthNear([], 0, 0)).toBeNull();
  });

  it('offers Lord Vader his own fighter, and anyone else only a look at it', () => {
    const v = berths[0];
    expect(berthPrompt(v, 'vader')).toBe('Launch Vader’s TIE Advanced x1');
    expect(berthPrompt(v, 'piett')).toBe('Vader’s TIE Advanced x1');
    expect(berthPrompt(v, undefined)).toBe('Vader’s TIE Advanced x1');
    expect(mayLaunch(v, 'piett')).toBe(false);
  });

  it('offers the Admiral his flight lead, and the wing’s craft to either', () => {
    const p = berths[4];
    expect(berthPrompt(p, 'piett')).toBe('Launch TIE/ln Fighter');
    expect(berthPrompt(p, 'vader')).toBe('TIE/ln Fighter (Flight Lead)');
    expect(berthPrompt(berths[1], 'vader')).toBe('Launch TIE/ln Fighter');
    expect(berthPrompt(berths[1], 'piett')).toBe('Launch TIE/ln Fighter');
    expect(berthPrompt(berths[7], 'vader')).toBe('Launch TIE/ln Fighter');
    expect(berthPrompt(berths[7], 'stranger')).toBe('TIE/ln Fighter');
    expect(berthPrompt(null, 'vader')).toBeNull();
  });
});

describe('the craft’s footprints on the deck', () => {
  const berths = buildHangarBerths();

  it('keeps a walker out of the TIE/ln’s wings and ball exactly where ./berths.js did', () => {
    const allTie = berths.map((b) => ({ ...b, kind: 'tie' }));
    let differ = 0, solid = 0;
    for (let x = -18; x <= 18; x += 0.173) {
      for (let z = -29; z <= 30; z += 0.191) {
        const a = solidAt(x, z), b = solidAtCraft(x, z, allTie);
        if (a !== b) differ++;
        if (a) solid++;
      }
    }
    expect(solid).toBeGreaterThan(500);
    expect(differ).toBe(0);
  });

  it('leaves every boarding place, and the flight line, clear to walk', () => {
    for (const b of berths) expect(solidAtCraft(b.boarding[0], b.boarding[2], berths)).toBe(false);
    for (let z = -29; z <= 30; z += 0.5) expect(solidAtCraft(0, z, berths)).toBe(false);
  });

  it('stops a walker at the TIE Advanced’s panels and the body that fills between them', () => {
    const v = berths[0], f = footprintOf('tieadvanced');
    const mid = (f.wing[0] + f.wing[1]) / 2;
    // the panels, either side, along their whole length
    for (const along of [f.along[0] + 0.1, 0, f.along[1] - 0.1]) {
      expect(solidAtCraft(...at(v, along, mid), berths)).toBe(true);
      expect(solidAtCraft(...at(v, along, -mid), berths)).toBe(true);
    }
    // the ball, and the swept pylons out towards the panels
    expect(solidAtCraft(...at(v, 0, 0), berths)).toBe(true);
    expect(solidAtCraft(...at(v, 1, f.wing[0] - MARGIN - 0.1), berths)).toBe(true);
    // beyond the panels' tips, between them: open
    expect(solidAtCraft(...at(v, f.along[1] + MARGIN + 0.1, 0), berths)).toBe(false);
  });

  it('stops a walker at the Interceptor’s dagger panels and its aft ball, and leaves the air between the daggers open', () => {
    // (on a berth of its own, as the port hall will stand it)
    const b = { ...berths[3], kind: 'interceptor' };
    const f = footprintOf('interceptor');
    const mid = (f.wing[0] + f.wing[1]) / 2;
    expect(solidAtCraft(...at(b, 0, mid), [b])).toBe(true);
    expect(solidAtCraft(...at(b, f.along[1] - 0.1, -mid), [b])).toBe(true);
    // the ball, aft of the box's middle
    expect(f.ball[1]).toBeLessThan(0);
    expect(solidAtCraft(...at(b, (f.ball[0] + f.ball[1]) / 2, 0), [b])).toBe(true);
    // ahead of the ball, between the daggers: open
    expect(solidAtCraft(...at(b, f.ball[1] + MARGIN + 0.6, 0), [b])).toBe(false);
    expect(solidAtCraft(...at(b, 0, f.wing[1] + MARGIN + 0.2), [b])).toBe(false);
  });
});

describe('fighters scene insertion order', () => {
  const makeSceneRoot = () => {
    const root = new T.Group();
    const mesh = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial());
    root.add(mesh);
    return { scene: root };
  };

  it('adds hangar fighter meshes strictly in berth-kind order regardless of load resolution order', async () => {
    const run = async (delays) => {
      const scene = new T.Scene();
      const made = await fighters(scene, {
        load: (url) =>
          new Promise((resolve) => {
            const isAdv = url.includes('advanced');
            setTimeout(() => resolve(makeSceneRoot()), isAdv ? delays.adv : delays.tie);
          }),
      });
      const names = scene.children.map((m) => m.name);
      made.dispose();
      return names;
    };
    const tieFirst = await run({ tie: 1, adv: 25 });
    const advFirst = await run({ tie: 25, adv: 1 });
    expect(tieFirst).toEqual(['hangar-fighter-advanced', 'hangar-fighter']);
    expect(advFirst).toEqual(tieFirst);
  });
});
