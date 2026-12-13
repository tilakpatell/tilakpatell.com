import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ARRIVE, GOLD_HYPERSPACE, createHomeGate, paintGlint } from './homeGateDraw';
import { HOME_GATE } from './homeGate';
import { buildGateway } from './gateway';
import { HYPERSPACE, MOUTH_EDGE } from './gatewayGlsl';

// a canvas that only counts what's drawn on it (Node has none)
const fakeCanvas = (size) => {
  const calls = [];
  const ctx = new Proxy(
    { createRadialGradient: () => ({ addColorStop() {} }), createLinearGradient: () => ({ addColorStop() {} }) },
    { get: (t, k) => (k in t ? t[k] : (...a) => void calls.push([k, ...a])), set: (t, k, v) => ((t[k] = v), true) },
  );
  return { width: size, height: size, calls, getContext: () => ctx };
};
const find = (root, name) => {
  let hit = null;
  root.traverse((o) => (hit ??= o.name === name ? o : null));
  return hit;
};
const cameraAt = (x, y, z, look = [0, 0, 0]) => {
  const cam = new THREE.PerspectiveCamera();
  cam.position.set(x, y, z);
  cam.lookAt(...look);
  cam.updateMatrixWorld(true);
  return cam;
};
const luma = ([r, g, b]) => r * 0.2126 + g * 0.7152 + b * 0.0722;

describe('paintGlint', () => {
  it('paints a heart and two streaks, the same every time', () => {
    const [a, b] = [fakeCanvas(128), fakeCanvas(128)];
    paintGlint(a.getContext('2d'), 128);
    paintGlint(b.getContext('2d'), 128);
    expect(a.calls.filter(([k]) => k === 'fill')).toHaveLength(3);
    expect(a.calls).toEqual(b.calls);
  });
});

describe('createHomeGate', () => {
  const make = (o) => createHomeGate({ canvasOf: fakeCanvas, ...o });
  it('is hidden till it’s placed, then stands where it’s put', () => {
    const g = make();
    const cam = cameraAt(0, 0, 100);
    g.update(0, 0, cam);
    expect(g.group.visible).toBe(false);
    g.place([10, 20, -30]);
    g.update(0, 0, cam);
    expect(g.group.visible).toBe(true);
    expect(g.group.position.toArray()).toEqual([10, 20, -30]);
    g.update(1, 1 / 60, cam, false); // (in a jump's tunnel, inside a level's own area)
    expect(g.group.visible).toBe(false);
    g.dispose();
  });
  it('is the way in’s own gate, its field solid, the size the rules fly through', () => {
    const g = make();
    const mouth = find(g.group, 'gate-mouth');
    expect(mouth.material.isShaderMaterial).toBe(true);
    expect(mouth.material.depthWrite).toBe(true); // (solid: what's behind it is behind it)
    g.group.updateMatrixWorld(true);
    const drawn = mouth.getWorldScale(new THREE.Vector3()).x * MOUTH_EDGE;
    expect(drawn).toBeCloseTo(HOME_GATE.r * MOUTH_EDGE, 6);
    // (whoever's through by the rules (homeGate.js's mouth) is well inside what's drawn)
    expect(HOME_GATE.r * HOME_GATE.mouth).toBeLessThan(drawn);
    g.dispose();
  });
  it('has its field in Home’s gold where the way in is blue, in the same ring', () => {
    const g = make();
    const gold = find(g.group, 'gate-mouth').material.defines;
    const blue = find(buildGateway(150).group, 'gate-mouth').material.defines;
    const rgb = (d, k) => d[`HUE_${k}`].match(/\d*\.\d+/g).map(Number);
    for (const k of ['MID', 'HOT', 'CREST', 'END_GLOW', 'STREAK', 'EDGE_GLOW', 'ARC', 'NODE']) {
      expect(rgb(gold, k)[0], k).toBeGreaterThan(rgb(gold, k)[2]);
      expect(rgb(blue, k)[2], k).toBeGreaterThan(rgb(blue, k)[0]);
    }
    expect(rgb(blue, 'MID')).toEqual(HYPERSPACE.MID);
    expect(find(g.group, 'gate-crackle').material.defines.HUE_ARC).toBe(gold.HUE_ARC);
    // (the ring round it is the way in's own, the same grey hull)
    const hull = (o) => find(o, 'gate-sections').material.color.getHex();
    expect(hull(g.group)).toBe(hull(buildGateway(150).group));
    g.dispose();
  });
  it('keeps its tunnel’s body under the lens’s shoulder, so it stays gold, and the light at its far end over it', () => {
    // (look.js's lens rounds anything over 0.8 off toward white: the first gate went cream there)
    for (const k of ['MID', 'HOT', 'CREST', 'STREAK']) expect(luma(GOLD_HYPERSPACE[k]), k).toBeLessThan(0.8);
    expect(luma(GOLD_HYPERSPACE.END)).toBeGreaterThan(0.8);
    expect(luma(GOLD_HYPERSPACE.DEEP)).toBeLessThan(0.02);
  });
  it('faces whoever’s looking, and its tunnel opens toward where you came out', () => {
    const g = make();
    g.place([0, 0, 0], [0, 0, 1]);
    const eye = find(g.group, 'gate-mouth').material.uniforms.uEye.value;
    // square on from where you came out: down its middle
    g.update(2, 1 / 60, cameraAt(0, 0, 400));
    g.group.updateMatrixWorld(true);
    const front = find(g.group, 'gate-face').getWorldDirection(new THREE.Vector3());
    expect(front.z).toBeCloseTo(1, 5);
    expect(Math.hypot(eye.x, eye.z)).toBeLessThan(1e-6);
    // from off to one side: its far end off the middle, and the mouth still turned to you
    const side = cameraAt(300, 40, 250);
    g.update(2, 1 / 60, side);
    g.group.updateMatrixWorld(true);
    expect(Math.hypot(eye.x, eye.z)).toBeGreaterThan(0.3);
    expect(find(g.group, 'gate-face').getWorldDirection(new THREE.Vector3()).dot(side.position.clone().normalize())).toBeCloseTo(1, 5);
    g.dispose();
  });
  it('lights whoever comes up to it, from beside the group, and goes out when it’s hidden', () => {
    const g = make();
    const cam = cameraAt(0, 0, 100);
    // (not in the group: a light that left the scene with it would change the count of lights, and every lit material would build again)
    expect(g.light.isPointLight).toBe(true);
    expect(g.light.parent).toBeNull();
    let lights = 0;
    g.group.traverse((o) => (lights += o.isLight ? 1 : 0));
    expect(lights).toBe(0);
    g.update(0, 0, cam);
    expect(g.light.intensity).toBe(0);
    g.place([10, 20, -30]);
    g.update(0, 1 / 60, cam);
    expect(g.light.position.toArray()).toEqual([10, 20, -30]);
    expect(g.light.intensity).toBeGreaterThan(0);
    expect(g.light.distance).toBeGreaterThan(HOME_GATE.reach * 3);
    g.update(1, 1 / 60, cam, false);
    expect(g.light.intensity).toBe(0);
    g.dispose();
  });
  it('shows its glint from across the system and not up close, where the mouth itself is seen', () => {
    const g = make();
    g.place([0, 0, 0]);
    g.update(0, 1 / 60, cameraAt(0, 0, 800));
    expect(find(g.group, 'glint').visible).toBe(true);
    g.update(0, 1 / 60, cameraAt(0, 0, 60));
    expect(find(g.group, 'glint').visible).toBe(false);
    g.dispose();
  });
  it('flares as you go through, and lets go of everything it made', () => {
    const g = make();
    const cam = cameraAt(0, 0, 100);
    g.place([0, 0, 0]);
    g.update(0, 1 / 60, cam);
    const pulse = find(g.group, 'gate-mouth').material.uniforms.uPulse;
    const calm = pulse.value;
    g.flash();
    g.update(0, 1 / 60, cam);
    expect(pulse.value).toBeGreaterThan(calm + 1);
    const made = new Set();
    g.group.traverse((o) => {
      if (o.material) made.add(o.material).add(o.material.map ?? o.material);
      if (o.geometry && !o.isSprite) made.add(o.geometry); // (a sprite's is three's own, shared by every sprite)
    });
    let gone = 0;
    for (const x of made) x.addEventListener('dispose', () => gone++);
    g.dispose();
    expect(gone).toBe(made.size);
    expect(g.group.children).toHaveLength(0);
  });

  it('opens and flares as you come out by it, from when you can see it, not under the cover', () => {
    const g = make();
    const cam = cameraAt(0, 0, 400);
    g.place([0, 0, 0]);
    g.arrive();
    const face = g.group.children[0];
    const pulse = () => g.uniforms.uPulse.value;
    // under the loading veil or the jump's overlay: it waits, shut down small
    for (let i = 0; i < 240; i++) g.update(i / 60, 1 / 60, cam, true, false);
    expect(face.scale.x).toBeCloseTo(ARRIVE.from, 6);
    // seen: past the overlay's last moment, it opens
    let t = 4;
    const at = (s) => {
      for (const end = t + s; t < end; t += 1 / 60) g.update(t, 1 / 60, cam, true, true);
    };
    at(ARRIVE.lead - 0.05);
    expect(face.scale.x).toBeCloseTo(ARRIVE.from, 6);
    at(0.05 + ARRIVE.open / 2);
    expect(face.scale.x).toBeGreaterThan(0.5);
    const flared = pulse();
    expect(flared).toBeGreaterThan(1.5); // (a flare well over its breath, 0.5 at most 1)
    at(ARRIVE.open);
    expect(face.scale.x).toBeCloseTo(1, 2);
    at(ARRIVE.glow);
    expect(face.scale.x).toBe(1);
    expect(pulse()).toBeLessThanOrEqual(1);
    g.dispose();
  });
  it('is open at once when it isn’t arriving, or placed again', () => {
    const g = make();
    const cam = cameraAt(0, 0, 400);
    g.place([0, 0, 0]);
    g.update(0, 1 / 60, cam, true, false);
    expect(g.group.children[0].scale.x).toBe(1);
    g.arrive();
    g.update(0.1, 1 / 60, cam, true, true);
    g.place([5, 0, 0]);
    g.update(0.2, 1 / 60, cam, true, true);
    expect(g.group.children[0].scale.x).toBe(1);
    g.dispose();
  });
});

