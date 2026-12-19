import { describe, expect, it } from 'vitest';
import { Matrix4, Scene } from 'three';
import {
  ARCH_FIXTURES, LUMINAIRES, MULLIONS, PALPATINE_PAD, PLAN, STAIRS, bridgeFloor, bridgeWalkClear,
  buildBridgeArch, clearOfPad, inPit, padClearances, pitEdge, shadowAlpha,
} from './bridgeArch';
import { BRIDGE_FIXTURES, REPEATER } from './bridge';
import { unlit } from './deckLamps';
import { dressed } from './deckSurface';

const scan = { isTexture: true };

describe('the holocomm dais’s place on the bridge', () => {
  const [x, , z] = PALPATINE_PAD.at;
  it('stands port of the command walk, forward of the port pit, on the room’s own floor', () => {
    expect(x).toBe(-3.4);
    expect(z).toBe(-5.3);
    expect(PALPATINE_PAD.radius).toBe(0.85);
    expect(bridgeFloor(x, z)).toBe(true);
    expect(inPit(x, z)).toBe(false);
  });
  it('keeps clear of the walk, the pit, the repeater, the admiral, the holotable and the hull', () => {
    const c = padClearances();
    // the walk: |x| < 1.06, the dais’s inboard rim at x −2.55
    expect(c.walk).toBeCloseTo(3.4 - 0.85 - 1.06, 6);
    // the pit’s angled forward edge, z = −4.8 + (|x| − 1.2)·1.3/2.7: 1.405 m off it, less the radius
    expect(c.pit).toBeCloseTo(1.405 - 0.85, 2);
    expect(c.pit).toBeGreaterThan(0.5);
    expect(c.repeater).toBeGreaterThan(2.5);
    expect(c.piett).toBeGreaterThan(1.2);
    expect(c.holotable).toBeGreaterThan(4);
    // the hull: hypot(3.4, 5.3) + 0.85 = 7.15 against 7.91
    expect(c.hull).toBeCloseTo(7.91 - Math.hypot(3.4, 5.3) - 0.85, 6);
    for (const [what, metres] of Object.entries(c)) expect(metres, what).toBeGreaterThan(0.5);
  });
  it('reads the pit’s edge as the room draws it', () => {
    expect(pitEdge(1.2)).toBeCloseTo(-4.8);
    expect(pitEdge(3.9)).toBeCloseTo(-3.5);
    expect(pitEdge(5.4)).toBeCloseTo(-1.7);
    expect(inPit(3, 0)).toBe(true);
    expect(inPit(-3, 0)).toBe(true);
    expect(inPit(3, -4.5)).toBe(false);
    expect(inPit(0.5, 0)).toBe(false);
  });
  it('agrees with the room’s floor and its repeater’s foot', () => {
    expect(bridgeFloor(0, 5)).toBe(true);
    expect(bridgeFloor(3, 0)).toBe(false);
    expect(bridgeFloor(0, -8)).toBe(false);
    expect(bridgeFloor(REPEATER.x, REPEATER.z)).toBe(false);
    expect(bridgeFloor(6.5, 3)).toBe(true);
  });
  it('takes the dais’s foot and a margin off the floor, and nothing more', () => {
    expect(bridgeWalkClear(x, z)).toBe(false);
    expect(bridgeWalkClear(x + 0.9, z)).toBe(false);
    expect(clearOfPad(x + 1.06, z)).toBe(true);
    expect(bridgeWalkClear(-5.3, -4.2)).toBe(bridgeFloor(-5.3, -4.2));
    expect(bridgeWalkClear(0, 0)).toBe(true);
  });
});

describe('where one stands to face the dais', () => {
  const { x, z, yaw } = PALPATINE_PAD.stand;
  const [ax, , az] = PALPATINE_PAD.at;
  it('faces its centre in the room’s convention: yaw 0 looks down −z, +yaw turns to port', () => {
    const fwd = [-Math.sin(yaw), -Math.cos(yaw)];
    const to = [ax - x, az - z], d = Math.hypot(...to);
    expect(fwd[0]).toBeCloseTo(to[0] / d, 9);
    expect(fwd[1]).toBeCloseTo(to[1] / d, 9);
    expect(yaw).toBeCloseTo(Math.atan2(x - ax, z - az), 12);
    // the dais is to port and a little aft of the stand: a turn of a right angle and a little more
    expect(yaw).toBeGreaterThan(Math.PI / 2);
    expect(yaw).toBeLessThan((3 * Math.PI) / 4);
  });
  it('is clear floor for half a metre round, so a kneeling foot stays off the pit’s lip and the dais', () => {
    for (let k = 0; k <= 4; k++) {
      const r = (k / 4) * 0.5;
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        expect(bridgeWalkClear(x + Math.cos(a) * r, z + Math.sin(a) * r), `${r} m at ${a.toFixed(2)}`).toBe(true);
      }
    }
  });
  it('is within the dais’s reach, a pace off its rim, and clear of the admiral', () => {
    const d = Math.hypot(ax - x, az - z);
    expect(d).toBeLessThan(PALPATINE_PAD.reach);
    expect(d - PALPATINE_PAD.radius).toBeGreaterThan(0.5);
    expect(d - PALPATINE_PAD.radius).toBeLessThan(0.9);
    expect(Math.hypot(x - PLAN.piett.at[0], z - PLAN.piett.at[1])).toBeGreaterThan(1.2);
  });
});

describe('the arch’s plan', () => {
  it('hangs the wall lamps on the jambs and the aft cabinets, facing into the room', () => {
    expect(LUMINAIRES).toHaveLength(6);
    for (const l of LUMINAIRES) {
      const fx = Math.sin(l.yaw), fz = Math.cos(l.yaw);
      // (a lamp faces the room’s middle)
      expect(fx * -l.at[0] + fz * -l.at[2], l.id).toBeGreaterThan(0);
      expect(l.at[1] - l.h / 2, l.id).toBeGreaterThan(0.2);
      expect(l.at[1] + l.h / 2, l.id).toBeLessThan(3.6);
    }
  });
  it('puts each pit’s stair in its outboard aft corner, clear of the consoles and their chairs', () => {
    for (const s of STAIRS) {
      const inboard = Math.abs(s.x) - s.width / 2, outboard = Math.abs(s.x) + s.width / 2;
      expect(inboard).toBeGreaterThan(3.92 + 0.55);
      expect(outboard).toBeLessThan(PLAN.pit.outer);
      expect(s.top).toBe(PLAN.pit.aft);
      expect(s.foot).toBeGreaterThan(4.88 + 0.3);
      // a ship’s stair: steep, its risers under 25 cm
      expect(-PLAN.pit.floor / s.risers).toBeLessThan(0.25);
    }
  });
  it('leans the viewports’ struts alternately, as the bays’ trapezoids alternate, all beyond the walk', () => {
    expect(MULLIONS).toHaveLength(10);
    MULLIONS.forEach((m, i) => {
      expect(Math.abs(m.lean)).toBe(0.44);
      if (i) expect(Math.sign(m.lean)).toBe(-Math.sign(MULLIONS[i - 1].lean));
      expect(Math.hypot(m.at[0], m.at[2])).toBeGreaterThan(PLAN.hull + 0.8);
    });
    expect(MULLIONS[0].angle).toBeCloseTo(-MULLIONS[9].angle);
  });
  it('lights every lit face it draws from a row of the lamps’ table, adding two lights to the room', () => {
    const rows = [...BRIDGE_FIXTURES, ...ARCH_FIXTURES];
    expect(unlit(ARCH_FIXTURES)).toEqual([]);
    expect(unlit(rows)).toEqual([]);
    expect(ARCH_FIXTURES.map((f) => f.id)).toEqual(['arch-lamp-aft', 'arch-holocomm']);
    for (const l of LUMINAIRES) expect(rows.some((f) => f.id === l.fixture), l.id).toBe(true);
    // (the jambs’ lamps are the room’s own side lights, each within a metre or so of the wall they light)
    for (const l of LUMINAIRES.filter((x) => x.fixture.startsWith('side-'))) {
      const row = BRIDGE_FIXTURES.find((f) => f.id === l.fixture);
      expect(Math.sign(row.at[0]), l.id).toBe(Math.sign(l.at[0]));
      expect(Math.abs(Math.abs(row.at[0]) - Math.abs(l.at[0])), l.id).toBeLessThan(1);
    }
  });
  it('darkens a contact shadow fully under a foot and to nothing at its edge', () => {
    expect(shadowAlpha(0)).toBe(1);
    expect(shadowAlpha(0.55)).toBe(1);
    expect(shadowAlpha(1)).toBe(0);
    expect(shadowAlpha(0.8)).toBeGreaterThan(shadowAlpha(0.9));
  });
});

describe('building the arch', () => {
  const scene = new Scene();
  const arch = buildBridgeArch({ scene, scan, floors: [0, -1.7], fixtures: BRIDGE_FIXTURES });
  const meshes = [];
  arch.group.traverse((o) => { if (o.isMesh) meshes.push(o); });
  it('is one named group in the scene, left out of the room’s baked light', () => {
    expect(scene.children).toContain(arch.group);
    expect(arch.group.name).toBe('bridge-arch-hero');
    expect(arch.group.userData.roomLightExclude).toBe(true);
  });
  it('draws hundreds of parts as a few instanced meshes', () => {
    expect(arch.count()).toBeGreaterThan(450);
    expect(meshes.every((m) => m.isInstancedMesh)).toBe(true);
    expect(meshes.reduce((n, m) => n + m.count, 0)).toBe(arch.count());
    expect(meshes.length).toBeLessThan(40);
  });
  it('shades nothing flat, and rounds what is round in 16 steps or more', () => {
    for (const m of meshes) {
      expect(m.material.flatShading, m.geometry.type).toBeFalsy();
      const p = m.geometry.parameters ?? {};
      if (m.geometry.type === 'CylinderGeometry') expect(p.radialSegments).toBeGreaterThanOrEqual(16);
      if (m.geometry.type === 'TorusGeometry') expect(p.tubularSegments).toBeGreaterThanOrEqual(16);
      if (m.geometry.type === 'CircleGeometry') expect(p.segments).toBeGreaterThanOrEqual(16);
      if (m.geometry.type === 'LatheGeometry' || m.geometry.type === 'RingGeometry') expect(p.segments ?? p.thetaSegments).toBeGreaterThanOrEqual(64);
    }
  });
  it('turns the dais round, not as an octagon, and dresses its bronze with the scan', () => {
    const dais = meshes.find((m) => m.geometry.type === 'LatheGeometry');
    expect(dais.geometry.parameters.segments).toBe(96);
    expect(dressed(dais.material)).toBe('bare');
    // (nothing extruded, no polygon, stands on its footprint)
    const [px, , pz] = PALPATINE_PAD.at, at = new Matrix4();
    for (const m of meshes.filter((x) => x.geometry.type === 'ExtrudeGeometry')) {
      for (let i = 0; i < m.count; i++) {
        m.getMatrixAt(i, at);
        expect(Math.hypot(at.elements[12] - px, at.elements[14] - pz)).toBeGreaterThan(PALPATINE_PAD.radius + 0.1);
      }
    }
  });
  it('mounts the hologram on the dais’s lens', () => {
    expect(arch.mount.name).toBe('palpatine-mount');
    expect(arch.mount.position.toArray()).toEqual([PALPATINE_PAD.at[0], PALPATINE_PAD.mount, PALPATINE_PAD.at[2]]);
  });
  it('hands the room its fixtures and the arch’s together, and refuses an id the room has', () => {
    expect(arch.fixtures).toHaveLength(BRIDGE_FIXTURES.length + ARCH_FIXTURES.length);
    expect(() => buildBridgeArch({ scan, fixtures: [{ id: ARCH_FIXTURES[0].id }] })).toThrow(/already/);
  });
  it('dims its lit faces with the alarm and bleeds them toward its red', () => {
    const lum = (c) => c.r + c.g + c.b;
    arch.set({ white: 1 });
    const lit = lum(arch.faces.cool.color);
    arch.set({ white: 0.2, red: 1 });
    expect(lum(arch.faces.cool.color)).toBeLessThan(lit);
    expect(arch.faces.cool.color.r).toBeGreaterThan(arch.faces.cool.color.b);
  });
  it('leaves the scene as it found it', () => {
    arch.dispose();
    expect(scene.children).not.toContain(arch.group);
  });
});
