import { describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import { REFLECT, REFLECT_SIZE, capSize, createPoseCache, guardReflector, hasPoseChanged, horizonSees, inFrustum, isReflectorVisible, poseOf } from './reflectorGuard';

const eye = (pos, look, fov = 60, aspect = 16 / 9) => {
  const c = new T.PerspectiveCamera(fov, aspect, 0.05, 200);
  c.position.set(...pos);
  c.lookAt(...look);
  c.updateMatrixWorld(true);
  c.updateProjectionMatrix();
  return c;
};
// a floor as the rooms lay theirs: a plane turned to face up, at y = 0
const floor = (w = 8, d = 30) => {
  const m = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshBasicMaterial());
  m.rotation.x = -Math.PI / 2;
  m.updateMatrixWorld(true);
  return m;
};

describe('a mirror floor taken only when it is seen', () => {
  it('sees the floor from over it looking along or down, not from under it nor looking up away from it', () => {
    expect(horizonSees(eye([0, 1.6, 5], [0, 1.2, -5]), 0)).toBe(true);
    expect(horizonSees(eye([0, 1.6, 5], [0, 0, 0]), 0)).toBe(true);
    // (straight up: every ray of the frustum rises)
    expect(horizonSees(eye([0, 1.6, 0], [0, 50, -1]), 0)).toBe(false);
    // (under the floor's plane: its back)
    expect(horizonSees(eye([0, -0.4, 5], [0, -0.4, -5]), 0)).toBe(false);
    // (a floor that is not at nought: the plane's own height)
    expect(horizonSees(eye([0, 1.6, 5], [0, 1.6, -5]), 2)).toBe(false);
  });

  it('wants a floor mesh in the frustum: none behind the eye', () => {
    const deck = floor();
    expect(inFrustum([deck], eye([0, 1.6, 10], [0, 0.8, 0]))).toBe(true);
    expect(inFrustum([deck], eye([0, 1.6, 40], [0, 1.6, 80]))).toBe(false);
    expect(inFrustum([null, deck], eye([0, 1.6, 10], [0, 0.8, 0]))).toBe(true);
    expect(isReflectorVisible(deck, eye([0, 1.6, 10], [0, 0.8, 0]), 0)).toBe(true);
    expect(isReflectorVisible([deck], eye([0, 1.6, 40], [0, 1.6, 80]), 0)).toBe(false);
    expect(isReflectorVisible(deck, eye([0, 1.6, 10], [0, 60, 9]), 0)).toBe(false);
  });

  it('holds each room’s target to its cap, at the frame’s own aspect', () => {
    expect(REFLECT_SIZE).toEqual({ bridge: [640, 384], corridor: [768, 448], hangar: [768, 432] });
    // (the hangar's live deck at 4K Ultra was 2,573 × 1,447: now its cap, at 16:9)
    expect(capSize(3840, 2160, REFLECT_SIZE.hangar)).toEqual([768, 432]);
    expect(capSize(2560, 1600, REFLECT_SIZE.hangar)).toEqual([691, 432]);
    // (a frame smaller than the cap is left its own size; never under 16)
    expect(capSize(640, 360, REFLECT_SIZE.hangar)).toEqual([640, 360]);
    expect(capSize(4, 2, [768, 432])).toEqual([16, 16]);
  });
});

describe('a mirror floor taken only when it would differ', () => {
  it('has moved past a millimetre, a turn of the quaternion past its epsilon, or another lens', () => {
    const c = eye([0, 1.6, 5], [0, 1.2, -5]);
    const pose = poseOf(c);
    expect(hasPoseChanged(pose, c)).toBe(false);
    c.position.x += REFLECT.posEps / 2;
    c.updateMatrixWorld(true);
    expect(hasPoseChanged(pose, c)).toBe(false);
    c.position.x += REFLECT.posEps * 2;
    c.updateMatrixWorld(true);
    expect(hasPoseChanged(pose, c)).toBe(true);
    poseOf(c, pose);
    c.rotation.y += 1e-3;
    c.updateMatrixWorld(true);
    expect(hasPoseChanged(pose, c)).toBe(true);
    poseOf(c, pose);
    c.fov += 3;
    c.updateProjectionMatrix();
    expect(hasPoseChanged(pose, c)).toBe(true);
    poseOf(c, pose);
    c.setViewOffset(1920, 1080, 0, 0, 960, 540);
    expect(hasPoseChanged(pose, c)).toBe(true);
    // (another camera, the same pose: drawn for it afresh; none held: yes)
    expect(hasPoseChanged(poseOf(c), c.clone())).toBe(true);
    expect(hasPoseChanged(null, c)).toBe(true);
  });

  it('takes every draw while the eye moves, and one in idleEvery while it stands', () => {
    const c = eye([0, 1.6, 5], [0, 1.2, -5]);
    const cache = createPoseCache({ idleEvery: 4 });
    const standing = Array.from({ length: 9 }, () => cache.due(c));
    expect(standing).toEqual([true, false, false, false, true, false, false, false, true]);
    c.position.z -= 0.05;
    c.updateMatrixWorld(true);
    expect(cache.due(c)).toBe(true);
    c.position.z -= 0.05;
    c.updateMatrixWorld(true);
    expect(cache.due(c)).toBe(true);
    expect(cache.due(c)).toBe(false);
    cache.reset();
    expect(cache.due(c)).toBe(true);
    // (an idleEvery of nought: never again while it stands)
    const never = createPoseCache({ idleEvery: 0 });
    expect([never.due(c), never.due(c), never.due(c), never.due(c), never.due(c)]).toEqual([true, false, false, false, false]);
  });
});

describe('a reflector guarded', () => {
  const reflector = () => {
    const mesh = floor();
    const target = new T.WebGLRenderTarget(1024, 640);
    mesh.getRenderTarget = () => target;
    mesh.onBeforeRender = vi.fn();
    return mesh;
  };

  it('draws its reflection in sight and when it would differ, round what it hides, at its size', () => {
    const mesh = reflector();
    const inner = mesh.onBeforeRender;
    const order = [];
    const bow = { visible: true };
    inner.mockImplementation(() => order.push(`draw:${bow.visible}`));
    guardReflector(mesh, { size: REFLECT_SIZE.bridge, around(draw) { bow.visible = false; draw(); bow.visible = true; } });
    const scene = new T.Scene();
    const c = eye([0, 1.6, 10], [0, 0.8, 0]);
    mesh.onBeforeRender({}, scene, c);
    expect(inner).toHaveBeenCalledTimes(1);
    expect(order).toEqual(['draw:false']);
    expect(bow.visible).toBe(true);
    expect([mesh.getRenderTarget().width, mesh.getRenderTarget().height]).toEqual([640, 384]);
    // (standing: three draws skipped, the fourth taken)
    for (let i = 0; i < 4; i++) mesh.onBeforeRender({}, scene, c);
    expect(inner).toHaveBeenCalledTimes(2);
    // (a pass in one material, the occlusion's normals: none)
    scene.overrideMaterial = new T.MeshNormalMaterial();
    c.position.x += 0.2;
    c.updateMatrixWorld(true);
    mesh.onBeforeRender({}, scene, c);
    expect(inner).toHaveBeenCalledTimes(2);
    scene.overrideMaterial = null;
    // (looking up and away from it: none)
    mesh.onBeforeRender({}, scene, eye([0, 1.6, 10], [0, 80, 9]));
    expect(inner).toHaveBeenCalledTimes(2);
    // (forced, as three's own forceUpdate: taken)
    mesh.forceUpdate = true;
    mesh.onBeforeRender({}, scene, c);
    expect(inner).toHaveBeenCalledTimes(3);
  });

  it('sizes its target by a rule, and is taken again when the size changes', () => {
    const mesh = reflector();
    const inner = mesh.onBeforeRender;
    let size = [768, 432];
    const guard = guardReflector(mesh, { size: () => size });
    const c = eye([0, 1.6, 10], [0, 0.8, 0]);
    const scene = new T.Scene();
    mesh.onBeforeRender({}, scene, c);
    mesh.onBeforeRender({}, scene, c);
    expect(inner).toHaveBeenCalledTimes(1);
    size = [576, 432];
    mesh.onBeforeRender({}, scene, c);
    expect(inner).toHaveBeenCalledTimes(2);
    expect(mesh.getRenderTarget().width).toBe(576);
    guard.unguard();
    expect(mesh.onBeforeRender).toBe(inner);
  });
});
