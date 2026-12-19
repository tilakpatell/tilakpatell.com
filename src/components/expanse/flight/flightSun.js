// The sun's shadow on a planet, as a light of its own: three's SunLight (two shadow squares in one
// map, side by side: a near one and a far one, each sampled by how far ahead of the lens a point
// is), black, so it lights nothing and only casts. The flight's sun stays the directional light
// every other part reads (the sea, the crew's bodies, the ships' liveries hook three's directional
// loop); ./flightShade.js lays these squares on that light. The squares are placed by
// ./sunShadowRules.js in place of three's own split of the view.
//
// three's SunLightShadow splits the view between the lens and the shadows' reach half by rule and
// half by logarithm, which puts the near square's end at a quarter of the reach: 40 m of a 160 m
// reach, a texel of 3 cm on Ultra and 24 on Low. Here the near square ends SPLIT metres ahead
// (cascadesOf), each square is the sphere round its slice of the view (so its texels are the same
// size whichever way the lens turns), set on a whole texel of the light's own frame (so an edge
// stands still as the lens moves), and its box reaches CASCADE.back metres toward the sun past the
// sphere, for whatever stands outside the view and casts into it.
//
// The direction is three's: from the light's position toward the origin.
//
//   createShadowSun({ size }) → SunLight (black), its shadow a FlightSunShadow
//   FlightSunShadow: { reach (m: where the far square ends; ./sunShadowRules.js's reachOf),
//     penumbra, squares() → the last frame's cascades (cascadesOf's) }

import * as THREE from 'three';
import { SunLight } from 'three/examples/jsm/lights/SunLight.js';
import { SunLightShadow } from 'three/examples/jsm/lights/SunLightShadow.js';
import { CASCADE, PENUMBRA, cascadesOf } from './sunShadowRules';
import { snapOrthoBounds } from '../../../astra/post/csmSnap';

const orient = new THREE.Matrix4();
const toSun = new THREE.Vector3();
const up = new THREE.Vector3();
const ZERO = new THREE.Vector3();
const eye = new THREE.Vector3();
const ahead = new THREE.Vector3();
const centre = new THREE.Vector3();
const right = new THREE.Vector3(), over = new THREE.Vector3(), back = new THREE.Vector3();

export class FlightSunShadow extends SunLightShadow {
  constructor() {
    super();
    this.reach = CASCADE.far;
    this.penumbra = PENUMBRA;
    this._squares = [];
  }

  squares() {
    return this._squares;
  }

  updateMatrices(light, view) {
    if (!view?.isPerspectiveCamera) return super.updateMatrices(light, view);
    const size = this.mapSize.x;
    const squares = cascadesOf({ size, lens: { near: view.near, fov: view.fov, aspect: view.aspect }, reach: Math.min(this.reach, view.far), penumbra: this.penumbra });
    this._squares = squares;
    const inset = squares[0].inset;
    const tilePixels = size * (1 - 2 * inset);
    for (let i = 0; i < squares.length; i++) this._viewports[i].set(i + inset, inset, 1 - 2 * inset, 1 - 2 * inset);
    // the light's own frame: +z toward the sun (three's lookAt puts z from the target to the eye)
    toSun.setFromMatrixPosition(light.matrixWorld).normalize();
    up.set(0, 1, 0);
    if (Math.abs(up.dot(toSun)) > 0.99) up.set(0, 0, 1);
    orient.lookAt(toSun, ZERO, up);
    right.setFromMatrixColumn(orient, 0);
    over.setFromMatrixColumn(orient, 1);
    back.setFromMatrixColumn(orient, 2);
    eye.setFromMatrixPosition(view.matrixWorld);
    view.getWorldDirection(ahead);
    // (one depth for both squares, the far one's: so one bias is the same distance in each)
    const depth = CASCADE.back + 2 * squares.at(-1).radius + 2 * this.camera.near;
    for (let i = 0; i < squares.length; i++) {
      const sq = squares[i];
      this._cascadeData[i].set(i === 0 ? -1e10 : sq.begin, sq.end, sq.fadeStart, 0);
      centre.copy(eye).addScaledVector(ahead, sq.centre);
      const z = centre.dot(back) + sq.radius + CASCADE.back + this.camera.near;
      const cam = this._cameras[i];
      cam.position.copy(right).multiplyScalar(centre.dot(right)).addScaledVector(over, centre.dot(over)).addScaledVector(back, z);
      cam.quaternion.setFromRotationMatrix(orient);
      cam.updateMatrixWorld();
      // Snap to the drawn texels inside the filter border so the shadow edge holds still.
      const snapped = snapOrthoBounds({
        left: -sq.radius, right: sq.radius, top: sq.radius, bottom: -sq.radius,
        position: cam.position, lightMatrixWorldInverse: cam.matrixWorldInverse, mapSize: tilePixels,
      });
      cam.left = snapped.left;
      cam.right = snapped.right;
      cam.top = snapped.top;
      cam.bottom = snapped.bottom;
      cam.near = this.camera.near;
      cam.far = depth;
      cam.coordinateSystem = this.camera.coordinateSystem;
      cam._reversedDepth = this.camera.reversedDepth;
      cam.updateProjectionMatrix();
      this._updateMatrix(cam, this._matrices[i], this._frustums[i], this._viewports[i]);
    }
  }
}

export function createShadowSun({ size = 2048 } = {}) {
  const sun = new SunLight(0x000000, 0);
  sun.name = 'flight-shadow-sun';
  sun.shadow.dispose();
  sun.shadow = new FlightSunShadow();
  sun.shadow.mapSize.set(size, size);
  sun.castShadow = true;
  return sun;
}
