// The key's shadow from the one ship you fly, on itself (classic renderer):
// the directional light's orthographic shadow box framed round the ship's
// bounding sphere where three's shadow camera already looks, so the light's
// own position and target are left as whoever sets them has them. The box
// moves with the ship, not snapped to texels: a moving ship's own shadow
// stays still on it that way. The design: docs/superpowers/specs/2026-12-11-space-light-design.md (C).
//
// The sphere is measured in the ship's own frame (heroSphere), so the box is
// as wide however the ship is turned: measured in the world's axes it grew
// by up to two thirds as the ship yawed, the map's texels with it, and
// jumped each time it was measured again. It reaches the ship's furthest
// part, not its box's corner: the RV's wing tip, a fifth nearer.
//
// What casts is drawn from its far side (three's own choice for a one-sided
// material), so a lit face never shades itself and the bias has only the
// faces turned from the light to keep clean: one texel along the normal, and
// a little in depth. The edge is five taps on a disc (three's PCF) whose
// width is a share of the box, SOFT, not a count of texels: a finer map
// draws the same edge with less grain, not a thinner one.
//
//   shadowBounds(lightPos, targetPos, centre, r) → { left, right, top, bottom, near, far }
//       the box, in the view of a camera at lightPos looking at targetPos (as
//       three's DirectionalLightShadow places it), round a sphere
//   heroSphere(group, out, counts) → out: { at, r, reach } in the group's own frame
//       (at: the middle of the box round its visible meshes; r: that box's
//       corner; reach: its furthest mesh's, never more: of those `counts(mesh)`
//       says yes to, when given, so a glow or a shield's flash round the
//       ship doesn't widen its shadow's box), r 0 with none
//   heroSignature(group) → a number that changes as a mesh under it comes, goes or is hidden
//   shadowRoles(material | [materials]) → { cast, receive }: lit and solid casts, lit takes it
//   softTexels(size) → the edge's radius in texels at a map's size (SOFT of it, a texel and a half at least)
//   createHeroShadow(light, { size }) → { fit(centre, r), setSize(n), star(theta), size }
//     star(theta): the key's star's angular radius, for the edge ./starShadow.js draws on a level that
//     takes it (the renderer's map then three's basic one): the band from the star's true size, not SOFT
//   SHADOW_TYPE: the renderer's map type the ship's shadow wants (three's basic: ./starShadow.js reads raw depth)

import * as THREE from 'three';
import { setStar } from './starShadow';

export const SHADOW_TYPE = THREE.BasicShadowMap;

const eye = new THREE.Object3D();
const at = new THREE.Vector3();

export function shadowBounds(lightPos, targetPos, centre, r) {
  eye.position.copy(lightPos);
  // (three's shadow camera: up +y, looking at the target)
  eye.up.set(0, 1, 0);
  eye.lookAt(targetPos);
  eye.updateMatrixWorld(true);
  at.copy(centre).applyMatrix4(eye.matrixWorld.clone().invert());
  // (Object3D.lookAt turns an object's +z toward the target; a camera's −z.
  // A camera's view is the object's turned half round y: x and z flip)
  const x = -at.x;
  const y = at.y;
  const depth = at.z; // (along the way the camera looks)
  return { left: x - r, right: x + r, bottom: y - r, top: y + r, near: depth - r, far: depth + r };
}

// the ship's visible meshes, whether or not the ship itself is shown (in the seat it is hidden, and comes back)
function meshes(group, each) {
  const walk = (o) => {
    if (!o.visible) return;
    if (o.isMesh && o.geometry?.attributes?.position) each(o);
    for (const c of o.children) walk(c);
  };
  for (const c of group.children) walk(c);
}

const inv = new THREE.Matrix4();
const local = new THREE.Matrix4();
const whole = new THREE.Box3();
const part = new THREE.Box3();
const corner = new THREE.Vector3();

export function heroSphere(group, out, counts = null) {
  group.updateWorldMatrix(true, true);
  inv.copy(group.matrixWorld).invert();
  const boxOf = (o) => {
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    return part.copy(o.geometry.boundingBox);
  };
  whole.makeEmpty();
  meshes(group, (o) => whole.union(boxOf(o).applyMatrix4(local.multiplyMatrices(inv, o.matrixWorld))));
  out.r = out.reach = 0;
  if (whole.isEmpty()) return out;
  whole.getCenter(out.at);
  out.r = whole.min.distanceTo(whole.max) / 2;
  // (each mesh's own box, its corners turned into the ship's frame: the furthest of them)
  let far = 0;
  meshes(group, (o) => {
    if (counts && !counts(o)) return;
    const b = boxOf(o);
    local.multiplyMatrices(inv, o.matrixWorld);
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(local);
      far = Math.max(far, corner.distanceToSquared(out.at));
    }
  });
  out.reach = far > 0 ? Math.min(out.r, Math.sqrt(far)) : out.r; // (nothing counted: the whole box)
  return out;
}

export function heroSignature(group) {
  let n = 0;
  meshes(group, (o) => (n = (Math.imul(n, 31) + o.id + 1) | 0));
  return n;
}

const lit = (m) => Boolean(m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial));

// Glass takes the shadow (a pane in the wing's shade has none of the star's
// glint) and casts none: a blended pane in the depth pass is a solid sheet,
// and would black out the cabin behind it.
export function shadowRoles(material) {
  const mats = Array.isArray(material) ? material : [material];
  const receive = mats.length > 0 && mats.every(lit);
  return { cast: receive && mats.every((m) => !m.transparent), receive };
}

// The box's sphere when a station stands by the ship: the ship's own (at, r), or, when a station's centre
// is within STATION_REACH of its own radii of the ship's, one sphere round both, so the key's shadow falls
// from the station on itself, its hangar and the ship as from the ship on itself. Pure: [x, y, z] and radii.
//   fitOf(ship, station, { reach }) → { at: [x, y, z], r, both }
// BOTH_SIZE: the map's size on High while it frames both (the ship's texels kept near where they were)
export const STATION_REACH = 3;
export const BOTH_SIZE = 4096;
export function fitOf(ship, station = null, { reach = STATION_REACH } = {}) {
  const own = { at: [ship.at[0], ship.at[1], ship.at[2]], r: ship.r, both: false };
  if (!station || !(station.r > 0)) return own;
  const d = [station.at[0] - ship.at[0], station.at[1] - ship.at[1], station.at[2] - ship.at[2]];
  const dist = Math.hypot(d[0], d[1], d[2]);
  if (dist > reach * station.r) return own;
  // (one inside the other: the larger; else the sphere through both far sides, on the line between them)
  if (dist + ship.r <= station.r) return { at: [...station.at], r: station.r, both: true };
  if (dist + station.r <= ship.r) return { ...own, both: true };
  const r = (dist + ship.r + station.r) / 2;
  const k = (r - ship.r) / dist;
  return { at: [ship.at[0] + d[0] * k, ship.at[1] + d[1] * k, ship.at[2] + d[2] * k], r, both: true };
}
// the map's size for a level's own size: grown on High (2,048) while it frames both, else as it is
export const sizeFor = (size, both) => (both && size === 2048 ? BOTH_SIZE : size);

// the edge's half-width as a share of the box: two texels of a 2,048 map;
// a texel and a half at least, under which a coarse map's edge shows its steps
export const SOFT = 2 / 2048;
export const softTexels = (size) => Math.max(1.5, SOFT * size);
const SPARE = 1.05; // the box, a twentieth past the sphere

export function createHeroShadow(light, { size = 2048 } = {}) {
  light.castShadow = true;
  light.shadow.mapSize.set(size, size);
  light.shadow.radius = softTexels(size);
  light.shadow.bias = -0.0004;
  const lp = new THREE.Vector3();
  const tp = new THREE.Vector3();
  const me = {
    size,
    // frame the box round a sphere (world space)
    fit(centre, r) {
      const cam = light.shadow.camera;
      // (the light as it stands now, as the shadow pass will read it: it may have moved since it was last drawn)
      light.updateMatrixWorld();
      light.target.updateMatrixWorld();
      lp.setFromMatrixPosition(light.matrixWorld);
      tp.setFromMatrixPosition(light.target.matrixWorld);
      const b = shadowBounds(lp, tp, centre, r * SPARE);
      cam.left = b.left;
      cam.right = b.right;
      cam.top = b.top;
      cam.bottom = b.bottom;
      cam.near = b.near;
      cam.far = b.far;
      cam.updateProjectionMatrix();
      light.shadow.normalBias = (2 * r * SPARE) / me.size; // (a texel across, in the world's units)
      setStar(me.theta, { depth: cam.far - cam.near, width: cam.right - cam.left });
    },
    theta: 0,
    // the star's angular radius (radians): the edge's width per metre of gap, from the next fit
    star(theta) {
      me.theta = Math.max(0, theta || 0);
    },
    // a sharper or a softer map, at once (nothing recompiles: the old one's freed)
    setSize(n) {
      if (n === me.size) return;
      me.size = n;
      light.shadow.mapSize.set(n, n);
      light.shadow.radius = softTexels(n);
      light.shadow.map?.dispose();
      light.shadow.map = null;
    },
  };
  return me;
}
