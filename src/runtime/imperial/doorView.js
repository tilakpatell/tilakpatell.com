// The room beyond an open door, drawn through it. The far room's own scene is drawn into a
// float picture from the same eye moved to the same place in that room, turned as that room is
// turned against this one (./deckDoor.js's `through`: the two door planes are one), with what
// stands on the near side of its door cut
// away (its own leaves and the wall behind them), and the near room shows that picture in its
// doorway: a pane at the door's plane, behind its leaves, that reads the picture at its own
// pixel. So the far room lines up with the near one exactly, from any place and at any angle,
// and goes on through the near room's own picture (its occlusion, air, bloom and film) as if
// it stood there. A pane drawn for any other eye (the deck's mirror) shows the doorway's dark.
//
// The far room is drawn only for a doorway in sight: the eye on the near room's side of the door's
// plane (from past it the pane is seen from behind, and drawn by no one) and the doorway's pane in
// its frustum (isDoorVisible). A doorway open but out of sight keeps its pane up, so a mirror's eye
// still finds the doorway's dark there, and costs no drawing of the room beyond.
//
//   SHARE: { [level]: share of the frame's pixels the far room is drawn at }, held to MAX ([w, h]) at most
//   isDoorVisible(mesh, side, camera) → bool   the pane `mesh` of the doorway at `side` in sight of `camera`
//   createDoorView(renderer, { level }) → view
//     view.pane(room, joinId, side, { half, height }) → the pane in that room's scene (made once,
//       left there: it is freed with the room)
//     view.draw({ near, far, id, from, to, opening, camera, open, width, height, shadows }) → bool   draws
//       the far room for this frame (near and far: built rooms; id: the join's; from, to: its two sides;
//       opening: the near room's { half, height } for it; width, height: the frame's pixels;
//       shadows: whether the far room is drawn with its shadow), and shows the near room's pane
//       while the door stands open; true when the far room was drawn (the doorway in sight)
//     view.forget(room)   a room's panes taken out of it and freed, before the room is freed (the
//       pane's picture and material are the view's own, never the room's to free)
//     view.dispose()

import * as T from 'three';
import { cut, frameOf, through } from './deckDoor';
import { capSize, inFrustum } from './reflectorGuard';

export const SHARE = Object.freeze({ ultra: 0.65, high: 0.55, mid: 0.45, low: 0.35 });
// (a doorway is a small part of the frame: the room beyond it is drawn at no more than this, 4K or not)
export const MAX = Object.freeze([1920, 1080]);

const _eye = new T.Vector3();
export function isDoorVisible(mesh, side, camera) {
  const { mid, dir } = frameOf(side);
  camera.updateMatrixWorld();
  _eye.setFromMatrixPosition(camera.matrixWorld);
  // (the walker's way out is `dir`: the eye stands inside while it is behind the plane along it)
  if ((_eye.x - mid[0]) * dir[0] + (_eye.z - mid[1]) * dir[1] >= 0) return false;
  mesh.updateWorldMatrix(true, false);
  return inFrustum([mesh], camera);
}
// the doorway's dark, for a mirror's eye: the far room's light is not in it
const DARK = new T.Color(0.012, 0.013, 0.015);

export function createDoorView(renderer, { level = 'high' } = {}) {
  const share = SHARE[level] ?? SHARE.high;
  const target = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: true });
  const eye = new T.PerspectiveCamera();
  const turn = new T.Quaternion(), up = new T.Vector3(0, 1, 0);
  const plane = new T.Plane();
  const size = new T.Vector2();
  let main = null;
  const material = new T.ShaderMaterial({
    uniforms: { view: { value: target.texture }, screen: { value: new T.Vector2(1, 1) }, seen: { value: 1 }, dark: { value: DARK } },
    vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D view; uniform vec2 screen; uniform float seen; uniform vec3 dark;
      void main() {
        vec3 c = seen > 0.5 ? texture2D(view, gl_FragCoord.xy / screen).rgb : dark;
        gl_FragColor = vec4(c, 1.0);
      }`,
    toneMapped: false,
    // (it stands a few millimetres before the wall behind the leaves: it wins there)
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  const panes = new Map();
  const keyOf = (room, id) => `${room.id}:${id}`;
  function pane(room, id, side, { half, height }) {
    const key = keyOf(room, id);
    if (panes.has(key)) return panes.get(key);
    const mesh = new T.Mesh(new T.PlaneGeometry(half * 2, height), material);
    mesh.name = 'door-view';
    mesh.userData.noLightmap = true;
    // at the door's plane, facing into the room: back along the way a walker leaves by
    const f = frameOf(side);
    mesh.position.set(f.mid[0], f.y + height / 2, f.mid[1]);
    mesh.rotation.y = Math.atan2(-f.dir[0], -f.dir[1]);
    mesh.visible = false;
    mesh.frustumCulled = true;
    mesh.onBeforeRender = (r, scene, camera) => {
      // (read at the pixel of whatever this pass draws into: the picture's buffer)
      const t = r.getRenderTarget();
      if (t) material.uniforms.screen.value.set(t.width, t.height);
      else r.getDrawingBufferSize(material.uniforms.screen.value);
      material.uniforms.seen.value = camera === main ? 1 : 0;
      material.uniformsNeedUpdate = true;
    };
    room.scene.add(mesh);
    panes.set(key, mesh);
    return mesh;
  }
  function forget(room) {
    for (const [key, mesh] of [...panes]) {
      if (!key.startsWith(room.id + ':')) continue;
      mesh.parent?.remove(mesh);
      mesh.geometry.dispose();
      panes.delete(key);
    }
  }
  function draw({ near, far, from, to, camera, open, width, height, id, opening, shadows }) {
    const mesh = pane(near, id, from, opening);
    mesh.visible = open > 0.001;
    if (!mesh.visible || !isDoorVisible(mesh, from, camera)) return false;
    main = camera;
    const way = through(from, to);
    eye.copy(camera, false);
    eye.position.fromArray(way.point(camera.position.toArray()));
    eye.quaternion.copy(turn.setFromAxisAngle(up, way.turn)).multiply(camera.quaternion);
    eye.updateMatrixWorld(true);
    const { normal, constant } = cut(to);
    plane.normal.set(...normal);
    plane.constant = constant;
    const [w, h] = capSize(width * share, height * share, MAX);
    if (target.width !== w || target.height !== h) target.setSize(w, h);
    const was = { target: renderer.getRenderTarget(), clip: renderer.clippingPlanes, shadows: renderer.shadowMap.enabled, size: renderer.getSize(size).clone() };
    renderer.setRenderTarget(target);
    renderer.clippingPlanes = [plane];
    renderer.shadowMap.enabled = Boolean(shadows ?? was.shadows);
    renderer.clear();
    renderer.render(far.scene, eye);
    renderer.clippingPlanes = was.clip;
    renderer.shadowMap.enabled = was.shadows;
    renderer.setRenderTarget(was.target);
    return true;
  }
  return {
    pane, draw, forget,
    dispose() {
      for (const mesh of panes.values()) {
        mesh.parent?.remove(mesh);
        mesh.geometry.dispose();
      }
      panes.clear();
      material.dispose();
      target.dispose();
    },
  };
}
