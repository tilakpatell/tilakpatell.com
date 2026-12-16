// A city's air traffic: lanes of lights streaming between the towers, as far as the eye goes. Each lane runs
// along a street of the city's lot grid at its own height, one way; a vehicle is a point of light, warm white
// coming and red going, spaced unevenly and moving at the lane's speed. Nothing is simulated: a vehicle's place
// is its phase along the lane and the clock, worked out in the vertex shader and wrapped round the ship, so the
// lanes never end and cost one draw. The lights are true HDR (the film chain's bloom takes them) and fade into
// the city's haze with distance.
//
//   LANE → the numbers (the reach each way, the spacing, speeds)
//   lanesOf({ grid, heights, seed }) → [{ axis (0 along x, 1 along z), sign, k (streets from the ship's), y, speed }]
//   createCityTraffic(root, { grid, heights, seed, tier }) → { mesh, update(ship, t), dispose() }

import * as THREE from 'three';

export const LANE = Object.freeze({ reach: 4200, gap: 46, each: { low: 5, mid: 8, high: 12, ultra: 16 }, speed: [70, 150] });

const rnd = (seed) => {
  let s = seed >>> 0 || 1;
  return () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9), ((s ^ (s >>> 13)) >>> 0) / 4294967296);
};

// the lanes: for each height a few streets each way, alternating direction, none twice on one street and height
export function lanesOf({ heights, seed = 1, each = 8 }) {
  const r = rnd(seed);
  const out = [];
  for (const y of heights)
    for (let i = 0; i < each; i++) {
      const axis = i % 2;
      const k = Math.floor(i / 2) - Math.floor(each / 4);
      out.push({ axis, sign: (i + Math.round(y)) % 4 < 2 ? 1 : -1, k: k * 2 + (axis ? 1 : 0), y: y + (r() - 0.5) * 24, speed: LANE.speed[0] + r() * (LANE.speed[1] - LANE.speed[0]) });
    }
  return out;
}

const VERT = /* glsl */ `
  attribute vec4 aLane;   // axis, sign, streets from the ship's, height
  attribute vec3 aRide;   // phase along the lane 0…1, speed (m/s), the light's own size
  uniform float uTime;
  uniform vec3 uShip;     // the ship, in the ground's own metres
  uniform float uGrid;
  uniform float uReach;
  uniform float uPixels;
  varying vec3 vTone;
  varying float vFade;
  void main() {
    float along0 = aLane.x < 0.5 ? uShip.x : uShip.z;
    float across0 = aLane.x < 0.5 ? uShip.z : uShip.x;
    // (the street this lane keeps to: the ship's own, snapped to the grid, and so many over)
    float across = (floor(across0 / uGrid + 0.5) + aLane.z) * uGrid;
    float span = uReach * 2.0;
    float s = mod(aRide.x * span + aLane.y * aRide.y * uTime - along0 + uReach, span) - uReach;
    vec3 at = aLane.x < 0.5 ? vec3(along0 + s, aLane.w, across) : vec3(across, aLane.w, along0 + s);
    vec4 mv = modelViewMatrix * vec4(at, 1.0);
    gl_Position = projectionMatrix * mv;
    float d = max(1.0, -mv.z);
    gl_PointSize = clamp(aRide.z * uPixels / d, 1.0, 7.0);
    // (coming, its lamps; going, its tail: by which way it runs against the eye's own way along the lane)
    vec3 run = aLane.x < 0.5 ? vec3(aLane.y, 0.0, 0.0) : vec3(0.0, 0.0, aLane.y);
    float toward = step(0.0, -dot(normalize((modelViewMatrix * vec4(run, 0.0)).xyz), normalize(mv.xyz)));
    vTone = mix(vec3(1.0, 0.16, 0.07), vec3(1.0, 0.9, 0.72), toward);
    vFade = exp(-d / 3600.0) * smoothstep(uReach, uReach * 0.82, abs(s));
  }`;
const FRAG = /* glsl */ `
  uniform float uGain;
  varying vec3 vTone;
  varying float vFade;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float core = smoothstep(0.5, 0.08, length(p));
    gl_FragColor = vec4(vTone * uGain * core * vFade, 1.0);
  }`;

export function createCityTraffic(root, { grid, heights, seed = 1, tier = 'mid', gain = 9 }) {
  const lanes = lanesOf({ heights, seed, each: LANE.each[tier] ?? LANE.each.mid });
  const per = Math.floor((LANE.reach * 2) / LANE.gap);
  const n = lanes.length * per;
  const lane = new Float32Array(n * 4);
  const ride = new Float32Array(n * 3);
  const r = rnd(seed ^ 0x51ed270b);
  let i = 0;
  for (const l of lanes)
    for (let k = 0; k < per; k++, i++) {
      lane.set([l.axis, l.sign, l.k, l.y + (r() - 0.5) * 6], i * 4);
      // (uneven: a gap here, a knot there, never a ruled line of dots)
      ride.set([(k + r() * 0.9) / per, l.speed * (0.92 + r() * 0.16), 70 + r() * 80], i * 3);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geometry.setAttribute('aLane', new THREE.BufferAttribute(lane, 4));
  geometry.setAttribute('aRide', new THREE.BufferAttribute(ride, 3));
  const uniforms = { uTime: { value: 0 }, uShip: { value: new THREE.Vector3() }, uGrid: { value: grid }, uReach: { value: LANE.reach }, uPixels: { value: 1 }, uGain: { value: gain } };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: true });
  const mesh = new THREE.Points(geometry, material);
  mesh.name = 'flight-city-traffic';
  mesh.frustumCulled = false;
  mesh.onBeforeRender = (renderer) => {
    uniforms.uPixels.value = renderer.getDrawingBufferSize(new THREE.Vector2()).y / 540;
  };
  root.add(mesh);
  return {
    mesh,
    lanes,
    update(ship, t) {
      uniforms.uShip.value.set(ship.x, ship.y ?? 0, ship.z);
      uniforms.uTime.value = t;
    },
    dispose() {
      root.remove(mesh);
      geometry.dispose();
      material.dispose();
    },
  };
}
