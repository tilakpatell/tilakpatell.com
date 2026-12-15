// The ship's fitted furniture. Everything stands in the same frame as its
// collision box (compartmentPlan.js). Parts are baked in world coordinates
// and batched by finish so the room's stream, probe and AO see them together.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { grain } from '../../../lib/three/grain';
import { withAO } from '../stationFinish';
import { fittings } from './compartmentPlan';
import { displayUV, instrumentGlass } from './compartmentDisplays';

const PI = Math.PI;
const sides = [-1, 1];
const quarter = (turn) => (turn * PI) / 2;

// Rectangles on the wall panel atlas, measured in a 512-square proof. Reuse
// the same UVs across colour, roughness, metalness and normal. The colours
// here are tints over those plates, from black enamel to pale, worn alloy.
const metal = [19, 66, 123, 287];
const hatch = [145, 49, 248, 320];
const face = [260, 3, 363, 271];
const grille = [3, 4, 139, 46];
const finishes = {
  black: ['metal', '#515964', metal],
  iron: ['metal', '#90969f', metal],
  rim: ['metal', '#c9ced0', metal],
  ivory: ['metal', '#fffbee', metal],
  brass: ['metal', '#e7a54b', metal],
  red: ['metal', '#e24336', metal],
  locker: ['metal', '#bdc3cd', hatch],
  panel: ['metal', '#a7aeb8', face],
  vent: ['metal', '#999da2', grille],
  pad: ['cloth', '#232a31'],
  sheet: ['cloth', '#b4bdbe'],
  cover: ['cloth', '#58606b'],
  white: ['lamp', '#e3f1ff'],
  amber: ['lamp', '#ff842c'],
  signal: ['lamp', '#ff3126'],
  cyan: ['lamp', '#4dcfff'],
  glass: ['display', '#ffffff'],
};

const palettes = new WeakMap();
function palette(kit, own) {
  if (palettes.has(kit)) return palettes.get(kit);
  const { map, normalMap, roughnessMap, metalnessMap } = kit.panels;
  const atlas = instrumentGlass();
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.85, map, normalMap, roughnessMap, metalnessMap });
  metal.color.setScalar(10);
  const cloth = grain(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), 'cloth', { repeat: 1, strength: 0.48 });
  const lamp = new THREE.MeshBasicMaterial({ vertexColors: true });
  lamp.color.setScalar(2.1);
  const display = new THREE.MeshStandardMaterial({ color: '#10171d', emissiveMap: atlas, emissive: '#ffffff', roughness: 0.26, metalness: 0.24 });
  const materials = { metal, cloth, lamp, display };
  for (const [id, mat] of Object.entries(materials)) {
    mat.name = 'Deck ' + id;
    own.push(mat);
  }
  if (atlas) own.push(atlas);
  palettes.set(kit, materials);
  return materials;
}

function surface(g, finish, rect) {
  const [, colour, panel] = finishes[finish];
  const c = new THREE.Color(colour);
  const uv = g.attributes.uv;
  const rgb = new Float32Array(uv.count * 3);
  const cut = rect ?? panel?.map((x) => x / 512);
  for (let i = 0; i < uv.count; i++) {
    c.toArray(rgb, i * 3);
    if (cut) {
      const u = cut[0] + uv.getX(i) * (cut[2] - cut[0]);
      // glTF uses the first row at v=0. CanvasTexture is flipped at upload.
      const v = (panel ? cut[3] : cut[1]) + uv.getY(i) * (panel ? cut[1] - cut[3] : cut[3] - cut[1]);
      uv.setXY(i, u, v);
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  if (!g.index) g.setIndex(Array.from({ length: uv.count }, (_, i) => i));
}

function builder(room, target, kit, own) {
  const materials = palette(kit, own);
  const parts = new Map();
  const base = new THREE.Matrix4().makeRotationY(quarter(room.turn)).setPosition(room.x, 0, room.z);
  const mount = base.clone();
  function add(g, finish, x, y, z, tilt = 0, yaw = 0, roll = 0, rect) {
    const id = finishes[finish][0];
    surface(g, finish, rect);
    if (tilt || yaw || roll) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tilt, yaw, roll, 'YXZ')));
    g.translate(x, y, z).applyMatrix4(mount);
    if (!parts.has(id)) parts.set(id, []);
    parts.get(id).push(g);
  }
  return {
    at({ x, z, turn }) {
      mount.copy(base).multiply(new THREE.Matrix4().makeRotationY(quarter(turn)).setPosition(x, 0, z));
    },
    box(finish, x, y, z, w, h, d, radius = 0, tilt = 0, roll = 0) {
      add(radius ? new RoundedBoxGeometry(w, h, d, 1, radius) : new THREE.BoxGeometry(w, h, d), finish, x, y, z, tilt, 0, roll);
    },
    drum(finish, x, y, z, r, h, top = r, tilt = 0, roll = 0) {
      add(new THREE.CylinderGeometry(top, r, h, 32), finish, x, y, z, tilt, 0, roll);
    },
    vessel() {
      const tube = new THREE.CylinderGeometry(0.451, 0.451, 1.99, 64, 1, true);
      add(tube, 'glass', 0, 1.25, 0, 0, PI / 6, 0, displayUV('barracks'));
    },
    ring(finish, x, y, z, radius, tube, tilt = 0, yaw = 0) {
      add(new THREE.TorusGeometry(radius, tube, 8, 40), finish, x, y, z, tilt, yaw);
    },
    screen(x, y, z, w, h, tilt = 0, kind = 'screen', id = room.id) {
      add(new THREE.PlaneGeometry(w, h), 'glass', x, y, z, tilt, 0, 0, displayUV(id, kind));
    },
    finish(group = target, name = room.id) {
      for (const [id, pieces] of parts) {
        const geometry = withAO(mergeGeometries(pieces));
        pieces.forEach((piece) => piece.dispose());
        own.push(geometry);
        const mesh = new THREE.Mesh(geometry, materials[id]);
        mesh.name = 'ship-' + name + '-' + id;
        mesh.castShadow = id === 'metal' || id === 'cloth';
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        group.add(mesh);
      }
      parts.clear();
    },
  };
}

// The two banks of seven slots flanking the end of the larger rooms. The
// deck's area lights sit just in front of the opal faces.
function backLights({ box }, room) {
  const z = -room.depth / 2 + 0.09;
  for (const s of sides) {
    const x = s * 1.9;
    box('black', x, 1.32, z, 0.276, 2.36, 0.16, 0.04);
    for (const side of sides) {
      for (let i = 0; i < 7; i++) box('white', x, 1.32 + side * (0.16 + i * 0.129), z + 0.081, 0.155, 0.082, 0.055, 0.027);
    }
  }
}

export function furnish(room, target, kit, passage) {
  if (!kit.panels) return [];
  const own = [];
  const draw = builder(room, target, kit, own);
  if (passage) {
    draw.screen(0, 2.35, room.depth / 2 + 0.31, 1.37, 0.2, 0, 'sign');
    draw.finish(passage, room.id + '-plate');
  }
  if (room.depth > 3) backLights(draw, room);
  for (const fitting of fittings(room)) {
    draw.at(fitting);
    buildFitting(draw, fitting);
  }
  draw.finish();
  return own;
}

// A deep hood round the glass, occasional lit switches below it and a sill to
// catch the overhead light. Every desk has a different readout on the sheet.
function monitor({ box, screen }, x, y, z, w, h, id) {
  box('rim', x, y, z - 0.063, w, h, 0.12, 0.025);
  box('black', x, y, z, w - 0.045, h - 0.045, 0.04, 0.015);
  screen(x, y + 0.018, z + 0.021, w - 0.11, h - 0.135, 0, 'screen', id);
  box('iron', x, y + h / 2 - 0.02, z, w, 0.04, 0.13, 0.007);
  for (let j = 0; j < 5; j++) box(j === 0 ? 'signal' : j % 2 ? 'rim' : 'white', x - w / 2 + 0.1 + 0.06 * j, y - h / 2 + 0.053, z + 0.022, 0.041, 0.019, 0.012);
}

function desk(draw, { w, d, h, kind }) {
  const { box, screen } = draw;
  const pale = kind === 'medic';
  const z = -d / 2;
  const split = kind === 'plot';
  box('black', 0, 0.465, z + 0.14, w - 0.04, 0.92, 0.27);
  for (const s of sides) {
    box(pale ? 'ivory' : 'panel', s * (w / 2 - 0.18), 0.42, 0, 0.32, 0.84, d - 0.09, 0.023);
    box('vent', s * (w / 2 - 0.18), 0.28, d / 2 - 0.04, 0.23, 0.09, 0.017);
  }
  box('iron', 0, 0.84, 0, w, 0.12, d, 0.04);
  box(pale ? 'ivory' : 'rim', 0, 0.894, 0, w, 0.024, d - 0.02, 0.01);
  box('black', 0, 0.96, 0.042, w - 0.15, 0.12, 0.36, 0.019, 0.22);
  screen(0, 1.024, 0.053, w - 0.31, 0.29, 0.22 - PI / 2, 'keys');
  box('panel', 0, 1.37, z + 0.06, w - 0.04, 0.94, 0.115);
  if (split) {
    for (const s of sides) monitor(draw, s * 0.55, 1.57, z + 0.24, 1.02, 0.83, s < 0 ? 'briefing' : 'navigation');
  } else monitor(draw, 0, 1.46, z + 0.24, w - 0.52, 0.74);
  box('iron', 0, h - 0.08, z + 0.17, w - 0.04, 0.14, 0.33, 0.025);
  box('white', 0, h - 0.154, z + 0.29, w * 0.7, 0.014, 0.038);
}

function seat({ box, drum }, { w, kind }) {
  const chair = kind === 'chair';
  const seats = chair ? 1 : 3;
  if (chair) {
    drum('black', 0, 0.07, 0, 0.29, 0.135, 0.21);
    drum('rim', 0, 0.26, 0, 0.108, 0.25);
    for (const s of sides) {
      box('rim', s * 0.276, 0.54, 0, 0.045, 0.33, 0.27);
      box('pad', s * 0.276, 0.71, 0, 0.081, 0.08, 0.48, 0.027);
    }
  } else {
    for (const s of sides) box('panel', s * w * 0.36, 0.2, 0, 0.24, 0.4, 0.38, 0.022);
  }
  box('iron', 0, 0.39, 0, w, 0.095, 0.52, 0.024);
  box('black', 0, 0.7, -0.22, w, 0.62, 0.072, 0.03, -0.075);
  if (chair) box('pad', 0, 1.04, -0.2, 0.42, 0.22, 0.18, 0.062);
  for (let i = 0; i < seats; i++) {
    const width = chair ? 0.53 : w / seats;
    const x = (i - (seats - 1) / 2) * width;
    box('pad', x, 0.46, 0.04, width - 0.015, 0.11, 0.46, 0.044);
    box('pad', x, 0.73, -0.139, width - 0.015, 0.52, 0.112, 0.038, -0.075);
    box('cover', x, 0.74, -0.084, width - 0.1, 0.048, 0.02, 0.008);
  }
}

function berth({ box, drum }, { kind, w, d }) {
  const twin = kind === 'bunks';
  const front = d / 2 - 0.041;
  for (const s of sides) {
    box('locker', s * (w / 2 - 0.062), 1.15, -0.03, 0.125, 2.29, d - 0.066, 0.031);
    box('iron', s * (w / 2 - 0.06), 1.08, front, 0.08, 1.97, 0.034, 0.012);
  }
  box('panel', 0, 1.16, -front, w - 0.24, 2.29, 0.06);
  box('iron', 0, 0.206, -0.022, 2.14, 0.405, d - 0.09, 0.027);
  for (let i = -1; i <= 1; i++) {
    box('rim', 0.7 * i, 0.235, front, 0.678, 0.294, 0.05, 0.013);
    box('black', 0.7 * i, 0.27, front + 0.024, 0.24, 0.056, 0.02, 0.008);
  }
  for (const y of twin ? [0.43, 1.36] : [0.43]) {
    box('black', 0, y, -0.02, 2.14, 0.088, 1.01, 0.013);
    box('sheet', 0, y + 0.104, -0.02, 2.06, 0.14, 0.95, 0.062);
    box('cover', 0.237, y + 0.149, -0.019, 1.6, 0.103, 0.962, 0.035);
    box('pad', 0.68, y + 0.19, -0.019, 0.13, 0.029, 0.963, 0.011);
    box('sheet', -0.791, y + 0.223, -0.017, 0.39, 0.139, 0.76, 0.068, 0, -0.09);
    box('white', -0.749, y + 0.68, -0.472, 0.42, 0.04, 0.042, 0.014);
  }
  if (twin) {
    for (const x of [0.475, 0.93]) drum('rim', x, 0.91, front, 0.024, 1.81);
    for (let i = 1; i < 5; i++) drum('rim', 0.7, 0.34 * i, front, 0.023, 0.46, 0.023, 0, PI / 2);
  } else {
    box('pad', 0, 1.35, -0.463, 1.92, 0.22, 0.028, 0.01);
    box('brass', 0, 1.35, -0.445, 1.85, 0.02, 0.012);
  }
  box('iron', 0, 2.22, 0, 2.15, 0.15, 1.056, 0.028);
}

function lockers({ box }, { w, d }) {
  box('black', 0, 1.14, 0, w, 2.27, d - 0.12);
  for (let i = 0; i < 6; i++) {
    const x = w * ((i + 0.5) / 6 - 0.5);
    const front = d / 2 - 0.035;
    box('locker', x, 1.21, front - 0.04, w / 6 - 0.016, 2.036, 0.075, 0.018);
    box('vent', x, 2.02, front, 0.374, 0.129, 0.014);
    box('black', x + 0.143, 1.21, front, 0.068, 0.24, 0.03, 0.011);
    box(i % 4 === 0 ? 'signal' : 'amber', x + 0.143, 1.393, front, 0.039, 0.016, 0.017);
  }
}

function galley({ box, drum, screen }, { w }) {
  box('iron', 0, 0.441, -0.04, w, 0.874, 0.54);
  box('rim', 0, 0.89, 0, w, 0.08, 0.68, 0.017);
  for (let i = -1; i <= 1; i++) {
    const x = i * 1.13;
    box('panel', x, 0.47, 0.235, 1.11, 0.704, 0.047);
    box('rim', x, 1.58, -0.187, 1.09, 1.304, 0.294, 0.024);
    box('black', x, 1.25, -0.017, 0.897, 0.51, 0.071, 0.012);
    box('vent', x, 2.04, -0.035, 0.82, 0.13, 0.068);
    screen(x, 1.694, -0.037, 0.914, 0.185, 0, 'keys');
    for (const s of sides) {
      const tap = x + s * 0.24;
      box('iron', tap, 1.461, 0.027, 0.25, 0.11, 0.208, 0.02);
      drum('rim', tap, 1.382, 0.063, 0.047, 0.082, 0.065);
      box('amber', tap, 1.471, 0.13, 0.118, 0.016, 0.013);
      drum('black', tap, 0.942, 0.138, 0.138, 0.023);
    }
  }
}

function rack({ box, screen }, { d, w }) {
  const z = d / 2;
  box('black', 0, 1.17, -0.05, w, 2.324, d - 0.1, 0.032);
  for (const s of sides) box('rim', s * (w / 2 - 0.028), 1.17, z - 0.1, 0.046, 2.32, 0.081, 0.014);
  for (let i = 0; i < 8; i++) {
    const y = 0.28 + i * 0.26;
    box('iron', 0, y, z - 0.094, w - 0.113, 0.233, 0.07, 0.013);
    if (i % 3 === 2) {
      box('vent', 0, y, z - 0.057, w - 0.18, 0.134, 0.014);
    } else {
      screen(0, y + 0.016, z - 0.058, w - 0.152, 0.13, 0, 'keys');
      box(i % 2 ? 'signal' : 'white', -0.085, y - 0.072, z - 0.052, 0.086, 0.018, 0.015);
    }
  }
}

function coolant({ box, drum }, { w }) {
  box('panel', 0, 1.26, -0.288, w, 2.38, 0.126);
  for (const s of sides) {
    const x = s * 0.252;
    drum('black', x, 1.25, 0.036, 0.168, 2.487);
    drum('rim', x, 1.18, 0.036, 0.18, 1.62);
    for (const y of [0.32, 0.68, 1.78, 2.12]) {
      drum('iron', x, y, 0.036, 0.216, 0.178);
      drum('brass', x, y + 0.092, 0.036, 0.218, 0.047);
      drum('amber', x, y - 0.087, 0.036, 0.217, 0.029);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i - 2.5) * 0.44;
      drum('black', x + 0.192 * Math.sin(a), 1.25, 0.036 + 0.192 * Math.cos(a), 0.021, 0.911);
    }
    box('black', x, 1.24, 0.253, 0.176, 0.674, 0.076, 0.027);
    box('amber', x, 1.24, 0.297, 0.034, 0.56, 0.018, 0.009);
  }
}

function holo({ drum, ring, box }) {
  for (const [y, h, r, top, finish] of [
    [0.071, 0.133, 0.52, 0.453, 'black'], [0.172, 0.069, 0.454, 0.317, 'rim'],
    [0.393, 0.382, 0.317, 0.364, 'iron'], [0.694, 0.235, 0.364, 0.71, 'black'],
    [0.829, 0.051, 0.714, 0.72, 'cyan'], [0.89, 0.093, 0.748, 0.748, 'iron'],
    [0.945, 0.023, 0.728, 0.706, 'rim'], [0.967, 0.023, 0.628, 0.618, 'black'],
  ]) drum(finish, 0, y, 0, r, h, top);
  for (const radius of [0.294, 0.556]) ring('cyan', 0, 0.979, 0, radius, 0.01, PI / 2);
  for (let i = 0; i < 32; i++) {
    const angle = i * PI / 16;
    drum(i % 4 ? 'white' : 'signal', 0.665 * Math.sin(angle), 0.962, 0.665 * Math.cos(angle), 0.019, 0.021);
  }
  // The tactical sphere is a graticule of light held above the projector.
  for (let i = 0; i < 5; i++) ring('cyan', 0, 1.55, 0, 0.337, 0.0036, 0, i * PI / 5);
  for (let i = -2; i <= 2; i++) ring('cyan', 0, 1.55 + i * 0.112, 0, Math.sqrt(0.337 ** 2 - (i * 0.112) ** 2), 0.004, PI / 2);
  ring('white', 0, 1.55, 0, 0.463, 0.003, 1.14, 0.58);
  for (const s of sides) box('signal', 0.388 * s, 1.55, -0.254 * s, 0.059, 0.059, 0.059, 0.026);
}

function scanner({ box, ring, drum }) {
  box('panel', 0, 0.358, 0, 0.72, 0.714, 1.68, 0.081);
  box('ivory', 0, 0.74, 0, 1.04, 0.158, 2.46, 0.073);
  box('pad', 0, 0.845, 0, 0.932, 0.116, 2.342, 0.052);
  box('sheet', 0, 0.951, -0.818, 0.68, 0.173, 0.413, 0.071);
  for (const s of sides) {
    box('iron', s * 0.543, 0.715, 0, 0.11, 0.155, 2.26, 0.025);
    box('cyan', s * 0.6, 0.723, 0, 0.012, 0.031, 1.95);
  }
  ring('ivory', 0, 0.982, -0.706, 0.554, 0.075);
  ring('cyan', 0, 0.982, -0.63, 0.554, 0.015);
  drum('rim', 0, 1.478, -0.706, 0.094, 0.086);
  box('black', 0, 0.729, 1.227, 0.576, 0.099, 0.028, 0.012);
  for (let i = -3; i <= 3; i++) box(i === -3 ? 'signal' : 'cyan', i * 0.068, 0.729, 1.241, 0.044, 0.026, 0.012);
  for (const s of sides) {
    box('rim', s * 0.541, 0.991, -0.705, 0.155, 0.376, 0.278, 0.028);
    box('iron', s * 0.541, 0.974, -0.567, 0.114, 0.28, 0.054, 0.019);
    box('cyan', s * 0.541, 0.981, -0.538, 0.026, 0.172, 0.013);
  }
}

function tank({ drum, ring, vessel, box }) {
  vessel();
  for (const y of [0.414, 2.065]) {
    ring('black', 0, y, 0, 0.477, 0.031, PI / 2);
    ring('cyan', 0, y, 0, 0.515, 0.011, PI / 2);
  }
  for (const y of [0.207, 2.273]) {
    drum('iron', 0, y, 0, 0.596, 0.401);
    drum('ivory', 0, y, 0, 0.614, 0.23);
    drum('cyan', 0, y, 0, 0.616, 0.028);
  }
  for (let i = 0; i < 6; i++) {
    const x = 0.496 * Math.sin(i * PI / 3);
    const z = 0.496 * Math.cos(i * PI / 3);
    drum('rim', x, 1.24, z, 0.04, 1.704);
    for (const y of [0.508, 1.972]) drum('black', x, y, z, 0.06, 0.17);
  }
  box('iron', 0, 1.17, 0.557, 0.189, 0.498, 0.102, 0.032);
  for (let i = -2; i <= 2; i++) box(i === 2 ? 'signal' : 'white', 0, 1.17 + 0.082 * i, 0.61, 0.097, 0.039, 0.009);
}

function buildFitting(draw, f) {
  const { box, drum, ring } = draw;
  switch (f.kind) {
    case 'holotable': return holo(draw);
    case 'scanner': return scanner(draw);
    case 'tank': return tank(draw);
    case 'rack': return rack(draw, f);
    case 'coolant': return coolant(draw, f);
    case 'bunks':
    case 'berth': return berth(draw, f);
    case 'lockers': return lockers(draw, f);
    case 'galley': return galley(draw, f);
    case 'chair':
    case 'bench': return seat(draw, f);
    case 'diagnostics':
    case 'projector':
      return monitor(draw, 0, 1.52, -f.d / 2 + 0.134, f.w, f.h - 0.949);
    case 'table':
      for (const s of sides) {
        drum('black', 0.71 * s, 0.076, 0, 0.227, 0.14, 0.148);
        drum('rim', 0.71 * s, 0.423, 0, 0.096, 0.554);
      }
      box('rim', 0, 0.714, 0, f.w, 0.088, f.d, 0.042);
      box('black', 0, 0.689, 0, f.w + 0.003, 0.017, f.d + 0.003);
      for (const x of [-0.721, 0, 0.721]) {
        box('iron', x, 0.759, 0.04, 0.62, 0.018, 0.481, 0.009);
        box('black', x + 0.174, 0.766, 0.108, 0.183, 0.012, 0.284, 0.006);
        drum('black', x - 0.119, 0.771, 0.04, 0.172, 0.012);
        ring('rim', x - 0.119, 0.777, 0.04, 0.16, 0.008, PI / 2);
        drum('rim', x + 0.168, 0.772, -0.111, 0.069, 0.013);
      }
      return;
    default: return desk(draw, f);
  }
}
