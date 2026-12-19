import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AmbientLight, DirectionalLight, EquirectangularReflectionMapping, HalfFloatType, HemisphereLight, MeshPhysicalMaterial, MeshStandardMaterial, PointLight, Scene } from 'three';
import { COCKPIT_RIG, FINISHES, buildRoomEnv, cockpitLightRig, cockpitRig, finishOf, roomEnvRadiance, tuneImperialMaterial } from './interiorPbr';
import { SURFACES, dress, dressed } from './deckSurface';
import { PALETTE } from './deckKit';
import { unlit } from './deckLamps';

const scan = { isTexture: true };

// a texel’s radiance in the direction it looks, in three’s equirectangular layout
const look = ({ width, height, data }, d) => {
  const u = Math.atan2(d[2], d[0]) / (2 * Math.PI) + 0.5, v = Math.asin(d[1]) / Math.PI + 0.5;
  const x = Math.min(width - 1, Math.floor(u * width)), y = Math.min(height - 1, Math.floor(v * height));
  const i = (y * width + x) * 4;
  return [data[i], data[i + 1], data[i + 2]];
};
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

describe('a room’s reflection', () => {
  const room = {
    width: 128, height: 64, probe: [0, 1.6, 0],
    strips: [{ at: [0, 3.8, 0], size: [0.75, 18], colour: [0.59, 0.8, 1], power: 4 }],
    windows: [{ at: [0, 2.2, -8], normal: [0, 0, 1], size: [6, 2.6], colour: [0.002, 0.003, 0.006] }],
    floorTone: [0.03, 0.034, 0.04], ceilingTone: [0.06, 0.07, 0.085],
  };
  const env = roomEnvRadiance(room);
  it('is finite, never negative and opaque', () => {
    expect(env.data).toHaveLength(128 * 64 * 4);
    for (let i = 0; i < env.data.length; i++) {
      expect(Number.isFinite(env.data[i])).toBe(true);
      expect(env.data[i]).toBeGreaterThanOrEqual(0);
    }
    for (let i = 3; i < env.data.length; i += 4) expect(env.data[i]).toBe(1);
  });
  it('shows the lamp bank overhead, in its colour, far over the shell', () => {
    const up = look(env, [0.001, 1, 0.3].map((c) => c / Math.hypot(0.001, 1, 0.3)));
    const beside = look(env, [0.8, 0.6, 0]);
    expect(lum(up)).toBeGreaterThan(2);
    expect(lum(up)).toBeGreaterThan(20 * lum(beside));
    expect(up[2]).toBeGreaterThan(up[0]);
  });
  it('shows the glass forward as the space beyond it, darker than the walls, with nothing invented on it', () => {
    const ahead = look(env, [0, 0, -1]);
    expect(ahead.map((c) => +c.toFixed(4))).toEqual([0.002, 0.003, 0.006]);
    expect(lum(ahead)).toBeLessThan(lum(look(env, [1, 0, 0])));
  });
  it('mirrors the scene’s own sky through the glass where the room gives it', () => {
    const sky = (d) => (d[1] > 0 ? [0.4, 0.5, 0.9] : [0.01, 0.01, 0.02]);
    const seen = roomEnvRadiance({ ...room, windows: [{ ...room.windows[0], sky }] });
    expect(look(seen, [0, 0.08, -1].map((c) => c / Math.hypot(0.08, 1))).map((c) => +c.toFixed(3))).toEqual([0.4, 0.5, 0.9]);
  });
  it('bounces the deck below and keeps no band of the shell one flat value', () => {
    const down = look(env, [0, -1, 0]);
    expect(lum(down)).toBeGreaterThan(0.005);
    expect(lum(down)).toBeLessThan(0.1);
    const row = 40, values = new Set();
    for (let x = 0; x < 128; x++) values.add(env.data[(row * 128 + x) * 4].toFixed(5));
    expect(values.size).toBeGreaterThan(4);
  });
  it('is the same room each time it is made', () => {
    expect(roomEnvRadiance(room).data).toEqual(env.data);
  });
  it('becomes a half-float equirectangular texture for three', () => {
    const tex = buildRoomEnv({ ...room, width: 32, height: 16 });
    expect(tex.mapping).toBe(EquirectangularReflectionMapping);
    expect(tex.type).toBe(HalfFloatType);
    expect(tex.image.width).toBe(32);
    expect(tex.image.data).toHaveLength(32 * 16 * 4);
    tex.dispose();
  });
});

describe('the Imperial finishes', () => {
  it('makes paint, lacquer, rubber and glass dielectrics, and bare and burnished metal metal', () => {
    for (const k of ['paint', 'deck', 'rubber', 'glass']) expect(FINISHES[k].metalness, k).toBeLessThanOrEqual(0.05);
    for (const k of ['metal', 'burnished']) expect(FINISHES[k].metalness, k).toBeGreaterThanOrEqual(0.9);
  });
  it('finishes the holocomm dais in brushed gunmetal under a thin lacquer, never metal over the kit’s black', () => {
    const f = FINISHES.burnished;
    expect(f.colour).toBe(0x2c323b);
    expect(f.colour).not.toBe(PALETTE.black);
    expect(f.clearcoat).toBe(0.08);
    // (a metal’s colour is its reflectance: #2c323b reflects about 2.7%, the black #11151a under 1%)
    const lin = (c) => ((c / 255 + 0.055) / 1.055) ** 2.4;
    const y = (hex) => 0.2126 * lin((hex >> 16) & 255) + 0.7152 * lin((hex >> 8) & 255) + 0.0722 * lin(hex & 255);
    expect(y(f.colour)).toBeGreaterThan(2.5 * y(0x11151a));
  });
  it('gives no finish one roughness: each varies over a range that holds its own', () => {
    for (const [k, f] of Object.entries(FINISHES)) {
      expect(f.range[1] - f.range[0], k).toBeGreaterThanOrEqual(0.1);
      expect(f.roughness, k).toBeGreaterThan(f.range[0]);
      expect(f.roughness, k).toBeLessThan(f.range[1]);
    }
  });
  it('stands each finish on one of the deck’s surfaces and the kit’s paints, not a system of its own', () => {
    for (const [k, f] of Object.entries(FINISHES)) expect(SURFACES[f.surface], k).toBeTruthy();
    expect(FINISHES.paint.colour).toBe(PALETTE.paint);
    expect(FINISHES.deck.colour).toBe(PALETTE.deck);
  });
  it('clear-coats the black decking and dresses it with the scan', () => {
    const deck = tuneImperialMaterial(new MeshPhysicalMaterial(), 'deck', { scan, floors: [0, -1.7], colour: true });
    expect(deck.clearcoat).toBe(1);
    expect(deck.clearcoatRoughness).toBeLessThan(0.15);
    expect(deck.metalness).toBe(0);
    expect(deck.color.getHex()).toBe(PALETTE.deck);
    expect(dressed(deck)).toBe('dark');
  });
  it('refuses a finish it does not know, and an undressed material with no scan to dress it', () => {
    expect(() => finishOf('chrome')).toThrow();
    expect(() => tuneImperialMaterial(new MeshStandardMaterial(), 'metal')).toThrow(/scan/);
  });
  it('keeps a material already dressed as it was dressed, and gives it the finish’s numbers', () => {
    const m = dress(new MeshStandardMaterial({ color: 0x123456 }), 'painted', { scan });
    const own = m.onBeforeCompile;
    tuneImperialMaterial(m, 'paint');
    expect(m.onBeforeCompile).toBe(own);
    expect(m.metalness).toBe(0);
    expect(m.color.getHex()).toBe(0x123456);
  });
});

describe('the cockpit’s light', () => {
  it('builds a key and its instrument lamps, each a row of the lamps’ table, from cockpit.js’s own numbers', () => {
    const rig = cockpitRig(COCKPIT_RIG);
    expect(Math.hypot(...rig.key.dir)).toBeCloseTo(1);
    expect(rig.key.intensity).toBe(0.81);
    expect(rig.practicals).toHaveLength(5);
    expect(unlit(rig.practicals)).toEqual([]);
    expect(rig.practicals.every((p) => p.kind === 'glow' && p.size.every((v) => v > 0))).toBe(true);
  });
  it('refuses a lamp with no lit face, and a cockpit with no key', () => {
    expect(() => cockpitRig({ ...COCKPIT_RIG, instrumentLights: [{ id: 'x', kind: 'glow', at: [0, 0, 0], power: 1, reach: 1 }] })).toThrow(/lit face/);
    expect(() => cockpitRig({ ...COCKPIT_RIG, keyDir: [0, 0, 0] })).toThrow(/key/);
  });
  it('lights the scene with no ambient and no hemisphere light, turns its key to the star, and takes its lights away again', () => {
    const scene = new Scene();
    const rig = cockpitLightRig(scene);
    const lights = [];
    scene.traverse((o) => { if (o.isLight) lights.push(o); });
    expect(lights.some((l) => l instanceof HemisphereLight || l instanceof AmbientLight)).toBe(false);
    expect(lights.filter((l) => l instanceof DirectionalLight)).toHaveLength(1);
    expect(lights.filter((l) => l instanceof PointLight)).toHaveLength(5);
    expect(lights.filter((l) => l instanceof PointLight).every((l) => l.userData.fixture)).toBe(true);
    rig.aim([0, 1, 0]);
    expect(rig.key.position.clone().normalize().toArray().map((v) => +v.toFixed(6))).toEqual([0, 1, 0]);
    rig.dispose();
    expect(scene.children).toHaveLength(0);
  });
  it('is the fighter’s cockpit’s own light: cockpit.js makes no ambient, hemisphere or loose light of its own', () => {
    const src = readFileSync(new URL('./cockpit.js', import.meta.url), 'utf8');
    expect(src).not.toMatch(/HemisphereLight|AmbientLight|PointLight|DirectionalLight/);
    expect(src).toMatch(/cockpitLightRig\(scene,COCKPIT_RIG\)/);
  });
});
