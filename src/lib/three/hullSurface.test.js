import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SCARS, SURFACE, SURFACE_ON, fieldTone, paintLevel, plateHull, scar, surfaceShader, turretAt } from './hullSurface';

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

describe('the paint’s level', () => {
  it('takes the file’s mean grey to a pale grey paint’s', () => {
    expect(FILE_MEAN).toBeCloseTo(0.26, 2);
    const p = paintLevel(FILE_MEAN);
    expect(p).toBeGreaterThan(0.35);
    expect(p).toBeLessThan(0.45);
  });
  it('never makes paint brighter than paint can be, and never darker than it was lifted from', () => {
    let last = 0;
    for (let a = 0; a <= 1.0001; a += 0.01) {
      const p = paintLevel(a);
      expect(p).toBeLessThan(SURFACE.ceiling);
      expect(p).toBeGreaterThanOrEqual(last);
      expect(p).toBeGreaterThanOrEqual(Math.min(a, SURFACE.knee) - 1e-9);
      last = p;
    }
    expect(paintLevel(0)).toBe(0);
    expect(paintLevel(-1)).toBe(0);
  });
  it('is a straight gain below the knee and joins it without a step', () => {
    expect(paintLevel(0.2)).toBeCloseTo(0.2 * SURFACE.gain, 12);
    const at = SURFACE.knee / SURFACE.gain;
    expect(paintLevel(at + 1e-7) - paintLevel(at - 1e-7)).toBeLessThan(1e-6);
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
    expect(fs).toContain(`a *= ${SURFACE.gain};`);
    expect(fs).toContain(`vec2( ${SURFACE.field[0]}.0, ${SURFACE.field[1]}.0 )`);
    expect(fs).toContain(`uHsScars[ ${SCARS} ]`);
  });
});

describe('teaching a hull', () => {
  it('teaches the paint and the casings, once, and nothing else', () => {
    const { root, mats } = hull();
    expect(plateHull(root)).toBe(2);
    expect(plateHull(root)).toBe(0);
    expect(mats['Painted alloy'].userData.hullSurface).toBeTruthy();
    expect(mats['Drive casings'].userData.hullSurface).toBeTruthy();
    expect(mats['Service galleries'].userData.hullSurface).toBeUndefined();
    expect(mats['Warm lights'].customProgramCacheKey()).not.toContain('hullSurface');
    expect(mats['Painted alloy'].customProgramCacheKey()).toContain('|hullSurface');
    // (a copy's userData does not carry it: a copy is taught again)
    expect(JSON.stringify(mats['Painted alloy'].userData)).not.toContain('uHsFrame');
  });
  it('runs after what the material was taught before, and hands the shader its uniforms', () => {
    const { root, mats } = hull();
    const m = mats['Painted alloy'];
    const seen = [];
    m.onBeforeCompile = (sh) => seen.push(sh.fragmentShader.includes('hsPaint'));
    m.customProgramCacheKey = () => 'livery';
    plateHull(root);
    const sh = { uniforms: {}, ...physical() };
    m.onBeforeCompile(sh, null);
    expect(seen).toEqual([false]);
    expect(sh.fragmentShader).toContain('hsPaint');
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
  it('has no turret to hand over: the file’s guns are part of its one hull mesh', () => {
    expect(turretAt(hull().root, 'port-1')).toBeNull();
  });
});
