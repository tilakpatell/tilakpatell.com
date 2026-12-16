import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PORT, dimPorts, portGlow } from '../../lib/three/destroyer';
import { KEY } from './lighting';
import { ASTRA } from '../../lib/three/filmTone';
import { paintGain } from '../../lib/three/hullLevel';

// The Star Destroyer's ports and bridge windows against the paint beside them: lost in the sun, read in the shade.
const AUTHORED = 2.5; // (the file's strength on both, KHR_materials_emissive_strength)
const plate = (key, cos = 1) => (PORT.albedo * key * cos) / Math.PI; // what three gives a painted plate under the key
const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const COLOURS = { 'Warm lights': [1, 0.81, 0.52], 'Cool lights': [0.62, 0.83, 1] };

function ship() {
  const root = new THREE.Group();
  const mats = {};
  for (const name of ['Warm lights', 'Cool lights', 'Painted alloy', 'Engine core', 'Running lights']) {
    const m = new THREE.MeshStandardMaterial({ name, emissive: new THREE.Color(...(COLOURS[name] ?? [0.9, 1, 1])), emissiveIntensity: name === 'Painted alloy' ? 1 : AUTHORED });
    mats[name] = m;
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), m));
  }
  return { root, mats };
}

describe('the Star Destroyer’s ports, in the same units as its paint', () => {
  it('uses the map’s own key', () => {
    const { root, mats } = ship();
    dimPorts(root);
    expect(mats['Warm lights'].emissiveIntensity).toBeCloseTo(portGlow(KEY), 12);
  });
  it('is lost in the sun: dimmer than a plate square to the key, where the file’s strength was over ten times it', () => {
    for (const [name, colour] of Object.entries(COLOURS)) {
      expect(luma(colour) * portGlow(KEY), name).toBeLessThan(plate(KEY));
      expect(luma(colour) * AUTHORED, name).toBeGreaterThan(10 * plate(KEY));
    }
  });
  it('reads in the shade: over ten times a plate that gets a fiftieth of the key', () => {
    for (const colour of Object.values(COLOURS)) expect(luma(colour) * portGlow(KEY)).toBeGreaterThan(10 * plate(KEY, 0.02));
  });
  it('keeps its share of the plate when the hull is brightened to the owner’s viewer', () => {
    const g = paintGain(ASTRA.exposure);
    expect(portGlow(KEY, g)).toBeCloseTo(g * portGlow(KEY), 12);
    for (const colour of Object.values(COLOURS)) expect(luma(colour) * portGlow(KEY, g)).toBeLessThan(plate(KEY) * g);
    expect(portGlow(KEY, 0.5)).toBe(portGlow(KEY)); // (never under his own level)
    const { root, mats } = ship();
    dimPorts(root, KEY, g);
    expect(mats['Warm lights'].emissiveIntensity).toBeCloseTo(portGlow(KEY, g), 12);
  });
  it('follows the key it is under, and is dark with none', () => {
    expect(portGlow(2 * KEY)).toBeCloseTo(2 * portGlow(KEY), 12);
    expect(portGlow(0)).toBe(0);
    expect(portGlow(-1)).toBe(0);
  });
  it('dims the ports and the windows and nothing else', () => {
    const { root, mats } = ship();
    expect(dimPorts(root, KEY)).toBe(root);
    expect(mats['Warm lights'].emissiveIntensity).toBeCloseTo(portGlow(KEY), 12);
    expect(mats['Cool lights'].emissiveIntensity).toBeCloseTo(portGlow(KEY), 12);
    expect(mats['Engine core'].emissiveIntensity).toBe(AUTHORED);
    expect(mats['Running lights'].emissiveIntensity).toBe(AUTHORED);
    expect(mats['Painted alloy'].emissiveIntensity).toBe(1);
    // (their colours are the file's)
    expect(mats['Warm lights'].emissive.toArray()).toEqual(COLOURS['Warm lights']);
  });
  it('holds lib’s copy of the key to the map’s', async () => {
    const src = (await import('node:fs')).readFileSync(new URL('../../lib/three/destroyer.js', import.meta.url), 'utf8');
    expect(src).toContain(`const KEY = ${KEY};`);
  });
});

describe('the paint’s layer reaches the flown hull from the map’s own loaders', () => {
  it('is handed in by the classic scenes, never imported by the shared loader', async () => {
    const { readFileSync } = await import('node:fs');
    const src = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
    // (the loader is reached by node scenes, which may reach no GLSL: runtime/shading.test.js)
    expect(src('../../lib/three/destroyer.js')).not.toMatch(/from '\.\/hullSurface'/);
    expect(src('./heroModel.js')).not.toMatch(/hullSurface'/);
    for (const f of ['./shipLoad.js', './heroShip.js', '../../runtime/imperial/exterior.js']) expect(src(f), f).toMatch(/plate: \(hull\) => plateHull\(hull, \{ white: ASTRA\.exposure \}\), white: ASTRA\.exposure, turrets: true/);
  });
});
