import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import * as arches from './bridgeArch';
import { ARCH_FIXTURES, LUMINAIRES, MULLIONS, STAIRS, buildBridgeArch } from './bridgeArch';
import { BRIDGE_CREW, ENTRANCE, PIETT_POST, PLAN, VIEWPORTS } from './bridgePlan';
import { BRIDGE_FIXTURES } from './bridge';
import { unlit } from './deckLamps';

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
      // (outboard of the aftmost chair, |x| 3.64 … 4.20, inboard of the outboard wall’s consoles, |x| 5.13)
      const inboard = Math.abs(s.x) - s.width / 2, outboard = Math.abs(s.x) + s.width / 2;
      expect(inboard).toBeGreaterThanOrEqual(4.42);
      expect(outboard).toBeLessThanOrEqual(PLAN.pit.outer - 0.27 - 0.05);
      expect(s.top).toBe(PLAN.pit.aft);
      expect(s.foot).toBeGreaterThan(4.88 + 0.3);
      // a ship’s stair: steep, its risers under 25 cm
      expect(-PLAN.pit.floor / s.risers).toBeLessThan(0.25);
    }
  });
  it('leans the viewports’ struts alternately, as the bays’ trapezoids alternate, all beyond the walk', () => {
    expect(MULLIONS).toHaveLength(VIEWPORTS.bays + 1);
    MULLIONS.forEach((m, i) => {
      // (each follows the frame between its bays: its foot toward one, its head toward the other)
      expect(m.along(VIEWPORTS.middle)).toBeCloseTo(0, 12);
      expect(m.lean).toBeCloseTo(m.sign * VIEWPORTS.struts.slope * (VIEWPORTS.middle - VIEWPORTS.struts.foot), 12);
      expect(Math.sign(m.along(m.head))).toBe(-Math.sign(m.lean));
      expect([m.foot, m.head]).toEqual([VIEWPORTS.struts.foot, VIEWPORTS.struts.head]);
      // (on the bays’ shared edges: half a bay off each bay’s middle)
      expect(m.angle / VIEWPORTS.step - 0.5).toBeCloseTo(Math.round(m.angle / VIEWPORTS.step - 0.5), 9);
      if (i) expect(Math.sign(m.lean)).toBe(-Math.sign(MULLIONS[i - 1].lean));
      expect(Math.hypot(m.at[0], m.at[2])).toBeGreaterThan(PLAN.hull + 0.8);
    });
    expect(MULLIONS[0].angle).toBeCloseTo(-MULLIONS[9].angle);
  });
  it('lights every lit face it draws from a row of the lamps’ table: the aft lamps a light each, and nothing for a holocomm', () => {
    const rows = [...BRIDGE_FIXTURES, ...ARCH_FIXTURES];
    expect(unlit(ARCH_FIXTURES)).toEqual([]);
    expect(unlit(rows)).toEqual([]);
    expect(ARCH_FIXTURES.map((f) => f.id)).toEqual(['arch-lamp-aft-port', 'arch-lamp-aft-starboard']);
    for (const l of LUMINAIRES) expect(rows.some((f) => f.id === l.fixture), l.id).toBe(true);
    // (the jambs’ lamps are the room’s own side lights, each within a metre or so of the wall they light)
    for (const l of LUMINAIRES.filter((x) => x.fixture.startsWith('side-'))) {
      const row = BRIDGE_FIXTURES.find((f) => f.id === l.fixture);
      expect(Math.sign(row.at[0]), l.id).toBe(Math.sign(l.at[0]));
      expect(Math.abs(Math.abs(row.at[0]) - Math.abs(l.at[0])), l.id).toBeLessThan(1);
    }
    // (no row is driven by anything but the lamps’ table: the Emperor’s lamp is in his own chamber)
    expect(rows.some((f) => f.driven || /holocomm/.test(f.id))).toBe(false);
    expect(arches.lampRows).toBeUndefined();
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
  it('builds the films’ command bridge alone: no dais, no lens, no mount for a hologram', () => {
    expect(arch.mount).toBeUndefined();
    expect(arch.glow).toBeUndefined();
    expect(arch.faces.emitter).toBeUndefined();
    expect(meshes.some((m) => m.geometry.type === 'LatheGeometry')).toBe(false);
    expect(arch.group.getObjectByName('palpatine-mount')).toBeUndefined();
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
