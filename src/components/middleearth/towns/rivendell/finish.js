// Rivendell's surfaces finished in TSL, on the kit's materials (./props.js):
// the house's pale stone as carved limestone (mortar joints and relief in the
// normal, a cool-and-warm patina, no flat cream), the bedroom's own stone
// with the corners and the foot and head of its walls in shade, oak with its
// grain, linen and the coverlet woven with folds, the bedroom's windows as a
// golden valley seen through the glass, the shafts of light across the room
// with dust turning in them, and the soft shadow each figure stands or lies on.
//
//   finishRivendell(mats, tex) → mats, with `roomStone`, `sunpane` and `shaft` made new
//   contactShadow(w, d, opacity) → a mesh lying flat (y up), to put under a figure

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { abs, float, min, mix, mx_noise_float, normalWorldGeometry, positionWorld, smoothstep, texture, time, uv, vec3, vec4 } from 'three/tsl';
import { applyOakGrain } from '../../nodes/fx/oakGrainNode';
import { applyStoneDetail } from '../../nodes/fx/stoneDetailNode';
import { applyWoolCloth } from '../../nodes/fx/woolClothNode';
import { keyed } from '../../../../lib/three/hookNodes';
import { INSIDE } from './layout';

// the bedroom's half-width and half-depth, and its height (./build.js)
const ROOM = { hx: 3, hz: 2.5, h: 4.4 };

// What the bedroom's stone does not get from the sun: the corners, where the
// walls meet each other, the floor and the ceiling, in the shade of the room.
function roomOcclusion() {
  const R = positionWorld.sub(vec3(INSIDE.x, INSIDE.y, INSIDE.z));
  const N = normalWorldGeometry;
  const dx = float(ROOM.hx).sub(abs(R.x));
  const dz = float(ROOM.hz).sub(abs(R.z));
  const wallW = abs(N.y).oneMinus();
  const alongX = abs(N.x).div(abs(N.x).add(abs(N.z)).add(1e-3));
  const corner = mix(min(dx, dz), mix(dx, dz, alongX), wallW);
  const cornerAO = mix(0.5, 1, smoothstep(0, 0.75, corner));
  const footAO = mix(0.55, 1, smoothstep(0, 0.9, R.y));
  const headAO = mix(0.7, 1, smoothstep(0, 0.7, float(ROOM.h).sub(R.y)));
  const wallAO = cornerAO.mul(mix(float(1), footAO.mul(headAO), wallW));
  return mix(float(0.7), float(1), wallAO);
}

// The window of the bedroom: the valley beyond it, backlit gold, with the
// leafy shapes of the trees across its lower half and a soft sky above, and
// the leading of the glass over it. HDR, but a glow and not a cream flat.
function sunPane(glass) {
  const m = new MeshBasicNodeMaterial();
  const st = uv();
  const lead = texture(glass).rgb.mul(1.15).clamp(0, 1);
  const leaves = mx_noise_float(vec3(st.x.mul(6.5), st.y.mul(8), time.mul(0.05))).add(mx_noise_float(vec3(st.x.mul(15), st.y.mul(19), 3.7)).mul(0.5));
  const canopy = smoothstep(-0.05, 0.4, leaves).mul(smoothstep(0.78, 0.35, st.y));
  const sky = mix(vec3(1.35, 0.78, 0.3), vec3(1.5, 1.22, 0.74), smoothstep(0.1, 0.9, st.y));
  const gold = mix(sky, vec3(0.6, 0.55, 0.14), canopy.mul(0.62));
  const sun = smoothstep(0.6, 0, abs(st.x.sub(0.5)).add(abs(st.y.sub(0.62)).mul(0.5)));
  m.colorNode = vec4(gold.mul(sun.mul(0.25).add(0.85)).mul(lead), 1);
  m.name = 'sunpane';
  return m;
}

// A shaft of sun, its edges soft, fading along its length, dust turning in it.
function shaft(map) {
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const st = uv();
  const body = texture(map).a;
  const dust = mx_noise_float(vec3(st.x.mul(11), st.y.mul(26).sub(time.mul(0.22)), time.mul(0.1)));
  const motes = smoothstep(0.25, 0.9, dust).mul(0.75).add(0.45);
  m.colorNode = vec4(vec3(1.0, 0.8, 0.5), 1);
  m.opacityNode = body.mul(motes).mul(0.2);
  m.name = 'shaft';
  return m;
}

export function finishRivendell(mats, tex) {
  // the house: carved limestone, a little cooler and greyer than the picture it wears
  mats.elfstone.color.set(0xd6cdb8);
  mats.carve.color.set(0xe2d9c4);
  applyStoneDetail(mats.elfstone, { course: 0.5, block: 1.1, mortar: 0.55, relief: 0.08, streak: 0.5 });
  applyStoneDetail(mats.carve, { course: 0.32, block: 0.7, mortar: 0.3, relief: 0.04, streak: 0.4 });
  // the bedroom's own: no rain runs down its walls, and its corners are in shade
  mats.roomStone = mats.elfstone.clone();
  mats.roomStone.name = 'roomStone';
  const room = applyStoneDetail(mats.roomStone, { course: 0.5, block: 1.1, mortar: 0.6, relief: 0.09, streak: 0 });
  const ao = roomOcclusion();
  room.aoNode = ao;
  room.colorNode = vec4(vec4(room.colorNode).rgb.mul(mix(float(0.8), float(1), ao)), 1);
  keyed(room, 'roomstone');
  // oak with its rings, the darker wood of a carved bed and beam
  mats.elfwood.color.set(0x70492c);
  applyOakGrain(mats.elfwood, { rings: 24, depth: 0.5, sheen: 0.45, tint: [1.0, 0.9, 0.78] });
  applyOakGrain(mats.soffit, { rings: 16, depth: 0.35, sheen: 0.3, tint: [1.0, 0.92, 0.82] });
  // linen and the coverlet: woven, folded, a cool bounce in what hangs down
  mats.linen.color.set(0xe8e2d4);
  mats.coverlet.color.set(0xdacca6);
  applyWoolCloth(mats.linen, { thread: 260, relief: 0.6, folds: 0.3, bounce: [0.9, 0.94, 1.04], fuzz: 0.1 });
  applyWoolCloth(mats.coverlet, { thread: 180, relief: 0.7, folds: 0.42, bounce: [0.88, 0.92, 1.02], fuzz: 0.14 });
  // the glass and the light that comes through it
  mats.sunpane = sunPane(tex.glass);
  mats.shaft = shaft(tex.shaft);
  return mats;
}

let blob = null;
// A pool of soft shadow lying on a surface: black at its middle, none at the rim.
export function contactShadow(w, d, opacity = 0.5) {
  if (!blob) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const r = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    r.addColorStop(0, 'rgba(0,0,0,1)');
    r.addColorStop(0.55, 'rgba(0,0,0,0.55)');
    r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    blob = new THREE.CanvasTexture(c);
    blob.colorSpace = THREE.SRGBColorSpace;
  }
  const m = new THREE.MeshBasicMaterial({ map: blob, color: 0x000000, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m);
  mesh.name = 'contactShadow';
  mesh.renderOrder = 1;
  return mesh;
}
