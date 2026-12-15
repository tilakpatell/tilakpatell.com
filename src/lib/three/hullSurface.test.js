import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { HARDPOINTS, SCARS, SURFACE, SURFACE_ON, fieldTone, plateHull, scar, surfaceShader, turretAt } from './hullSurface';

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

describe('the paint is the file’s', () => {
  it('has no gain, no ceiling and no lean of its own: every term is a multiplier round one', () => {
    for (const k of ['gain', 'knee', 'ceiling', 'hue']) expect(SURFACE[k], k).toBeUndefined();
    const fs = surfaceShader(physical()).fragmentShader;
    expect(fs).not.toContain('hsPaint');
    expect(fs).not.toContain('hsLean');
    expect(fs).toContain('hsC *= hsTone * ( 1.0 - hsG );');
    // the mean of a field's tone over its hash is one: the layer moves no hull's mean grey but by its grime
    let sum = 0;
    for (let i = 0; i <= 100; i++) sum += fieldTone(i / 100);
    expect(sum / 101).toBeCloseTo(1, 12);
    expect(FILE_MEAN).toBeCloseTo(0.26, 2);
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
  it('hands over a mount at each of the hull’s own eight heavy turrets, and draws nothing there', () => {
    const { root } = hull();
    expect(Object.keys(HARDPOINTS)).toHaveLength(8);
    const before = root.children.length;
    const mount = turretAt(root, 'port-1');
    expect(mount.isObject3D).toBe(true);
    expect(mount.isMesh).toBeFalsy();
    expect(mount.children).toHaveLength(0);
    expect(mount.position.toArray()).toEqual([-207, 59.4, 162]);
    expect(turretAt(root, 'port-1')).toBe(mount); // (the same mount each time)
    expect(root.children.length).toBe(before + 1);
    // port and starboard mirror each other across the keel, bow to stern
    for (let i = 1; i <= 4; i++) {
      const [px, py, pz] = HARDPOINTS[`port-${i}`];
      expect(HARDPOINTS[`starboard-${i}`]).toEqual([-px, py, pz]);
      if (i > 1) expect(pz).toBeGreaterThan(HARDPOINTS[`port-${i - 1}`][2]);
    }
    expect(turretAt(root, 'ion-1')).toBeNull();
    expect(turretAt(root, 'toString')).toBeNull();
    expect(turretAt(null, 'port-1')).toBeNull();
  });

});
