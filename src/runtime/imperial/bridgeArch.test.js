import { describe, expect, it } from 'vitest';
import { Color, Matrix4, Scene } from 'three';
import { ARCH_FIXTURES, LUMINAIRES, MULLIONS, STAIRS, buildBridgeArch, lampRows } from './bridgeArch';
import { BRIDGE_CREW, ENTRANCE, PAD, PIETT_POST, PLAN, VIEWPORTS } from './bridgePlan';
import { BRIDGE_FIXTURES } from './bridge';
import { unlit } from './deckLamps';
import { dressed } from './deckSurface';
import { FINISHES } from './interiorPbr';

const scan = { isTexture: true };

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
  it('puts each pit’s stair in its outboard aft corner, flush with the aft wall, clear of the consoles, the crew and Piett', () => {
    for (const s of STAIRS) {
      for (const c of BRIDGE_CREW) expect(Math.hypot(c.at[0] - s.x, c.at[1] - (s.top + s.foot) / 2), `${c.id} by ${s.id}`).toBeGreaterThan(1.5);
      expect(Math.hypot(PIETT_POST.x - s.x, PIETT_POST.z - s.top)).toBeGreaterThan(10);
      // (compact: no longer than its drop and a little over)
      expect(s.top - s.foot).toBeLessThan(-PLAN.pit.floor);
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
    expect(MULLIONS).toHaveLength(VIEWPORTS.bays + 1);
    MULLIONS.forEach((m, i) => {
      expect(Math.abs(m.lean)).toBe(VIEWPORTS.struts.lean);
      expect([m.foot, m.head]).toEqual([VIEWPORTS.sill, VIEWPORTS.header]);
      // (on the bays’ shared edges: half a bay off each bay’s middle)
      expect(m.angle / VIEWPORTS.step - 0.5).toBeCloseTo(Math.round(m.angle / VIEWPORTS.step - 0.5), 9);
      if (i) expect(Math.sign(m.lean)).toBe(-Math.sign(MULLIONS[i - 1].lean));
      expect(Math.hypot(m.at[0], m.at[2])).toBeGreaterThan(PLAN.hull + 0.8);
    });
    expect(MULLIONS[0].angle).toBeCloseTo(-MULLIONS[9].angle);
  });
  it('lights every lit face it draws from a row of the lamps’ table: the aft lamps a light each, the Emperor’s driven by his call', () => {
    const rows = [...BRIDGE_FIXTURES, ...ARCH_FIXTURES];
    expect(unlit(ARCH_FIXTURES)).toEqual([]);
    expect(unlit(rows)).toEqual([]);
    expect(ARCH_FIXTURES.map((f) => f.id)).toEqual(['arch-lamp-aft-port', 'arch-lamp-aft-starboard', 'arch-holocomm']);
    for (const l of LUMINAIRES) expect(rows.some((f) => f.id === l.fixture), l.id).toBe(true);
    // (the jambs’ lamps are the room’s own side lights, each within a metre or so of the wall they light)
    for (const l of LUMINAIRES.filter((x) => x.fixture.startsWith('side-'))) {
      const row = BRIDGE_FIXTURES.find((f) => f.id === l.fixture);
      expect(Math.sign(row.at[0]), l.id).toBe(Math.sign(l.at[0]));
      expect(Math.abs(Math.abs(row.at[0]) - Math.abs(l.at[0])), l.id).toBeLessThan(1);
    }
    // the Emperor’s lamp is made by his hologram, never by createLamps: one light at the pad
    expect(lampRows(rows).map((f) => f.id)).not.toContain('arch-holocomm');
    expect(lampRows(rows)).toHaveLength(rows.length - 1);
    const holo = ARCH_FIXTURES.find((f) => f.id === 'arch-holocomm');
    expect([holo.at[0], holo.at[2]]).toEqual([PAD.at[0], PAD.at[2]]);
    expect(holo.at[1]).toBeGreaterThan(1.5);
  });
  it('lights the aft door’s two lamps at their own jambs, never in the doorway', () => {
    const aft = ARCH_FIXTURES.filter((f) => f.id.startsWith('arch-lamp-aft'));
    expect(aft).toHaveLength(2);
    for (const f of aft) {
      const l = LUMINAIRES.find((x) => x.fixture === f.id);
      // outboard of the door’s clear opening, where nobody walks in, by the lamp it is
      expect(Math.abs(f.at[0]), f.id).toBeGreaterThan(ENTRANCE.half + 0.2);
      expect(Math.hypot(f.at[0] - l.at[0], f.at[2] - l.at[2]), f.id).toBeLessThan(0.3);
      // half the power the pair had as one light (2.4)
      expect(f.power).toBe(1.2);
    }
    // and the old one in the middle of the door at chest height is gone
    expect(ARCH_FIXTURES.some((f) => Math.abs(f.at[0]) < ENTRANCE.half && f.at[2] > 8)).toBe(false);
  });
});

describe('building the arch', () => {
  const scene = new Scene();
  const arch = buildBridgeArch({ scene, scan, floors: [0, -1.7], fixtures: BRIDGE_FIXTURES });
  const meshes = [];
  arch.group.traverse((o) => { if (o.isMesh) meshes.push(o); });
  it('is one named group in the scene, static architecture in the room’s baked light, with no black discs of its own', () => {
    expect(scene.children).toContain(arch.group);
    expect(arch.group.name).toBe('bridge-arch-hero');
    expect(arch.group.userData.roomLightExclude).toBeUndefined();
    expect(arch.group.userData.noLightmap).toBeUndefined();
    for (const m of meshes) expect(m.material.transparent && m.material.color?.getHex() === 0, m.geometry.type).toBeFalsy();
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
  it('turns the dais round, not as an octagon, and dresses its gunmetal with the scan', () => {
    const dais = meshes.find((m) => m.geometry.type === 'LatheGeometry');
    expect(dais.geometry.parameters.segments).toBe(96);
    expect(dressed(dais.material)).toBe('bare');
    // brushed gunmetal under a thin lacquer, never metal over the kit’s black (a cut-out)
    expect(dais.material.color.getHex()).toBe(new Color(FINISHES.burnished.colour).getHex());
    expect(FINISHES.burnished.colour).toBe(0x2c323b);
    expect(dais.material.clearcoat).toBe(0.08);
    // (nothing extruded, no polygon, stands on its footprint)
    const [px, , pz] = PAD.at, at = new Matrix4();
    for (const m of meshes.filter((x) => x.geometry.type === 'ExtrudeGeometry')) {
      for (let i = 0; i < m.count; i++) {
        m.getMatrixAt(i, at);
        expect(Math.hypot(at.elements[12] - px, at.elements[14] - pz)).toBeGreaterThan(PAD.radius + 0.1);
      }
    }
  });
  it('mounts the hologram on the dais’s lens', () => {
    expect(arch.mount.name).toBe('palpatine-mount');
    expect(arch.mount.position.toArray()).toEqual([PAD.at[0], PAD.mount, PAD.at[2]]);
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
  it('lights the emitter with a call’s beam, faint while idle, whatever the alarm does to the lamps', () => {
    const lum = (c) => c.r + c.g + c.b;
    arch.glow(0);
    const idle = lum(arch.faces.emitter.color);
    expect(idle).toBeGreaterThan(0);
    arch.glow(1);
    expect(lum(arch.faces.emitter.color)).toBeGreaterThan(idle * 4);
    arch.set({ white: 0.2, red: 1 });
    expect(lum(arch.faces.emitter.color)).toBeGreaterThan(idle * 4);
    arch.glow(Number.NaN);
    expect(lum(arch.faces.emitter.color)).toBeCloseTo(idle, 6);
  });
  it('leaves the scene as it found it', () => {
    arch.dispose();
    expect(scene.children).not.toContain(arch.group);
  });
});
