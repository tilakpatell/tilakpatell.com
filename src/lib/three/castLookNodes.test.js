import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import * as GPU from 'three/webgpu';
import { castMaterial, dressFigure, paintShip, SCARS } from './castLookNodes';

// a figure as the loader gives one of the peoples: a skinned body, a bone with a piece of kit on it
function figure() {
  const root = new THREE.Group();
  const hips = new THREE.Bone();
  hips.name = 'Hips';
  const spine = new THREE.Bone();
  spine.name = 'Spine02';
  hips.add(spine);
  const helm = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map: new THREE.Texture() }));
  helm.userData = { kit: 'helm', hidden: true };
  helm.material.userData.castMask = [[60, 60, 64], [20, 20, 20], [200, 200, 200]];
  spine.add(helm);
  const body = new THREE.SkinnedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map: new THREE.Texture() }));
  body.material.userData.castMask = [[90, 110, 70], [50, 40, 30], [210, 140, 40]];
  body.bind(new THREE.Skeleton([hips, spine]));
  root.add(hips, body);
  return { root, hips, spine, helm, body };
}

const PLAN = { tint: [0x7a5a4a, 0x2a2a30, 0x60c0d0], scale: 1.12, bones: { Spine02: [1.18, 1, 1.15] }, show: ['helm'], scars: [{ kind: 'scar', at: [0, 1.6, 0.1], dir: [0, -1, 0], len: 0.1, width: 0.012 }] };

describe('a person drawn on their people’s model', () => {
  it('scales the build’s bones and the whole figure, and shows the kit asked for', () => {
    const f = figure();
    dressFigure(f.root, PLAN);
    expect(f.spine.scale.toArray()).toEqual([1.18, 1, 1.15]);
    expect(f.hips.scale.toArray()).toEqual([1, 1, 1]);
    expect(f.root.scale.x).toBeCloseTo(1.12);
    expect(f.helm.visible).toBe(true);
    const g = figure();
    dressFigure(g.root, { ...PLAN, show: [] });
    expect(g.helm.visible).toBe(false);
  });

  it('gives each person materials of their own, tinted by their palette, the file’s left as they were', () => {
    const f = figure();
    const before = f.body.material;
    const dressed = dressFigure(f.root, PLAN);
    expect(f.body.material).not.toBe(before);
    expect(f.body.material.isNodeMaterial).toBe(true);
    const u = f.body.material.userData.castLook;
    expect(u.tints.map((t) => t.value.getHex())).toEqual(PLAN.tint.map((h) => new THREE.Color(h).getHex()));
    // (the file's three colours, read from its extras, in the working space)
    expect(u.centres[0].value.getHex(THREE.SRGBColorSpace)).toBe(0x5a6e46);
    // (a mark's place a fraction of the geometry's box, its width of the box's height: a unit box here)
    expect(u.scars[0].width.value).toBeCloseTo(0.012);
    expect(u.scars[0].at.value.toArray()).toEqual([-0.5, 1.1, -0.4]);
    expect(u.scars[1].width.value).toBe(0);
    expect(SCARS).toBe(4);
    dressed.dispose();
  });

  it('dresses the kit in the palette’s gear colours, not its skin', () => {
    const f = figure();
    dressFigure(f.root, PLAN);
    const u = f.helm.material.userData.castLook;
    expect(u.tints[0].value.getHex()).toBe(new THREE.Color(PLAN.tint[1]).getHex());
  });

  it('leaves a material with no castMask its own colours', () => {
    const m = castMaterial(new THREE.MeshStandardMaterial(), { tint: PLAN.tint, scars: [] });
    expect(m.userData.castLook.amount.value).toBe(0);
  });

  it('builds to WGSL, the tint and a scar in it', () => {
    const f = figure();
    dressFigure(f.root, PLAN);
    const r = new GPU.WebGPURenderer({ canvas: { style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => null, width: 1, height: 1 } });
    r.hasFeature = () => false;
    r.backend.renderer = r;
    // (three r187 shares bind groups through the renderer's bindings, which init() makes: none here, so each group is its own)
    r._bindings = { getSharedBindGroup: (group) => group };
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), f.body.material);
    const b = new GPU.WGSLNodeBuilder(mesh, r);
    b.material = f.body.material;
    b.camera = new THREE.PerspectiveCamera();
    b.scene = new THREE.Scene();
    b.lightsNode = r.lighting.getNode(b.scene, b.camera);
    b.build();
    expect(b.fragmentShader).toMatch(/exp\(/);
    expect(b.fragmentShader).toMatch(/smoothstep\(/);
  });
});

describe('a ship in its pilot’s colours', () => {
  it('is tinted, scorched where the plan says, its parts shown or hidden', () => {
    const root = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    hull.material.userData.castMask = [[80, 80, 90], [30, 30, 30], [200, 120, 40]];
    const pods = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    pods.userData.kit = 'pods';
    const fins = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    fins.userData.kit = 'fins';
    root.add(hull, pods, fins);
    const painted = paintShip(root, { tint: PLAN.tint, scorch: [{ at: [0.3, 0.1, 0.2], size: 0.12 }], show: ['pods'] });
    expect(pods.visible).toBe(true);
    expect(fins.visible).toBe(false);
    const u = hull.material.userData.castLook;
    expect(u.scars[0].kind.value).toBe(1);
    expect(u.scars[0].width.value).toBeCloseTo(0.12);
    expect(u.scars[0].at.value.toArray().map((x) => +x.toFixed(6))).toEqual([-0.2, -0.4, -0.3]);
    painted.dispose();
  });
});
