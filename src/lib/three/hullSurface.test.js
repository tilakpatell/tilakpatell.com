import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ASTRA } from './filmTone';
import { LEVEL, paintGain } from './hullLevel';
import { softLum } from './hullPaint';
import { HARDPOINTS, SCARS, SURFACE, SURFACE_ON, blockTone, fieldTone, plateHull, setHullLight, scar, surfaceShader, turretAt } from './hullSurface';

const FILE_MEAN = 0.5 * 0.9 * 0.58; // the paint map, the factor, the vertex colours
const physical = () => ({ vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader });

function hull() {
  const root = new THREE.Group();
  const mats = {};
  for (const name of ['Painted alloy', 'Drive casings', 'Service galleries', 'Warm lights']) {
    mats[name] = new THREE.MeshStandardMaterial({ name });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), mats[name]);
    mesh.scale.setScalar(761);
    mesh.position.set(0, 12, 40);
    root.add(mesh);
  }
  return { root, mats };
}

describe('the paint’s level follows the scene, its hue is the file’s', () => {
  it('levels by a live gain, his paint as it is till a scene hands its light in, and leans no field warm or cool', () => {
    for (const k of ['gain', 'knee', 'ceiling', 'hue']) expect(SURFACE[k], k).toBeUndefined();
    const fs = surfaceShader(physical()).fragmentShader;
    expect(fs).toContain('uniform float uHsGain;');
    expect(fs).toContain('if ( uHsGain <= 1.0 ) return a;');
    expect(fs).toContain(`return max( a, ${LEVEL.knee} + `);
    expect(fs).toContain('hsC *= hsPaint( hsL ) / hsL * hsTone * ( 1.0 - hsG );');
    expect(fs).not.toContain('hsLean');
    // the mean of a field's tone over its hash is one
    let sum = 0;
    for (let i = 0; i <= 100; i++) sum += fieldTone(i / 100);
    expect(sum / 101).toBeCloseTo(1, 12);
    expect(FILE_MEAN).toBeCloseTo(0.26, 2);
  });
  it('takes the scene’s white when it is taught, and a new one as the scene’s exposure moves', () => {
    const { root, mats } = hull();
    plateHull(root);
    const u = mats['Painted alloy'].userData.hullSurface;
    expect(u.uHsGain.value).toBe(1);
    expect(setHullLight(root, ASTRA.exposure)).toBeCloseTo(paintGain(ASTRA.exposure), 12);
    expect(u.uHsGain.value).toBeCloseTo(paintGain(ASTRA.exposure), 12);
    expect(mats['Drive casings'].userData.hullSurface.uHsGain).toBe(u.uHsGain); // (one number a hull)
    setHullLight(root, 1.2);
    expect(u.uHsGain.value).toBeCloseTo(paintGain(1.2), 12);
    setHullLight(root, 10);
    expect(u.uHsGain.value).toBe(1);
    const other = hull();
    plateHull(other.root, { white: ASTRA.exposure });
    expect(other.mats['Painted alloy'].userData.hullSurface.uHsGain.value).toBeCloseTo(paintGain(ASTRA.exposure), 12);
    expect(u.uHsGain.value).toBe(1); // (another hull's light is its own)
    expect(setHullLight(new THREE.Group(), 0.84)).toBe(1);
  });
  it('breaks the hull into panel blocks that read from 2 to 20 km, a sixth lighter or darker, the mean unmoved', () => {
    // (a block a quarter of the hull long or less, and wide enough to stay over a pixel at 20 km on a 70° view
    // 1,080 high: 384 m there is about 21 pixels)
    expect(SURFACE.block[0]).toBeGreaterThanOrEqual(200);
    expect(SURFACE.block[0]).toBeLessThanOrEqual(400);
    expect((SURFACE.block[0] / (2 * 20000 * Math.tan((35 * Math.PI) / 180))) * 1080).toBeGreaterThan(10);
    expect(blockTone(0)).toBeCloseTo(0.82, 12);
    expect(blockTone(1)).toBeCloseTo(1.18, 12);
    let sum = 0;
    for (let i = 0; i <= 100; i++) sum += blockTone(i / 100);
    expect(sum / 101).toBeCloseTo(1, 12);
    // (in the tone the colour is multiplied by, beside the fields and the plates: the level moves, never the hue)
    const fs = surfaceShader(physical()).fragmentShader;
    expect(fs).toContain(`vec3 hsK = hsCell( hsQ + 41.9, vec2( ${SURFACE.block[0]}.0, ${SURFACE.block[1]}.0 ) );`);
    expect(fs).toContain(`hsK.z * ${SURFACE.blockDepth} * ( hsHash( hsK.xy + 53.1 ) - 0.5 )`);
  });
  it('keeps a field within a tenth of its neighbours’ mean', () => {
    expect(fieldTone(0)).toBeCloseTo(0.9, 12);
    expect(fieldTone(0.5)).toBe(1);
    expect(fieldTone(1)).toBeCloseTo(1.1, 12);
  });
});

describe('the layer in three’s own physical shader', () => {
  it('finds every line it hangs on', () => {
    const out = surfaceShader(physical());
    expect(out.swapped).toEqual({ position: true, colour: true, rough: true, metal: true });
    expect(out.vertexShader).toContain('vHsPos = ( uHsFrame');
    expect(out.fragmentShader).toContain('diffuseColor.rgb = hsC;');
    // (after the vertex colours, so it levels the whole albedo; before the roughness it then varies)
    const fs = out.fragmentShader;
    expect(fs.indexOf('#include <color_fragment>')).toBeLessThan(fs.indexOf('float hsRough'));
    expect(fs.indexOf('float hsRough')).toBeLessThan(fs.indexOf('#include <roughnessmap_fragment>'));
  });
  it('leaves a shader it does not know as it was', () => {
    const odd = { vertexShader: 'void main(){}', fragmentShader: 'void main(){}' };
    const out = surfaceShader(odd);
    expect(out.vertexShader).toBe(odd.vertexShader);
    expect(out.fragmentShader).toBe(odd.fragmentShader);
    expect(out.swapped.colour).toBe(false);
  });
  it('carries the numbers of SURFACE', () => {
    const fs = surfaceShader(physical()).fragmentShader;
    expect(fs).toContain(`vec2( ${SURFACE.field[0]}.0, ${SURFACE.field[1]}.0 )`);
    expect(fs).toContain(`uHsScars[ ${SCARS} ]`);
  });
});

describe('teaching a hull', () => {
  it('teaches the paint and the casings, once, and nothing else', () => {
    const { root, mats } = hull();
    expect(plateHull(root)).toBe(3);
    expect(plateHull(root)).toBe(0);
    expect(mats['Painted alloy'].userData.hullSurface).toBeTruthy();
    expect(mats['Drive casings'].userData.hullSurface).toBeTruthy();
    // (the galleries take the level alone: his paint's level beside the plating, no fields on their instanced boxes)
    expect(mats['Service galleries'].userData.hullSurface.uHsLayer.value).toBe(0);
    expect(mats['Painted alloy'].userData.hullSurface.uHsLayer.value).toBe(1);
    expect(mats['Service galleries'].userData.hullSurface.uHsGain).toBe(mats['Painted alloy'].userData.hullSurface.uHsGain);
    expect(mats['Warm lights'].customProgramCacheKey()).not.toContain('hullSurface');
    expect(mats['Painted alloy'].customProgramCacheKey()).toContain('|hullSurface');
    // (a copy's userData does not carry it: a copy is taught again)
    expect(JSON.stringify(mats['Painted alloy'].userData)).not.toContain('uHsFrame');
  });
  it('runs after what the material was taught before, and hands the shader its uniforms', () => {
    const { root, mats } = hull();
    const m = mats['Painted alloy'];
    const seen = [];
    m.onBeforeCompile = (sh) => seen.push(sh.fragmentShader.includes('hsScar'));
    m.customProgramCacheKey = () => 'livery';
    plateHull(root);
    const sh = { uniforms: {}, ...physical() };
    m.onBeforeCompile(sh, null);
    expect(seen).toEqual([false]);
    expect(sh.fragmentShader).toContain('hsScar');
    expect(m.customProgramCacheKey()).toBe('livery|hullSurface');
    expect(sh.uniforms.uHsOn).toBe(SURFACE_ON);
    // the mesh's place in the hull's metres: its own scale and offset
    const e = sh.uniforms.uHsFrame.value.elements;
    expect([e[0], e[5], e[10]]).toEqual([761, 761, 761]);
    expect([e[12], e[13], e[14]]).toEqual([0, 12, 40]);
  });
  it('measures the hull’s metres whatever it is mounted in', () => {
    const { root, mats } = hull();
    const holder = new THREE.Group();
    holder.scale.setScalar(0.027);
    holder.position.set(900, 300, -600);
    holder.add(root);
    plateHull(root);
    const e = mats['Painted alloy'].userData.hullSurface.uHsFrame.value.elements;
    expect(e[0]).toBeCloseTo(761, 6);
    expect(e[14]).toBeCloseTo(40, 6);
  });
});

describe('the marks a hit leaves', () => {
  it('takes a mark in the hull’s metres, shared by the paint and the casings', () => {
    const { root, mats } = hull();
    plateHull(root);
    expect(scar(root, { kind: 'scorch', at: [10, 60, -300], size: 12 })).toBe(true);
    const u = mats['Painted alloy'].userData.hullSurface;
    expect(u.uHsScarCount.value).toBe(1);
    expect(u.uHsScars.value[0].toArray()).toEqual([10, 60, -300, 12]);
    expect(mats['Drive casings'].userData.hullSurface.uHsScars).toBe(u.uHsScars);
  });
  it('keeps the newest, a hole wider than its size, and refuses what makes no sense', () => {
    const { root, mats } = hull();
    plateHull(root);
    for (let i = 0; i < SCARS + 3; i++) expect(scar(root, { kind: i === 2 ? 'hole' : 'fire', at: [i, 0, 0], size: 4 })).toBe(true);
    const u = mats['Painted alloy'].userData.hullSurface;
    expect(u.uHsScarCount.value).toBe(SCARS);
    expect(u.uHsScars.value[0].x).toBe(SCARS); // (the oldest written over)
    expect(u.uHsScars.value[2].x).toBe(SCARS + 2);
    expect(u.uHsScars.value[3].w).toBe(4);
    for (const bad of [{ kind: 'paint', at: [0, 0, 0], size: 1 }, { at: [0, 0], size: 1 }, { at: [0, NaN, 0], size: 1 }, { at: [0, 0, 0], size: 0 }, {}]) expect(scar(root, bad)).toBe(false);
    expect(scar(new THREE.Group(), { at: [0, 0, 0], size: 1 })).toBe(false);
    const { root: r2 } = hull();
    plateHull(r2);
    scar(r2, { kind: 'hole', at: [0, 0, 0], size: 4 });
    expect(r2.userData.hullScars.uHsScars.value[0].w).toBe(6);
  });
  it('hands the capital lane its mounts through this file too', () => {
    expect(Object.keys(HARDPOINTS)).toHaveLength(8);
    expect(turretAt(hull().root, 'port-1').position.toArray()).toEqual([-207, 59.4, 162]);
    expect(turretAt(hull().root, 'ion-1')).toBeNull();
  });
  it('softens only the dark outlier tail while preserving normal hull plating and order', () => {
    const alloy = SURFACE.soften['Painted alloy'];
    const galleries = SURFACE.soften['Service galleries'];
    // Normal and bright Painted alloy plates stay untouched (exact 47b filmic hull)
    expect(softLum(0.32, alloy)).toBeCloseTo(0.32, 6);
    expect(softLum(0.48, alloy)).toBeCloseTo(0.48, 6);
    // Dark COLOR_0 outliers lift smoothly above the floor without inverting order
    expect(softLum(0.05, alloy)).toBeGreaterThanOrEqual(alloy.ref * alloy.floor - 1e-6);
    expect(softLum(0.18, alloy)).toBeLessThanOrEqual(softLum(0.24, alloy));
    // Service galleries outliers floor cleanly without blowing past ceiling
    expect(softLum(0.02, galleries)).toBeCloseTo(galleries.ref * galleries.floor, 6);
    expect(softLum(0.8, galleries)).toBeCloseTo(galleries.ref * galleries.ceil, 6);
    expect(softLum(0.3, null)).toBe(0.3);
  });
});
