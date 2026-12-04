// The flight's scene, apart from the ground: a sky dome in the planet's
// colours, a sun and the sky's light, the ship, and the chase camera behind
// it. The ship is a code-built wedge until the module hands it the one the
// visitor flies round the map (`wear`: the universe's, through its face),
// which then flies, lands and parks in the wedge's place. Everything is drawn relative to the floating
// origin (rt.origin): the module hands `place` the ship in world metres and
// the origin's `at`, so nothing the renderer sees is ever far from 0. On
// foot, `look` hands it the walker's view instead (./walker.js's, already
// less the origin): `place` still puts the ship, its sun and what goes on
// round it where they are, and the camera where the walker's view is, with
// the universe's lens on foot (FOOT_FOV), its near plane well inside the
// 0.35 m the walker's camera may stand over the ground; `look(null)` gives the
// chase back. `seat(true)` flies it from the cockpit instead (V,
// lib/viewMode): the camera under the canopy, looking down the nose and
// banking as the ship does, the ship itself not drawn; the chase is worked
// out all the while, so `seat(false)` eases back to it where it would be.
//
//   createFlightScene({ spec, palette }) → { scene, camera, sun, hemi, ship
//     (the Object3D), sky (the dome), place(ship, at, dt), look(view | null),
//     seat(on), wear(model, { scale, rest, chase }) → { fit(), off() }, resize(w, h),
//     dispose() }
//   wear: `model` (nose down −z, about its middle) drawn `scale` times its size in
//     the wedge's place, its lowest point `rest` m under the ship's own (where the
//     ground is once it's parked), the chase camera `chase` times as far behind it (a
//     ship smaller than the wedge fills the picture as the wedge did); fit() again when
//     its shape changes, off() the wedge and its chase back

import * as THREE from 'three';
import { forwardOf } from './flightRules';
import { createLandmarks } from './landmarkScene';
import { withLife } from './lifeScene';
import { withOccurrences } from './occurrenceScene';
import { skyOf } from './weather';
import { FOOT_FOV } from '../../universe/shared/foot';
import { easeView, hidden, mixPose } from '../../../lib/viewMode';

const SKY_R = 40000; // m: inside the camera's far plane, round the camera
const FOV = 62; // the chase's lens
// m: the lens's near plane, chasing and on foot. The walker's camera is held only 0.35 m over
// the ground (walker.js's GROUND_CLEAR), so on foot the near plane is well inside that, its
// corners too, or the ground in front of the lens is cut away (the galaxy's walk draws from 0.12)
const NEAR = { chase: 1, foot: 0.1 };
// (hand: the pilot's eyes, in the ship's own metres: under the canopy, its nose down −z)
const SEAT = [0, 0.8, -0.9];
const CHASE = { back: 26, up: 7 }; // m: the chase camera behind the ship and over it
export const FOG = { near: 1500, far: 21000 }; // m: the far ground melts into the sky before the last leaves end

// the sky: the horizon colour below, a gradient to the zenith above
const SKY_VERT = /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`;
const SKY_FRAG = /* glsl */ `
      uniform vec3 uLow;
      uniform vec3 uHigh;
      varying vec3 vDir;
      void main() {
        float t = smoothstep(-0.02, 0.45, vDir.y);
        gl_FragColor = vec4(mix(uLow, uHigh, t), 1.0);
        #include <colorspace_fragment>
      }`;
// what a generated planet's look adds (./weather.js's skyOf), spliced in only
// when it has one, so the fifty's dome is the string it always was
const LOOK_PARS = /* glsl */ `
      #ifdef SKY_CLOUDS
      uniform float uTime;
      uniform float uCover;
      uniform float uDrift;
      uniform vec3 uCloud;
      float skyHash(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float skyNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(skyHash(i), skyHash(i + vec2(1.0, 0.0)), u.x), mix(skyHash(i + vec2(0.0, 1.0)), skyHash(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      #endif
      #ifdef SKY_RINGS
      uniform vec3 uRingN;
      uniform vec3 uRing;
      #endif
      #ifdef SKY_MOONS
      uniform vec4 uMoons[3];
      uniform vec3 uMoonColours[3];
      uniform int uMoonCount;
      #endif
      #ifdef SKY_SUNS
      uniform vec4 uSuns[3];
      uniform vec3 uSunColours[3];
      uniform int uSunCount;
      #endif`;
const LOOK_MAIN = /* glsl */ `vec3 dir = normalize(vDir);
        vec3 c = mix(uLow, uHigh, t);
        #ifdef SKY_RINGS
        // the rings round the planet's equator, 1.5 to 2.3 of its radii out: where the view
        // meets their plane (uRingN, the planet's axis here; up is 1 radius from its middle),
        // an arc across the sky toward the equator, wide overhead and thin at the horizon
        float dn = dot(dir, uRingN);
        if (dn < -0.001) {
          float rho = length(vec3(0.0, 1.0, 0.0) - dir * (uRingN.y / dn));
          float band = smoothstep(1.45, 1.55, rho) * (1.0 - smoothstep(2.2, 2.3, rho));
          band *= (1.0 - 0.8 * (1.0 - smoothstep(0.02, 0.04, abs(rho - 1.95)))) * (0.72 + 0.28 * sin(rho * 37.0));
          c = mix(c, uRing, band * 0.6 * smoothstep(0.0, 0.1, dir.y));
        }
        #endif
        #ifdef SKY_MOONS
        for (int i = 0; i < 3; i++) {
          if (i >= uMoonCount) break;
          float d = acos(clamp(dot(dir, uMoons[i].xyz), -1.0, 1.0)) / uMoons[i].w;
          c = mix(c, uMoonColours[i] * (0.7 + 0.3 * sqrt(max(0.0, 1.0 - d * d))), 1.0 - smoothstep(0.92, 1.0, d));
        }
        #endif
        #ifdef SKY_SUNS
        // the world's own suns (Tatooine's two): a disc each, white-hot in the
        // middle, and a glow round it that fades into the sky
        for (int i = 0; i < 3; i++) {
          if (i >= uSunCount) break;
          float d = acos(clamp(dot(dir, uSuns[i].xyz), -1.0, 1.0)) / uSuns[i].w;
          c += uSunColours[i] * (smoothstep(1.05, 0.9, d) * 1.6 + exp(-d * 0.55) * 0.22) * smoothstep(-0.05, 0.02, dir.y);
        }
        #endif
        #ifdef SKY_CLOUDS
        // a deck of cloud overhead: four octaves of value noise where the view meets it, drifting
        vec2 q = dir.xz / (dir.y + 0.12) * 1.4 + uTime * uDrift * vec2(1.0, 0.35);
        float n = 0.0;
        float a = 0.5;
        for (int k = 0; k < 4; k++) {
          n += a * skyNoise(q);
          q = q * 2.03 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        n /= 0.9375;
        float edge = 0.75 - 0.5 * uCover;
        float cloud = smoothstep(edge - 0.08, edge + 0.1, n) * smoothstep(0.0, 0.12, dir.y);
        c = mix(c, uCloud * (0.82 + 0.18 * n), cloud * 0.9);
        #endif
        gl_FragColor = vec4(c, 1.0);`;

// with a `look`, its clouds (SKY_CLOUDS), rings (SKY_RINGS), moons
// (SKY_MOONS) and suns (SKY_SUNS) over the gradient; with none, the dome as it always was
// (a sun's { az, el } in radians, its ground's: skyDome.js's dirOf, x east of north by az, y up)
const sunDirOf = ({ az, el }) => new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
function skyDome(low, high, look = null) {
  const uniforms = { uLow: { value: new THREE.Color(low) }, uHigh: { value: new THREE.Color(high) } };
  const defines = {};
  if (look?.clouds) {
    defines.SKY_CLOUDS = '';
    Object.assign(uniforms, { uTime: { value: 0 }, uCover: { value: look.clouds.cover }, uDrift: { value: look.clouds.drift }, uCloud: { value: new THREE.Color(look.clouds.colour) } });
  }
  if (look?.rings) {
    defines.SKY_RINGS = '';
    // (the planet's axis as it leans here: `tilt` the latitude, `yaw` the way north)
    const { tilt, yaw } = look.rings;
    uniforms.uRingN = { value: new THREE.Vector3(Math.cos(yaw) * Math.cos(tilt), Math.sin(tilt), Math.sin(yaw) * Math.cos(tilt)) };
    uniforms.uRing = { value: new THREE.Color(look.rings.colour) };
  }
  if (look?.moons?.length) {
    defines.SKY_MOONS = '';
    const moons = [0, 1, 2].map((i) => look.moons[i]);
    uniforms.uMoons = { value: moons.map((m) => (m ? new THREE.Vector4(...m.dir, m.size) : new THREE.Vector4(0, 1, 0, 1))) };
    uniforms.uMoonColours = { value: moons.map((m) => new THREE.Color(m?.colour ?? '#000000')) };
    uniforms.uMoonCount = { value: Math.min(3, look.moons.length) };
  }
  if (look?.suns?.length) {
    defines.SKY_SUNS = '';
    const suns = [0, 1, 2].map((i) => look.suns[i]);
    uniforms.uSuns = { value: suns.map((u) => (u ? new THREE.Vector4(...sunDirOf(u).toArray(), Math.max(0.006, u.size)) : new THREE.Vector4(0, 1, 0, 1))) };
    uniforms.uSunColours = { value: suns.map((u) => new THREE.Color(u?.color ?? '#000000')) };
    uniforms.uSunCount = { value: Math.min(3, look.suns.length) };
  }
  const fragmentShader = look ? SKY_FRAG.replace('varying vec3 vDir;', `varying vec3 vDir;${LOOK_PARS}`).replace('gl_FragColor = vec4(mix(uLow, uHigh, t), 1.0);', LOOK_MAIN) : SKY_FRAG;
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms,
    ...(look ? { defines } : {}),
    vertexShader: SKY_VERT,
    fragmentShader,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(SKY_R, 32, 16), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}

// the ship: a wedge of a hull, swept wings, a canopy and two engines, about
// 12 m nose to tail, its nose down −z (forwardOf's yaw 0)
function shipModel(c) {
  const g = new THREE.Group();
  const mat = (hex, extra = {}) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.7, metalness: 0.1, flatShading: true, ...extra });
  const hull = new THREE.Mesh(new THREE.ConeGeometry(1.4, 12, 4), mat(c.hull));
  hull.rotation.x = -Math.PI / 2;
  hull.rotation.y = Math.PI / 4;
  hull.scale.set(1, 1, 0.55);
  g.add(hull);
  const wing = new THREE.BufferGeometry();
  // a swept triangle, flat, from the hull's middle back
  wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -1.5, 7, 0, 4.5, 0, 0, 5, 0, 0, -1.5, 0, 0, 5, -7, 0, 4.5], 3));
  wing.computeVertexNormals();
  const wings = new THREE.Mesh(wing, mat(c.wing, { side: THREE.DoubleSide }));
  wings.position.y = -0.2;
  g.add(wings);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 6), mat(c.canopy, { roughness: 0.2 }));
  canopy.scale.set(0.9, 0.6, 1.8);
  canopy.position.set(0, 0.6, -0.5);
  g.add(canopy);
  for (const x of [-1.3, 1.3]) {
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 2.4, 8), mat(c.wing));
    engine.rotation.x = Math.PI / 2;
    engine.position.set(x, 0, 4.6);
    g.add(engine);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.4, 12), new THREE.MeshBasicMaterial({ color: c.glow }));
    glow.position.set(x, 0, 5.81);
    g.add(glow);
  }
  return g;
}

export function createFlightScene({ spec, palette }) {
  const p = spec.palette;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, NEAR.chase, SKY_R * 1.2);
  // (a generated planet's clouds, rings and moons too: ./weather.js)
  // (a galaxy world's own suns, as its ground has them: drawn in the sky, and lighting it)
  const suns = spec.suns?.length ? spec.suns : null;
  const weather = skyOf(spec);
  const sky = skyDome(p.skyLow ?? p.low, p.skyHigh ?? palette[3], suns ? { ...(weather ?? {}), suns } : weather);
  scene.add(sky);
  // (a planet may have its own haze: Coruscant's dusk closes in sooner)
  scene.fog = new THREE.Fog(new THREE.Color(p.skyLow ?? p.low), spec.fog?.near ?? FOG.near, spec.fog?.far ?? FOG.far);
  const hemi = new THREE.HemisphereLight(new THREE.Color(p.skyHigh ?? palette[3]).lerp(new THREE.Color('#ffffff'), 0.4), new THREE.Color(p.rock), 1.7);
  // (the sky's light strong enough that a mountain's face turned from the sun
  // still shows its rock: at 1.1 the Misty Mountains' shade was near black)
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(new THREE.Color(suns ? suns[0].color : palette[5]).lerp(new THREE.Color('#ffffff'), suns ? 0.3 : 0.6), 2.2);
  // low and to one side: long light across the ridges (or where the world's own sun is)
  const sunDir = suns ? sunDirOf(suns[0]) : new THREE.Vector3(0.55, 0.45, -0.7).normalize();
  sun.position.copy(sunDir).multiplyScalar(1000);
  scene.add(sun, sun.target);
  // (a second sun, Tatooine's: its own, weaker light from where it is)
  const second = suns?.[1] ? new THREE.DirectionalLight(new THREE.Color(suns[1].color), 0.8) : null;
  const secondDir = second ? sunDirOf(suns[1]) : null;
  if (second) scene.add(second, second.target);
  // (the ship's place, which `place` moves: the wedge in it, or the ship it wears)
  const ship = new THREE.Group();
  ship.name = 'flight-ship';
  const wedge = shipModel({ hull: palette[1], wing: palette[2], canopy: palette[4], glow: palette[6] });
  ship.add(wedge);
  scene.add(ship);
  const box = new THREE.Box3();
  const part = new THREE.Box3();
  let chaseBy = 1; // (how far behind the chase sits, of CHASE: a worn ship's own)
  // (the POIs' buildings, streamed in round the ship: ./landmarkScene.js)
  const landmarks = createLandmarks(scene, { spec });

  const eye = new THREE.Vector3();
  const look = new THREE.Vector3();
  let primed = false;
  let clock = 0; // s, the clouds' drift
  let foot = null; // the walker's view, while on foot
  let seated = false; // from the cockpit (V)
  let seatK = 0; // the blend: 0 the chase, 1 the seat
  const seatAt = new THREE.Vector3();
  const seatUp = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const lens = (fov, near) => {
    if (camera.fov === fov && camera.near === near) return;
    camera.fov = fov;
    camera.near = near;
    camera.updateProjectionMatrix();
  };

  // (the planet's life rides on the view: lifeScene.js; what happens round it: occurrenceScene.js)
  return withOccurrences(spec, withLife(spec, {
    scene,
    camera,
    sun,
    hemi,
    ship,
    sky,
    sunDir,
    // the ship at (world − at), the camera chasing it, the sky and the sun
    // round the camera
    place(s, at, dt = 0) {
      const x = s.x - at[0], y = s.y - at[1], z = s.z - at[2];
      ship.position.set(x, y, z);
      euler.set(s.pitch, s.yaw, -s.roll);
      ship.quaternion.setFromEuler(euler);
      // (the seat's blend runs on foot too: back in the ship, the view is the one it was left in;
      // out of it, the parked ship is a thing to walk round, and drawn)
      seatK = easeView(seatK, seated, dt);
      ship.visible = Boolean(foot) || !hidden(seatK);
      if (foot) {
        camera.position.fromArray(foot.pos);
        camera.up.fromArray(foot.up);
        camera.lookAt(look.fromArray(foot.look));
        lens(FOOT_FOV, NEAR.foot);
      } else {
        const [fx, fy, fz] = forwardOf(s);
        const want = new THREE.Vector3(x - fx * CHASE.back * chaseBy, y - fy * CHASE.back * chaseBy + CHASE.up * chaseBy, z - fz * CHASE.back * chaseBy);
        // (the camera lags a little, so a turn is felt; snapped on the first frame and after a jump)
        const k = primed && dt > 0 ? 1 - Math.exp(-dt * 6) : 1;
        if (!primed || eye.distanceTo(want) > 400) eye.copy(want);
        else eye.lerp(want, k);
        primed = true;
        camera.position.copy(eye);
        camera.up.set(0, 1, 0);
        look.set(x + fx * 40, y + fy * 40 + 2, z + fz * 40);
        // from the seat: the chase above blended to the pilot's eyes, the
        // lens banking with the ship
        if (seatK > 0) {
          seatAt.fromArray(SEAT).applyQuaternion(ship.quaternion).add(ship.position);
          const to = mixPose({ pos: eye.toArray(), look: look.toArray() }, { pos: seatAt.toArray(), look: [seatAt.x + fx * 40, seatAt.y + fy * 40, seatAt.z + fz * 40] }, seatK);
          camera.position.fromArray(to.pos);
          camera.up.lerp(seatUp.set(0, 1, 0).applyQuaternion(ship.quaternion), seatK * seatK * (3 - 2 * seatK)).normalize();
          look.fromArray(to.look);
        }
        camera.lookAt(look);
        lens(FOV, NEAR.chase);
      }
      sky.position.copy(camera.position);
      clock += dt;
      if (sky.material.uniforms.uTime) sky.material.uniforms.uTime.value = clock;
      sun.target.position.copy(ship.position);
      sun.position.copy(ship.position).addScaledVector(sunDir, 1000);
      if (second) {
        second.target.position.copy(ship.position);
        second.position.copy(ship.position).addScaledVector(secondDir, 1000);
      }
      landmarks.update(s, at, dt);
    },
    wear(model, { scale = 1, rest = 0, chase = 1 } = {}) {
      const worn = new THREE.Group();
      worn.name = 'flight-ship-worn';
      worn.scale.setScalar(scale);
      worn.add(model);
      // (measured where it stands alone, level: the ship may be banked as it comes; by what
      // shows of it, a stand-in put away left out, and not by a figure aboard, whose skin's
      // own bounds are no guide)
      const fit = () => {
        worn.removeFromParent();
        worn.position.set(0, 0, 0);
        worn.updateMatrixWorld(true);
        box.makeEmpty();
        worn.traverseVisible((o) => {
          if (!o.isMesh || o.isSkinnedMesh || !o.geometry) return;
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          box.union(part.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
        });
        if (Number.isFinite(box.min.y)) worn.position.y = -rest - box.min.y;
        ship.add(worn);
      };
      fit();
      wedge.visible = false;
      chaseBy = chase;
      return {
        fit,
        off() {
          worn.removeFromParent();
          worn.remove(model);
          wedge.visible = true;
          chaseBy = 1;
        },
      };
    },
    // on foot: the camera at the walker's view (less the origin) from the next place; null, the chase again
    look(view) {
      foot = view;
    },
    // from the cockpit, or the chase again
    seat(on) {
      seated = Boolean(on);
    },
    // the origin moved: what's kept between frames moves with it
    shift([dx, , dz]) {
      eye.x -= dx;
      eye.z -= dz;
    },
    resize(w, h) {
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    },
    dispose() {
      landmarks.dispose();
      scene.traverse((o) => {
        o.geometry?.dispose();
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) m?.dispose();
      });
    },
  }));
}
