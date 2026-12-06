import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { clipsFor, prepare, riggedFigure, sided, walkable } from './bots';

// A robot as a loader gives one: a skinned box on a humanoid skeleton named
// as Meshy and Mixamo name theirs (rig.js reads High Moon's the same way),
// its arms hanging, legs straight; with an idle clip when asked.
function template({ idle = false } = {}) {
  const bone = (name, x, y, parent, z = 0) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, z);
    parent?.add(b);
    return b;
  };
  const hips = bone('Hips', 0, 1);
  const spine = bone('Spine', 0, 0.2, hips);
  const neck = bone('Neck', 0, 0.35, spine);
  bone('HeadTop_End', 0, 0.2, bone('Head', 0, 0.1, neck));
  for (const [s, x] of [
    ['Left', 1],
    ['Right', -1],
  ]) {
    const arm = bone(`${s}Arm`, 0.2 * x, 0.3, spine);
    const fore = bone(`${s}ForeArm`, 0, -0.3, arm);
    bone(`${s}Hand`, 0, -0.25, fore);
    const thigh = bone(`${s}UpLeg`, 0.1 * x, -0.05, hips);
    const calf = bone(`${s}Leg`, 0, -0.45, thigh);
    const foot = bone(`${s}Foot`, 0, -0.42, calf);
    bone(`${s}ToeBase`, 0, -0.05, foot, 0.12);
  }
  const bones = [];
  hips.traverse((o) => o.isBone && bones.push(o));
  const geometry = new THREE.BoxGeometry(0.5, 1.75, 0.3).translate(0, 0.875, 0);
  const n = geometry.attributes.position.count;
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(n * 4).fill(0), 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => (i % 4 === 0 ? 1 : 0)), 4));
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial());
  hips.updateMatrixWorld(true); // (bound where the bones stand)
  mesh.bind(new THREE.Skeleton(bones));
  const scene = new THREE.Group();
  scene.add(hips, mesh);
  const animations = [];
  if (idle) {
    // the chest rising and falling, the arms swaying
    const times = [0, 1, 2];
    const q = (a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a).toArray();
    animations.push(
      new THREE.AnimationClip('Scene', 2, [
        new THREE.QuaternionKeyframeTrack('Spine.quaternion', times, [...q(0), ...q(0.05), ...q(0)]),
        new THREE.QuaternionKeyframeTrack('LeftArm.quaternion', times, [...q(0.1), ...q(-0.1), ...q(0.1)]),
      ]),
    );
  }
  return { scene, animations };
}

const spec = (more = {}) => ({ metres: 7, role: 'enemy', ...more });
const make = (more = {}, opts = {}) => {
  const t = template(opts);
  const f = riggedFigure('trooper', spec(more), t.scene, t.animations, { seed: opts.seed ?? 1 });
  const root = new THREE.Group();
  root.add(f.group);
  return { f, root };
};
const world = (o) => {
  o.updateWorldMatrix(true, false);
  return o.getWorldPosition(new THREE.Vector3());
};
const ankles = (f) => [f.fig.bones.footL, f.fig.bones.footR].map(world);

describe('a robot on its feet', () => {
  it('stands on the floor, and keeps the foot that’s down on it as it walks', () => {
    const { f } = make();
    f.update(1 / 60);
    const stand = Math.min(...ankles(f).map((p) => p.y));
    expect(stand).toBeGreaterThan(-0.05);
    let worst = 0;
    let lowestHips = Infinity;
    for (let i = 0; i < 240; i++) {
      f.play('walk', { speed: 5 });
      f.group.position.z += 5 / 60;
      f.update(1 / 60);
      if (i > 60) {
        worst = Math.max(worst, Math.abs(Math.min(...ankles(f).map((p) => p.y)) - stand));
        lowestHips = Math.min(lowestHips, f.fig.holder.position.y);
      }
    }
    // (the planted foot stays down to a few centimetres, and the hips come
    // down as the legs open: the weight in each step)
    expect(worst).toBeLessThan(0.06);
    expect(lowestHips).toBeLessThan(f.fig.hipHeight - 0.02);
  });

  it('turns its legs to a strafe and keeps its chest and gun ahead', () => {
    const { f } = make();
    for (let i = 0; i < 90; i++) {
      f.play('walk', { speed: 0, side: 4, aim: [0, 0, 1] });
      f.update(1 / 60);
    }
    expect(f.fig.body.rotation.y).toBeLessThan(-1);
    // the gun hand out ahead of the figure, not off to the side it walks
    f.group.updateMatrixWorld(true);
    const hand = world(f.fig.bones.handR);
    const shoulder = world(f.fig.bones.armR);
    expect(hand.z - shoulder.z).toBeGreaterThan(0.3);
  });

  it('goes over about its feet the way it was knocked, and lies there', () => {
    const { f } = make();
    f.update(1 / 60);
    for (let i = 0; i < 240; i++) {
      f.play('dead', { fall: [1, 0] });
      f.update(1 / 60);
    }
    f.group.updateMatrixWorld(true);
    const head = world(f.fig.bones.head);
    expect(head.y).toBeLessThan(0.6);
    expect(head.x).toBeGreaterThan(1.2);
  });

  it('turns its head to what it looks at, on its left', () => {
    const { f } = make();
    for (let i = 0; i < 120; i++) {
      f.look({ x: 20, y: 5, z: 5 });
      f.update(1 / 60);
    }
    f.group.updateMatrixWorld(true);
    const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(f.fig.bones.head.getWorldQuaternion(new THREE.Quaternion()));
    const rest = make().f;
    rest.update(1 / 60);
    rest.group.updateMatrixWorld(true);
    const was = new THREE.Vector3(0, 0, 1).applyQuaternion(rest.fig.bones.head.getWorldQuaternion(new THREE.Quaternion()));
    expect(ahead.x - was.x).toBeGreaterThan(0.4);
  });

  it('waves with its right hand up by its head', () => {
    const { f } = make();
    for (let i = 0; i < 60; i++) {
      f.gesture('wave', { t: i / 60, hold: 2.4 });
      f.update(1 / 60);
    }
    f.group.updateMatrixWorld(true);
    expect(world(f.fig.bones.handR).y).toBeGreaterThan(world(f.fig.bones.armR).y);
  });
});

describe('a robot with an idle of its own', () => {
  // the most any bone turns in one frame
  const jolt = (f, frames, each) => {
    const bones = [];
    f.fig.model.traverse((o) => o.isBone && bones.push(o));
    let last = bones.map((b) => b.quaternion.clone());
    let worst = 0;
    for (let i = 0; i < frames; i++) {
      each(i);
      f.update(1 / 60);
      bones.forEach((b, k) => {
        worst = Math.max(worst, b.quaternion.angleTo(last[k]));
        last[k] = b.quaternion.clone();
      });
    }
    return worst;
  };

  it('fades from its clip into a walk and back, never jumping', () => {
    const { f } = make({ clips: { idle: 'Scene' } }, { idle: true });
    for (let i = 0; i < 60; i++) {
      f.play('idle');
      f.update(1 / 60);
    }
    const into = jolt(f, 60, () => f.play('walk', { speed: 4 }));
    const out = jolt(f, 120, () => f.play('idle'));
    // (a turn of a tenth of a radian in a frame is a pop; a stride's own is far under)
    expect(into).toBeLessThan(0.12);
    expect(out).toBeLessThan(0.12);
  });

  it('lets go of a held clip with a fade, not a pop', () => {
    const t = template({ idle: true });
    const f = riggedFigure('megatron-foc', { metres: 10, role: 'boss', clips: { transform: 'Scene' } }, t.scene, t.animations, { seed: 2 });
    f.hold('Scene', 0.5);
    f.update(1 / 60);
    // (from the last frame drawn held: stopping the clip puts the bones back
    // as they were before it, a frame nobody sees)
    const worst = jolt(f, 40, (i) => {
      if (i === 0) f.release();
      f.play('idle');
    });
    expect(worst).toBeLessThan(0.12);
  });
});

describe('a model made ready to rig', () => {
  // a second armature in the file, as the High Moon packs have: bones of the
  // same names, and nothing skinned to them
  const withSpare = () => {
    const t = template();
    const spare = new THREE.Bone();
    spare.name = 'Hips';
    const thigh = new THREE.Bone();
    thigh.name = 'LeftUpLeg';
    spare.add(thigh);
    const holder = new THREE.Group();
    holder.add(spare);
    t.scene.children.unshift(holder); // (found first, as in the sniper's file)
    holder.parent = t.scene;
    return t;
  };

  it('drops an armature nothing is skinned to, so the bones found are the mesh’s own', () => {
    const t = withSpare();
    const model = prepare(t.scene, {});
    const hips = [];
    model.traverse((o) => o.isBone && o.name === 'Hips' && hips.push(o));
    expect(hips).toHaveLength(1);
    let mesh = null;
    model.traverse((o) => (mesh ??= o.isSkinnedMesh ? o : null));
    expect(mesh.skeleton.bones).toContain(hips[0]);
    // (and the file's own scene is left as it was loaded)
    let n = 0;
    t.scene.traverse((o) => o.isBone && o.name === 'Hips' && n++);
    expect(n).toBe(2);
  });

  it('takes out the meshes the catalogue hides, and moves a loose bone under another where it stands', () => {
    const t = template();
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
    plane.name = 'Object_50';
    const circle = new THREE.Group();
    circle.name = 'Circle_33';
    circle.add(plane);
    t.scene.add(circle);
    let head = null;
    t.scene.traverse((o) => (head ??= o.name === 'Head' ? o : null));
    t.scene.children[0].add(head); // (hung from the hips, as Arcee's is from her root)
    t.scene.updateMatrixWorld(true);
    const before = world(head);
    const model = prepare(t.scene, { hide: '^Circle', graft: { Head: 'Neck' } });
    const names = [];
    model.traverse((o) => o.isMesh && names.push(o.name));
    expect(names).not.toContain('Object_50');
    let grafted = null;
    model.traverse((o) => (grafted ??= o.name === 'Head' ? o : null));
    expect(grafted.parent.name).toBe('Neck');
    expect(world(grafted).distanceTo(before)).toBeLessThan(1e-6);
  });

  it('walks a rig by the catalogue’s names where the guesses miss it', () => {
    const t = template();
    const rename = { LeftUpLeg: 'Thighl_5', RightUpLeg: 'Thighr_8', LeftLeg: 'Legl_4', RightLeg: 'Legr_7' };
    t.scene.traverse((o) => rename[o.name] && (o.name = rename[o.name]));
    expect(walkable(t.scene)).toBe(false);
    expect(walkable(t.scene, { thighL: 'Thighl', thighR: 'Thighr', calfL: 'Legl', calfR: 'Legr' })).toBe(true);
  });
});

describe('a rig whose sides are named the wrong way round', () => {
  // (as three of the Fall of Cybertron rips are: every Left… on its right)
  const mirrored = () => {
    const t = template();
    t.scene.traverse((o) => {
      if (/^Left/.test(o.name)) o.name = o.name.replace(/^Left/, 'Right');
      else if (/^Right/.test(o.name)) o.name = o.name.replace(/^Right/, 'Left');
    });
    return t;
  };

  it('is read by where its arms are, so its left hand hangs on its left', () => {
    const t = mirrored();
    expect(sided(t.scene)).toMatchObject({ armL: 'RightArm', armR: 'LeftArm', footL: 'RightFoot', thighR: 'LeftUpLeg' });
    const f = riggedFigure('trooper', spec(), t.scene, [], { seed: 1 });
    for (let i = 0; i < 30; i++) {
      f.play('idle');
      f.update(1 / 30);
    }
    expect(world(f.fig.bones.handL).x).toBeGreaterThan(0.2);
    expect(world(f.fig.bones.handR).x).toBeLessThan(-0.2);
  });

  it('leaves a rig named right as it is', () => {
    const named = { head: 'Head' };
    expect(sided(template().scene, named)).toBe(named);
  });
});

describe('a robot whose idle stands it side-on', () => {
  it('is turned back to face where it faces while its clip plays', () => {
    const t = template();
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 1.2).toArray();
    const clip = new THREE.AnimationClip('Scene', 2, [new THREE.QuaternionKeyframeTrack('Hips.quaternion', [0, 2], [...turn, ...turn])]);
    const f = riggedFigure('trooper', spec({ clips: { idle: 'Scene' } }), t.scene, [clip], { seed: 1 });
    for (let i = 0; i < 90; i++) {
      f.play('idle');
      f.update(1 / 30);
    }
    const across = world(f.fig.bones.armL).sub(world(f.fig.bones.armR));
    expect(across.x).toBeGreaterThan(0.3);
    expect(Math.abs(Math.atan2(-across.z, across.x))).toBeLessThan(0.05);
  });
});

describe('a robot back on its idle after a gesture', () => {
  it('has the arm it raised back where its clip holds it, though the clip never moves that arm', () => {
    const t = template();
    const still = new THREE.Quaternion().toArray();
    const sway = (a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a).toArray();
    // (the right arm held as it hangs, all the clip through; the spine breathing)
    const clip = new THREE.AnimationClip('Scene', 2, [
      new THREE.QuaternionKeyframeTrack('RightArm.quaternion', [0, 2], [...still, ...still]),
      new THREE.QuaternionKeyframeTrack('RightForeArm.quaternion', [0, 2], [...still, ...still]),
      new THREE.QuaternionKeyframeTrack('Spine.quaternion', [0, 1, 2], [...sway(0), ...sway(0.05), ...sway(0)]),
    ]);
    const f = riggedFigure('trooper', spec({ clips: { idle: 'Scene' } }), t.scene, [clip], { seed: 1 });
    const tick = (n, each = () => {}) => {
      for (let i = 0; i < n; i++) {
        f.play('idle');
        each();
        f.update(1 / 30);
      }
    };
    tick(40);
    const hung = world(f.fig.bones.handR).y;
    tick(40, () => f.gesture('fist'));
    expect(world(f.fig.bones.handR).y).toBeGreaterThan(hung + 0.4);
    f.gesture(null);
    tick(60);
    expect(world(f.fig.bones.handR).y).toBeCloseTo(hung, 1);
  });
});

describe('a model’s clips, once it’s ready to rig', () => {
  it('lose the tracks of what was taken out, and are the same clips when nothing was', () => {
    const t = template({ idle: true });
    expect(clipsFor(t.scene, t.animations)[0]).toBe(t.animations[0]);
    const more = new THREE.AnimationClip('Scene', 2, [...t.animations[0].tracks, new THREE.VectorKeyframeTrack('WEP_Body_XB_0107.position', [0, 2], [0, 0, 0, 0, 1, 0])]);
    const [clip] = clipsFor(t.scene, [more]);
    expect(clip.tracks.map((k) => k.name)).toEqual(t.animations[0].tracks.map((k) => k.name));
    expect(clip.duration).toBe(2);
  });
});
