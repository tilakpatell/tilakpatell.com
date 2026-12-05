import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CAPITAL_WAIT, STAR_DESTROYER, createSetPieces, destroyerSpot } from './setpieces';
import { ARRIVAL, arrivalHeading } from './capitalRules';
import { FOV, chaseDist } from './flight';
import { GOALS, SOLIDS, parkAt } from './ship';
import { ORDER } from './layout';
import { RIFT_R } from './nav';

const clear = (spot) => SOLIDS.every((o) => Math.hypot(spot[0] - o.at[0], spot[1] - o.at[1], spot[2] - o.at[2]) > o.r + STAR_DESTROYER * 0.6);

describe('where the Star Destroyer drops in', () => {
  it('ahead of the ship, below it and off to the side asked, in open space', () => {
    const ship = { x: 0, y: 0, z: 1000, heading: 0 }; // facing −z, nothing near
    const [x, y, z] = destroyerSpot(ship, 1, []);
    expect(z).toBeCloseTo(1000 - ARRIVAL.ahead, 6);
    expect(x).toBeCloseTo(ARRIVAL.aside, 6);
    expect(y).toBeCloseTo(-ARRIVAL.below, 6);
  });

  it('comes in whole in the chase camera’s frame, its tower under your eye: its deck seen from above, not a slab edge on', () => {
    // (the camera: chaseDist behind the ship and a little above, 34° tall, on a 16:9 screen)
    const back = chaseDist();
    const tan = Math.tan((FOV * Math.PI) / 360);
    const aspect = 16 / 9;
    for (const side of [-1, 1]) {
      const ship = { x: 0, y: 0, z: 1000, heading: 0 };
      const at = destroyerSpot(ship, side, []);
      const h = arrivalHeading(ship.heading, side);
      // its nose and stern, and its middle, as the camera sees them
      const nose = [-Math.sin(h), -Math.cos(h)];
      for (const k of [-0.5, 0, 0.5]) {
        const px = at[0] + nose[0] * STAR_DESTROYER * k;
        const depth = ship.z + back - (at[2] + nose[1] * STAR_DESTROYER * k);
        expect(depth).toBeGreaterThan(0);
        expect(Math.abs(px / depth), `${side} ${k}`).toBeLessThan(tan * aspect * 0.9); // (inside the frame's width, with a margin)
      }
      // looked down on: its bridge tower (its top about a seventh of its length over its middle) under your eye
      expect(ship.y - at[1]).toBeGreaterThan(STAR_DESTROYER * 0.15);
      // its bow turned toward you from straight across your way
      const across = Math.abs(nose[0]);
      expect(across).toBeLessThan(0.95);
      expect(nose[1]).toBeGreaterThan(0); // (+z: back toward the ship, which faces −z)
    }
  });

  it('never inside a station, planet or the sun, parked at any of them, either side', () => {
    for (const id of ORDER) {
      if (!GOALS[id]) continue;
      const p = parkAt(id);
      for (const side of [-1, 1]) expect(clear(destroyerSpot({ ...p, y: p.y }, side)), `${id} ${side}`).toBe(true);
    }
  });

  it('keeps clear of whatever solids it is given, not the universe map\'s', () => {
    // a galaxy system: its planet at the middle, the ship just off it
    const planet = { id: 'planet', at: [0, 0, 0], r: 40 };
    const ship = { x: 0, y: 14, z: 90, heading: 0 }; // facing −z: 28 ahead is 62 out, inside the planet's half-length margin
    for (const side of [-1, 1]) {
      const p = destroyerSpot(ship, side, [planet]);
      expect(Math.hypot(p[0], p[1], p[2])).toBeGreaterThan(planet.r + STAR_DESTROYER * 0.6);
    }
  });
});

describe('the rift', () => {
  // (the set pieces' glow is drawn on a canvas: a stand-in, in Node)
  const canvas = () => ({ getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) });
  afterEach(() => vi.unstubAllGlobals());
  const piecesWith = (solids) => {
    vi.stubGlobal('document', { createElement: canvas });
    return createSetPieces(new THREE.Group(), { fleet: { loaded: () => false, want() {}, make: () => null }, solids: () => solids });
  };

  it('opens clear of what is solid there now (the frame’s solids, not the map’s), and not at all with no room', () => {
    // (far out, nowhere near the map's own solids, facing −z)
    const ship = { x: 1e6, y: 0, z: 0, heading: 0 };
    const open = piecesWith([]);
    expect(open.rift(ship)).toBe(true);
    expect(open.riftAt.distanceTo(new THREE.Vector3(ship.x, ship.y, ship.z))).toBeLessThan(100);
    // a generated planet across the way, and a moon off to one side
    const moon = { id: 'E:9,0:1:p1', at: [1e6 + 12, 0, -35], r: 3 };
    for (let k = 0; k < 10; k++) {
      const beside = piecesWith([moon]);
      expect(beside.rift(ship)).toBe(true);
      expect(beside.riftAt.distanceTo(new THREE.Vector3(...moon.at))).toBeGreaterThan(moon.r + RIFT_R);
    }
    expect(piecesWith([{ id: 'E:9,0:1:p0', at: [1e6, 0, -55], r: 200 }]).rift(ship)).toBe(false);
    expect(SOLIDS.every((o) => Math.hypot(ship.x - o.at[0], ship.y - o.at[1], ship.z - o.at[2]) > o.r + 1000)).toBe(true);
  });
});

describe('the rift’s life and size', () => {
  const canvas = () => ({ getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) });
  afterEach(() => vi.unstubAllGlobals());
  const camera = new THREE.PerspectiveCamera();
  // the set pieces in a group, the rift's mesh (the one at riftAt) and a clock to run them by
  const made = (solids = []) => {
    vi.stubGlobal('document', { createElement: canvas });
    const group = new THREE.Group();
    const p = createSetPieces(group, { fleet: { loaded: () => false, want() {}, make: () => null }, solids: () => solids });
    const t = { now: 0 };
    p.run = (s) => {
      for (let k = 0; k < Math.round(s / 0.25); k++) p.update(0.25, (t.now += 0.25), camera);
    };
    p.mesh = () => group.children.find((c) => c.position === p.riftAt);
    return p;
  };
  const ship = { x: 1e6, y: 0, z: 0, heading: 0 };
  const off = (at, d) => ({ x: at.x + d, y: at.y, z: at.z, heading: 0 });

  it('keeps today’s life and size unless asked', () => {
    const p = made();
    expect(p.rift(ship)).toBe(true);
    p.run(10);
    const at = p.riftAt.clone();
    expect(p.mesh().scale.x).toBeCloseTo(RIFT_R * 2, 6);
    expect(p.riftInside(off(at, RIFT_R * 0.8 - 0.1))).toBe(true);
    expect(p.riftInside(off(at, RIFT_R * 0.8 + 0.1))).toBe(false);
    p.run(9.5);
    expect(p.riftAt).not.toBeNull();
    p.run(1);
    expect(p.riftAt).toBeNull();
  });

  it('holds open a minute, larger, where it’s told, and closes when it’s asked to', () => {
    const p = made();
    expect(p.rift(ship, { life: 60, r: 12, at: [1e6, 0, -170] })).toBe(true);
    expect(p.riftAt.toArray()).toEqual([1e6, 0, -170]);
    p.run(30);
    const at = p.riftAt.clone();
    expect(p.mesh().scale.x).toBeCloseTo(24, 6);
    expect(p.riftInside(off(at, 9.5))).toBe(true);
    expect(p.riftInside(off(at, 9.7))).toBe(false);
    expect(p.rift(ship)).toBe(false); // (one at a time)
    p.run(29.25);
    expect(p.riftAt).not.toBeNull();
    p.run(1);
    expect(p.riftAt).toBeNull();
    // (a rift after it is today's again)
    expect(p.rift(ship)).toBe(true);
    p.run(5);
    expect(p.mesh().scale.x).toBeCloseTo(RIFT_R * 2, 6);
    const q = made();
    q.rift(ship, { life: 60, r: 12, at: [1e6, 0, -170] });
    q.run(5);
    q.closeRift();
    q.run(1);
    expect(q.riftAt).toBeNull();
  });

  it('opens a larger one clear of what’s solid by its own size, where it isn’t told', () => {
    // (a moon the rift's own size would clear, 15.6 off its nearest spots, but not one of 12 with room to spare)
    const moon = { id: 'E:9,0:1:p1', at: [1e6, 0, -45], r: 3 };
    for (let k = 0; k < 10; k++) {
      const p = made([moon]);
      expect(p.rift(ship, { r: 12 })).toBe(true);
      expect(p.riftAt.distanceTo(new THREE.Vector3(...moon.at))).toBeGreaterThan(moon.r + 12 + 6);
    }
  });
});

describe('a comet’s close pass', () => {
  const canvas = () => ({ getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) });
  afterEach(() => vi.unstubAllGlobals());
  const camera = new THREE.PerspectiveCamera();
  const made = () => {
    vi.stubGlobal('document', { createElement: canvas });
    const p = createSetPieces(new THREE.Group(), { fleet: { loaded: () => false, want() {}, make: () => null }, solids: () => [] });
    p.run = (s) => {
      for (let k = 0; k < Math.round(s / 0.25); k++) p.update(0.25, k * 0.25, camera);
    };
    return p;
  };
  const ship = { x: 1e6, y: 0, z: 0, heading: 0 };

  it('flies the pass it’s handed, its own while it goes, and ends only its own', () => {
    const p = made();
    const pass = { from: [1e6 - 300, 40, -50], vel: [40, 0, 0], closest: [1e6 + 300, 40, -50], life: 30 };
    const c = p.comet(ship, { pass });
    expect(c.going).toBe(true);
    p.run(5);
    expect(p.cometAt.toArray().map((v) => +v.toFixed(6))).toEqual([1e6 - 300 + 200, 40, -50]);
    p.run(10);
    expect(p.cometAt.distanceTo(new THREE.Vector3(...pass.closest))).toBeLessThan(1e-6);
    // (another comet takes it over: this one's over, and its end leaves the other be)
    const d = p.comet(ship);
    expect(c.going).toBe(false);
    c.end();
    expect(p.cometAt).not.toBeNull();
    d.end();
    expect(p.cometAt).toBeNull();
    // (left to run, over at its life)
    const e = p.comet(ship, { pass });
    p.run(30.25);
    expect(e.going).toBe(false);
    expect(p.cometAt).toBeNull();
  });

  it('crosses well away from you, as today, unless handed a pass', () => {
    const p = made();
    p.comet(ship);
    p.run(0.25);
    const d = p.cometAt.distanceTo(new THREE.Vector3(ship.x, ship.y, ship.z));
    expect(d).toBeGreaterThan(120);
    expect(d).toBeLessThan(200);
  });
});

describe('the capital ship comes as itself', () => {
  const canvas = () => ({ getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, clearRect() {} }) });
  afterEach(() => vi.unstubAllGlobals());
  const camera = new THREE.PerspectiveCamera();
  const ship = { x: 1e6, y: 0, z: 0, heading: 0, speed: 0 };
  // a fleet whose Star Destroyer is a model, here once `here` is set; till then
  // make() hands out its stand-in built in code, a box taller than the model
  const fleetOf = () => {
    const f = { here: false, wanted: [], made: [] };
    return Object.assign(f, {
      isModel: (kind) => kind === 'destroyer',
      loaded: (kind) => kind === 'destroyer' && f.here,
      want(kinds) {
        f.wanted.push(...kinds);
      },
      make() {
        const group = new THREE.Group();
        group.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, f.here ? 0.2 : 0.4, 1), new THREE.MeshBasicMaterial()));
        const m = { group, model: f.here, update() {}, dispose() {} };
        f.made.push(m);
        return m;
      },
    });
  };
  const made = (fleet, hulls = null) => {
    vi.stubGlobal('document', { createElement: canvas });
    const group = new THREE.Group();
    const p = createSetPieces(group, { fleet, solids: () => [], hulls });
    p.group = group;
    p.run = (seconds) => {
      for (let k = 0; k < Math.round(seconds / 0.25); k++) p.update(0.25, k * 0.25, camera, ship);
    };
    return p;
  };
  const drawn = (p) => p.group.children.filter((o) => o.isGroup && o.visible && o.children[0]?.isMesh && o.children[0].geometry.type === 'BoxGeometry');

  it('waits for its model, and comes as it once it’s here', () => {
    const fleet = fleetOf();
    const p = made(fleet);
    expect(p.destroyer(ship)).toBeNull();
    expect(fleet.wanted).toContain('destroyer');
    p.run(3);
    expect(p.destroyer(ship)).toBeNull();
    expect(fleet.made).toHaveLength(0);
    fleet.here = true;
    expect(p.destroyer(ship)).not.toBeNull();
    expect(fleet.made.at(-1).model).toBe(true);
    expect(drawn(p)).toEqual([fleet.made.at(-1).group]);
  });

  it('waits for its hit shapes too, when it’s hit on them', () => {
    const fleet = fleetOf();
    fleet.here = true;
    let shapes = null;
    const asked = [];
    const p = made(fleet, { want: (kinds) => asked.push(...kinds), get: () => shapes });
    expect(p.destroyer(ship)).toBeNull();
    expect(asked).toContain('destroyer');
    shapes = { rays: { count: 0 } }; // (any hull: the rules seat nothing on an empty one)
    expect(p.destroyer(ship)).not.toBeNull();
  });

  it('a ship that’s only ever built comes at once', () => {
    const fleet = fleetOf();
    const p = made(fleet);
    expect(p.destroyer(ship, 'fedcruiser')).not.toBeNull();
  });

  it('comes as its stand-in once it has waited CAPITAL_WAIT for a model that never lands', () => {
    const fleet = fleetOf();
    const p = made(fleet);
    p.warm('destroyer');
    p.run(CAPITAL_WAIT - 1);
    expect(p.destroyer(ship)).toBeNull();
    p.run(1.25);
    expect(p.destroyer(ship)).not.toBeNull();
    expect(fleet.made.at(-1).model).toBe(false);
  });

  it('takes the model in place of its stand-in when it lands mid-fight, its parts on the model’s top', () => {
    const fleet = fleetOf();
    const p = made(fleet);
    p.warm('destroyer');
    p.run(CAPITAL_WAIT + 0.25);
    expect(p.destroyer(ship)).not.toBeNull();
    p.run(1); // (out of the jump: here)
    expect(p.capital.state).toBe('here');
    const standIn = fleet.made.at(-1);
    const dome = p.capital.parts[0].at[1] - p.capital.at[1];
    fleet.here = true;
    p.run(0.25);
    const model = fleet.made.at(-1);
    expect(model.model).toBe(true);
    expect(standIn.group.parent).toBeNull();
    expect(drawn(p)).toEqual([model.group]);
    // (the stand-in's top was 0.2 of its length over its middle, the model's 0.1: the domes come down with it)
    expect(p.capital.parts[0].at[1] - p.capital.at[1]).toBeCloseTo(dome - 0.1 * STAR_DESTROYER, 5);
    expect(p.destroyerHere).toBe(true);
  });
});
