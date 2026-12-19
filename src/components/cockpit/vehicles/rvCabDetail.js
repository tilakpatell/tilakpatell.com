// The RV cab’s finer parts, shared by ./rv.js and its node twin
// (./rvNodesCoach.js): the captain’s chairs, the driver’s door card (its
// pleats, the speaker, the map pocket and the lock’s knob) and the corner
// pillars’ trim, with the grab handle on yours. Everything goes into the
// cab’s merged parts (`bin`) in the cab’s own materials (`M`), so none of it
// is a draw of its own; the helpers come from the caller’s kit (`roundedBox`,
// `rod`, `beam`, and the windscreen’s measures, `WS`), as each renderer has
// its own.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { grain } from '../../../lib/three/grain';

const V3 = THREE.Vector3;

export const DESERT_SUN = 0xffb85c;
export const GAUGE_AMBER = 0xffb16a;

// The cab's code-built finishes, where the finished cab (./rvCabHero.js)
// does not stand in for them (the door card, the coach) or before it comes:
// the moulded colour keeps its own grain (its bump map), and with the
// 1,024-pixel sets the cab was painted with (`vinyl`, `burl`: { color, normal, arm },
// each map or null) the vinyl takes their grain's relief, roughness and
// crevice occlusion, and the woodgrain the burr walnut's. (An ARM map's
// green is the roughness, its red the occlusion: each material's roughness
// is set so that over the map's mean it comes out where it was.)
const VINYL_ROUGH = 0.6;
export function finishCab(M, { vinyl = null, burl = null } = {}) {
  M.brown.color.setHex(0x493127);
  M.brown.roughness = 0.63;
  M.beige.roughness = 0.44;
  for (const [material, strength] of [[M.tan, 0.55], [M.tanDeep, 0.6], [M.brown, 0.45], [M.pad, 0.8], [M.beige, 0.3]]) {
    if (!vinyl?.normal) continue;
    material.normalMap = vinyl.normal;
    material.normalScale.setScalar(strength);
    if (vinyl.arm) {
      material.roughnessMap = vinyl.arm;
      material.roughness = Math.min(1, material.roughness / VINYL_ROUGH);
      material.aoMap = vinyl.arm;
      material.aoMapIntensity = 0.6;
    }
  }
  if (burl?.color) {
    M.wood.map = burl.color;
    M.wood.color.setHex(0xf2e6da);
    M.wood.normalMap = burl.normal;
    M.wood.roughnessMap = burl.arm;
    M.wood.roughness = burl.arm ? 0.8 : 0.32;
  } else grain(M.wood, 'bark', { repeat: [2, 1], strength: 0.12 });
  grain(M.satin, 'metal', { repeat: 3, strength: 0.16 });
  for (const m of Object.values(M)) m.needsUpdate = true;
}

// The two front panes' dust and sheen, one additive pass over them (the
// glass's own pass draws the tint, the smudges and the Fresnel for every
// window, the roadside clear through it). With the windscreen's dust map
// (`grime`, laid across both panes: G where the dust lies, the wipers' two
// arcs clean and the corners and the foot dusty), the dust takes the low
// sun warm and gives a blurred sheen, and the wiped glass stays clear; and
// with `basic` (the renderer's unlit material) a second pass darkens the
// band along the top of the glass blue-green, as the glass of the time was.
// Without the map (a test, a failed load), an even grain as before.
export function windscreenReflection(inside, std, panes, { grime = null, basic = null } = {}) {
  const material = grain(std({
    color: grime ? 0x6b5640 : 0x000000, roughness: grime ? 1 : 0.2, transparent: true, opacity: 0.24,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false,
    ...(grime ? { alphaMap: grime, roughnessMap: grime } : {}),
  }), 'plaster', { repeat: 4, strength: grime ? 0.06 : 0.12 });
  material.forceSinglePass = true;
  const geometry = mergeGeometries(panes.slice(0, 2));
  // (each pane its half of the map: the left pane the left half)
  if (grime) {
    const uv = geometry.attributes.uv;
    const half = uv.count / 2;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5 + (i < half ? 0 : 0.5));
  }
  const reflection = new THREE.Mesh(geometry, material);
  reflection.renderOrder = 11;
  inside.add(reflection);
  if (grime && basic) {
    const band = new THREE.Mesh(geometry, basic({
      map: bandTexture(), transparent: true, premultipliedAlpha: true, blending: THREE.MultiplyBlending,
      side: THREE.DoubleSide, depthWrite: false, toneMapped: false, forceSinglePass: true,
    }));
    band.renderOrder = 12;
    inside.add(band);
  }
  return material;
}

// the shade band: blue-green, strongest at the top of the glass and gone
// a sixth of the way down (the colour a pass multiplies the view behind by,
// by its alpha)
function bandTexture() {
  const height = 64;
  const data = new Uint8Array(height * 4);
  for (let y = 0; y < height; y++) {
    const a = smoothstep(y / (height - 1), 0.8, 0.94) * 0.42;
    data.set([0.62 * 255, 0.84 * 255, 0.8 * 255, a * 255], y * 4);
  }
  const map = new THREE.DataTexture(data, 1, height);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.colorSpace = THREE.LinearSRGBColorSpace;
  map.needsUpdate = true;
  return map;
}

// Reuse the original road light as the left lamp, keeping both targets in
// the tilting road scene as the nose rises during take-off.
export function headlamps(left) {
  const right = left.clone();
  left.parent.add(right, right.target);
  const lamps = [left, right];
  lamps.forEach((lamp, i) => {
    const side = i ? 1 : -1;
    lamp.color.setHex(i ? 0xffe4be : 0xffedcf);
    lamp.angle = 0.23;
    lamp.penumbra = 0.66;
    lamp.position.x = side * 0.8;
    lamp.target.position.x = side * 1.45;
  });
  return lamps;
}

export function labLight(inside) {
  const lamp = new THREE.PointLight(0x31b4ff, 0, 3.3, 2);
  lamp.position.set(0.65, 0.98, 1.96);
  inside.add(lamp);
  return lamp;
}

const SHOCKS = [0.17, 0.35, 0.53, 0.71];
const { lerp, smoothstep } = THREE.MathUtils;

function shockAt(t) {
  return Math.max(...SHOCKS.map((centre) => 1 - smoothstep(Math.abs(t - centre), 0.008, 0.069)));
}

function plumeTexture(core) {
  const width = 32;
  const height = 64;
  const data = new Uint8Array(width * height * 4);
  const white = new THREE.Color(0xecfcff);
  const cyan = new THREE.Color(0x53ccff);
  const amber = new THREE.Color(0xffad52);
  const orange = new THREE.Color(0xc24814);
  const colour = new THREE.Color();
  for (let y = 0; y < height; y++) {
    const t = y / (height - 1);
    const shock = shockAt(t);
    const fade = smoothstep(t, 0, 0.08) * (1 - smoothstep(t, core ? 0.68 : 0.35, 1));
    if (core) {
      colour.copy(cyan).lerp(amber, smoothstep(t, 0.32, 0.9));
      colour.lerp(white, Math.max(shock * (1 - 0.58 * t), 1 - smoothstep(t, 0.03, 0.18)));
    } else {
      colour.copy(amber).lerp(orange, smoothstep(t, 0.12, 0.93));
    }
    const intensity = core ? 0.20 + 0.70 * shock + 0.34 * (1 - smoothstep(t, 0.08, 0.19)) : 0.52 + 0.11 * shock;
    for (let x = 0; x < width; x++) {
      const u = x / (width - 1) * Math.PI * 2;
      const streak = 0.84 + 0.10 * Math.cos(5 * u + 11 * t) + 0.06 * Math.cos(9 * u - 7 * t);
      const alpha = Math.min(1, fade * streak * intensity);
      data.set([255 * colour.r, 255 * colour.g, 255 * colour.b, 255 * alpha], (y * width + x) * 4);
    }
  }
  const map = new THREE.DataTexture(data, width, height);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.colorSpace = THREE.LinearSRGBColorSpace;
  map.needsUpdate = true;
  return map;
}

function plumeCone(radius, length, core) {
  const geometry = new THREE.ConeGeometry(radius, length, 24, core ? 32 : 1, true).rotateZ(-Math.PI / 2);
  if (core) {
    // The cone’s UVs run from the nozzle at zero to the tail at one.
    // Pinch the flow between shock peaks so it reads as diamonds in profile.
    const { position, uv } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const t = uv.getY(i);
      const spread = lerp(0.58, 1, Math.max(shockAt(t), 1 - smoothstep(t, 0, 0.11)));
      position.setXYZ(i, position.getX(i), position.getY(i) * spread, position.getZ(i) * spread);
    }
  }
  return geometry;
}

// Both wing builders attach the same pair of exhaust sprites. Keep the
// amber nozzle bloom and layer a shock diamond core inside the plasma sheath.
export function finishExhaust(group, basic, { exterior = false } = {}) {
  const cores = [];
  group.traverse((o) => {
    if (!o.isSprite) return;
    const colour = o.material.color.getHex();
    if (colour === 0xff8a3a) {
      o.material.color.setHex(0xffa25c).multiplyScalar(0.52);
      o.scale.x *= 0.83;
      o.scale.y *= 0.42;
    }
    if (colour === 0xfff0d8) cores.push(o);
  });
  if (!cores.length) return () => {};

  const length = exterior ? 3.7 : 2.1;
  const radius = exterior ? 0.22 : 0.14;
  const layers = [
    { core: true, radius: 0.62, length: 0.85, strength: 0.88 },
    { core: false, radius: 1.15, length: 1.08, strength: 0.46 },
  ].map((layer) => {
    const span = layer.length * length;
    const material = basic({
      map: plumeTexture(layer.core), opacity: 0, transparent: true, depthWrite: false,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
      forceSinglePass: true,
    });
    return { material, geometry: plumeCone(layer.radius * radius, span, layer.core), span, strength: layer.strength };
  });
  const worldScale = new V3();
  const flames = cores.flatMap((core) => {
    core.material.color.setHex(0xf0fbff);
    core.parent.getWorldScale(worldScale);
    const scale = Math.abs(worldScale.x);
    return layers.map(({ geometry, material, span }) => {
      const flame = new THREE.Mesh(geometry, material);
      flame.position.copy(core.position).x += span / (2 * scale);
      flame.scale.setScalar(1 / scale);
      core.parent.add(flame);
      return flame;
    });
  });
  return () => {
    const pulse = cores[0].material.opacity;
    for (const layer of layers) layer.material.opacity = layer.strength * pulse;
    for (const flame of flames) flame.visible = pulse > 0;
  };
}

// a captain’s chair: pedestal, cushion, high back and fold-down armrests,
// the cushion’s front and its bolsters piped
export function captainChair(bin, M, kit, x, z, { head = true } = {}) {
  const { roundedBox, rod } = kit;
  bin.add(M.black, roundedBox(0.36, 0.24, 0.36, 0.03), [x, 0.12, z + 0.04]);
  bin.add(M.brown, roundedBox(0.58, 0.07, 0.54, 0.025), [x, 0.28, z]);
  bin.add(M.velour, roundedBox(0.54, 0.16, 0.52, 0.065), [x, 0.4, z - 0.01]);
  // the cushion’s front roll and its side bolsters
  bin.add(M.velour, rod(0.05, 0.05, 0.52, 14), [x, 0.42, z - 0.25], [0, Math.PI / 2, 0]);
  for (const s of [-1, 1]) bin.add(M.velour, roundedBox(0.08, 0.1, 0.48, 0.035), [x + s * 0.24, 0.5, z]);
  // (the piping: over the roll, and along each bolster’s top)
  bin.add(M.brown, rod(0.007, 0.007, 0.5, 8), [x, 0.462, z - 0.262], [0, Math.PI / 2, 0]);
  for (const s of [-1, 1]) bin.add(M.brown, rod(0.006, 0.006, 0.44, 8), [x + s * 0.24, 0.548, z]);
  // the back, leaning back, in its shell, and the head roll
  const lean = 0.15;
  bin.add(M.velour, roundedBox(0.52, 0.82, 0.15, 0.07), [x, 0.9, z + 0.28], [lean, 0, 0]);
  if (head) for (const s of [-1, 1]) bin.add(M.velour, roundedBox(0.08, 0.78, 0.17, 0.035), [x + s * 0.235, 0.9, z + 0.27], [lean, 0, s * 0.06]);
  bin.add(M.tanDeep, roundedBox(0.56, 0.9, 0.05, 0.02), [x, 0.92, z + 0.37], [lean, 0, 0]);
  if (head) bin.add(M.velour, roundedBox(0.4, 0.2, 0.14, 0.065), [x, 1.42, z + 0.36], [lean, 0, 0]);
  for (const s of [-1, 1]) {
    bin.add(M.brown, roundedBox(0.075, 0.075, 0.38, 0.03), [x + s * 0.33, 0.68, z - 0.02]);
    bin.add(M.black, new THREE.CylinderGeometry(0.015, 0.015, 0.03, 10), [x + s * 0.33, 0.68, z + 0.19], [0, 0, Math.PI / 2]);
  }
}

// The driver’s door card, the pillars’ trim and the grab handle: after the
// side walls (the door’s inside face is at x −1.16) and the windscreen.
export function cabDetail(bin, M, kit) {
  const { roundedBox, rod, beam, WS } = kit;
  // (the door card is the code's whatever cab is drawn; the pillars' trim
  // goes with the pillars when the finished cab stands in: ./rvCabHero.js)
  const was = bin.zone?.('keep');
  // ── the door card, under the armrest ──
  const x = -1.16;
  bin.add(M.tanDeep, roundedBox(0.014, 0.37, 0.92, 0.006), [x + 0.007, 0.39, -0.47]);
  // its pleats, run along the door over the map pocket
  for (let i = 0; i < 5; i++) bin.add(M.tan, rod(0.0075, 0.0075, 0.6, 8), [x + 0.014, 0.33 + i * 0.052, -0.34]);
  bin.add(M.brown, roundedBox(0.032, 0.085, 0.5, 0.012), [x + 0.02, 0.245, -0.38]);
  bin.add(M.brown, roundedBox(0.012, 0.012, 0.48, 0.004), [x + 0.036, 0.285, -0.38]);
  // the speaker ahead of them: a dark cone in a satin ring, its cap
  const at = [x + 0.016, 0.37, -0.79];
  bin.add(M.black, rod(0.068, 0.068, 0.008, 24), at, [0, Math.PI / 2, 0]);
  bin.add(M.satin, new THREE.TorusGeometry(0.068, 0.005, 6, 28), [at[0] + 0.003, at[1], at[2]], [0, Math.PI / 2, 0]);
  bin.add(M.satin, new THREE.SphereGeometry(0.018, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), [at[0] + 0.002, at[1], at[2]], [0, 0, -Math.PI / 2]);
  for (const k of [-1, 0, 1]) bin.add(M.brown, roundedBox(0.004, 0.006, 0.11 - Math.abs(k) * 0.03, 0.002), [at[0] + 0.006, at[1] + k * 0.032, at[2]]);
  // the lock’s knob, up out of the sill by your shoulder
  bin.add(M.satin, new THREE.CylinderGeometry(0.0055, 0.0068, 0.045, 10), [x + 0.012, 1.0, -0.12]);
  bin.add(M.satin, new THREE.SphereGeometry(0.0062, 10, 6), [x + 0.012, 1.022, -0.12]);

  // ── the corner pillars: a seam down the face toward you, the grab handle on yours ──
  bin.zone?.('cab');
  for (const sx of [-1, 1]) {
    const a = new V3(sx * 1.12, WS.y0 - 0.04, -1.2);
    const b = new V3(sx * 1.12, WS.y1 + 0.06, -1.2 + (WS.z1 - WS.z0));
    // (the pillar’s own axes, as its beam was laid: along it, across it, and through it)
    const along = new V3().subVectors(b, a).normalize();
    const side = new V3(sx * 0.6, 0, -0.8);
    const across = side.clone().addScaledVector(along, -side.dot(along)).normalize();
    const through = new V3().crossVectors(along, across);
    const face = across.clone().multiplyScalar(-0.112);
    bin.put(M.brown, beam(a.clone().add(face).addScaledVector(along, 0.08), b.clone().add(face).addScaledVector(along, -0.1), 0.006, 0.046, across));
    if (sx > 0) continue;
    // (on the face toward the door: a black bar on two posts, to pull yourself up in by)
    const p0 = a.clone().addScaledVector(along, 0.36);
    const p1 = a.clone().addScaledVector(along, 0.66);
    bin.put(M.black, beam(p0.clone().addScaledVector(through, 0.078), p1.clone().addScaledVector(through, 0.078), 0.026, 0.02, across));
    for (const p of [p0, p1]) bin.put(M.black, beam(p.clone().addScaledVector(through, 0.04), p.clone().addScaledVector(through, 0.086), 0.024, 0.026, across));
  }
  if (was) bin.zone(was);
}
