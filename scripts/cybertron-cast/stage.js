// The page scripts/cybertron-cast.mjs opens (through the dev server, which
// resolves these imports): one small stage, a grey sky and a grid, on which
// any robot of Cybertron's catalogue is made by the game's own makeFigure,
// stepped into a state at a thirtieth of a second a step, and drawn from an
// angle. A sheet is a grid of such cells. Nothing here is in the site's build.
//
//   window.sheet(cells, cols) → a JPEG data URL; cells: [[kind, state, yaw], …]
//   window.rigOf(kind) → what the figure is: rigged or still, the bone rig.js
//     took for each role, its clips
//   window.castReady: set once the page can be asked

import * as THREE from 'three';
import { loadModel, makeFigure, makeThing } from '/src/components/cybertron/game/bots.js';
import { MODELS } from '/src/components/cybertron/game/catalog.js';
import { joints } from '/src/components/cybertron/game/autorig.js';
import { TAUNT } from '/src/components/cybertron/game/bodies.js';
import { ghostFigure } from '/src/components/cybertron/game/ghosts.js';

const big = location.search.includes('big');
const W = big ? 560 : 300;
const H = big ? 700 : 380;
const canvas = document.createElement('canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H, false);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#8a94a6');
scene.add(new THREE.HemisphereLight('#ffffff', '#555566', 2.2));
const sun = new THREE.DirectionalLight('#ffffff', 2.5);
sun.position.set(4, 10, 8);
scene.add(sun);
const cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 500);
const page = document.createElement('canvas');
const figures = new Map();
const ghosts = [];
const spare = []; // (figures made for one cell, let go once it's drawn)
let grid = null;

async function figureOf(kind) {
  if (!figures.has(kind)) figures.set(kind, await makeFigure(kind, { seed: 5 }));
  return figures.get(kind);
}
const run = (f, n, each) => {
  for (let i = 0; i < n; i++) {
    each();
    f.update(1 / 30);
  }
};
const after = (f, n, name) => {
  run(f, 20, () => f.play('idle'));
  run(f, n, () => {
    f.play('idle');
    f.gesture?.(name);
  });
};
// the states: each steps a figure of height h from standing
const STATES = {
  idle: (f) => run(f, 60, () => f.play('idle')),
  walk: (f, h, n = 47) => run(f, n, () => f.play('walk', { speed: 0.6 * h })),
  run: (f, h, n = 50) => run(f, n, () => f.play('run', { speed: 1.6 * h })),
  back: (f, h) => run(f, 50, () => f.play('walk', { speed: -0.5 * h })),
  strafe: (f, h) => run(f, 50, () => f.play('walk', { speed: 0, side: 0.6 * h, aim: [0, 0, 1] })),
  aim: (f) => run(f, 40, () => f.play('idle', { aim: [0, 0.05, 1] })),
  brace: (f) =>
    run(f, 40, () => {
      f.play('idle', { aim: [0, 0, 1] });
      f.brace?.(true);
    }),
  hurt: (f) => {
    run(f, 30, () => f.play('idle'));
    f.gesture?.('stagger', { dir: [0, 0, -1] });
    run(f, 6, () => f.play('idle'));
  },
  jump: (f) => run(f, 20, () => f.play('jump')),
  falling: (f) => run(f, 22, () => f.play('dead', { fall: [0, -1] })),
  dead: (f) => run(f, 120, () => f.play('dead', { fall: [0, -1] })),
  wave: (f) => after(f, 30, 'wave'),
  talk: (f) => after(f, 40, 'talk'),
  arms: (f) => after(f, 40, 'arms'),
  taunt: (f) => after(f, 30, TAUNT[f.kind] ?? 'taunt.fist'),
  // (out of its other form and back on its feet, for one whose clip is its change)
  released: (f) => {
    f.hold(f.spec.clips.transform, f.spec.clips.vehicle);
    f.update(1 / 30);
    f.release();
    run(f, 60, () => f.play('idle'));
  },
};
// (a stride, frame by frame: run0 … run7, walk0 … walk7, each on a figure
// of its own so that every frame is so many steps on from the same start)
const FRESH = /^(run|walk)\d$/;
for (let i = 0; i < 8; i++) {
  STATES[`run${i}`] = (f, h) => STATES.run(f, h, 40 + i * 4);
  STATES[`walk${i}`] = (f, h) => STATES.walk(f, h, 40 + i * 5);
}

function reset(f) {
  f.release?.();
  f.gesture?.(null);
  f.brace?.(false);
  f.look?.(null);
  f.play('idle');
}

// the model as its file has it, grey, with the joints autorig.js reads off its shape
async function jointsOf(kind, h) {
  const g = new THREE.Group();
  const loaded = await loadModel(kind);
  const m = loaded.scene.clone(true);
  m.traverse((o) => o.isMesh && (o.material = new THREE.MeshStandardMaterial({ color: '#999', transparent: true, opacity: 0.45 })));
  g.add(m);
  const J = joints(loaded.scene);
  const dot = (p, c) => {
    const d = new THREE.Mesh(new THREE.SphereGeometry(h * 0.018), new THREE.MeshBasicMaterial({ color: c, depthTest: false }));
    d.position.copy(p);
    d.renderOrder = 9;
    g.add(d);
  };
  const line = (a, b) => {
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color: '#ff0', depthTest: false }));
    l.renderOrder = 8;
    g.add(l);
  };
  for (const S of [J.L, J.R]) {
    for (const k of ['shoulder', 'elbow', 'wrist', 'hand', 'hip', 'knee', 'ankle', 'toe']) dot(S[k], k === 'elbow' || k === 'knee' ? '#f00' : '#0f0');
    for (const [a, b] of [['shoulder', 'elbow'], ['elbow', 'wrist'], ['wrist', 'hand'], ['hip', 'knee'], ['knee', 'ankle'], ['ankle', 'toe']]) line(S[a], S[b]);
  }
  for (const k of ['hips', 'spine', 'chest', 'neck', 'head', 'top']) dot(J[k], '#08f');
  return g;
}

// one cell. state: one of STATES; `hold:<seconds>` (its transformation clip
// held there); `thing` (the file as it is); `ghost` (as another traveller
// wears it); `joints` (the auto-rig's reading)
async function cell(kind, state, yaw) {
  const spec = MODELS[kind];
  if (!spec) throw new Error(`no ${kind} in the catalogue`);
  let group;
  const h = spec.metres;
  if (state === 'joints') group = await jointsOf(kind, h);
  else if (state === 'thing') group = await makeThing(kind);
  else if (state === 'ghost') {
    // (as another traveller is drawn: the hero's shape once his model is here, in one pale material)
    await loadModel(kind);
    const g = ghostFigure({ robot: kind });
    await Promise.resolve();
    g.robot.material = new THREE.MeshStandardMaterial({ color: '#cfe6ff', transparent: true, opacity: 0.8 });
    group = g.group;
    ghosts.push(g);
  }
  else {
    const fresh = FRESH.test(state);
    const f = fresh ? await makeFigure(kind, { seed: 5 }) : await figureOf(kind);
    if (fresh) spare.push(f);
    reset(f);
    if (state.startsWith('hold:')) f.hold(spec.clips.transform, parseFloat(state.slice(5)));
    else if (STATES[state]) STATES[state](f, f.height ?? h);
    else throw new Error(`no state ${state}`);
    group = f.group;
  }
  scene.add(group);
  if (grid) scene.remove(grid);
  grid = new THREE.GridHelper(h * 3, 12, '#223', '#445');
  scene.add(grid);
  const flat = state === 'dead';
  const d = h * (flat ? 3.6 : 2.6);
  cam.position.set(Math.sin(yaw) * d, h * (flat ? 1.4 : 0.62), Math.cos(yaw) * d);
  cam.lookAt(0, h * (flat ? 0.1 : 0.48), 0);
  renderer.render(scene, cam);
  scene.remove(group);
  for (const f of spare.splice(0)) f.dispose();
  for (const g of ghosts.splice(0)) {
    g.robot.material.dispose();
    g.dispose();
  }
  return canvas;
}

window.sheet = async (cells, cols = 8) => {
  page.width = cols * W;
  page.height = Math.ceil(cells.length / cols) * H;
  const g = page.getContext('2d');
  g.font = '15px sans-serif';
  for (const [i, [kind, state, yaw = 0.6]] of cells.entries()) {
    const x = (i % cols) * W;
    const y = Math.floor(i / cols) * H;
    try {
      g.drawImage(await cell(kind, state, yaw), x, y);
    } catch (e) {
      g.fillStyle = '#400';
      g.fillRect(x, y, W, H);
      g.fillStyle = '#fff';
      g.fillText(String(e).slice(0, 40), x + 4, y + 40);
    }
    g.fillStyle = '#000';
    g.fillRect(x, y, W, 20);
    g.fillStyle = '#fff';
    g.fillText(`${kind} · ${state} · ${yaw}`, x + 4, y + 15);
  }
  return page.toDataURL('image/jpeg', 0.9);
};

window.rigOf = async (kind) => {
  const f = await figureOf(kind);
  const roles = f.fig ? Object.fromEntries(Object.entries(f.fig.bones).map(([k, b]) => [k, b?.name ?? null])) : null;
  return { kind, rigged: f.rigged, standIn: Boolean(f.standIn), height: f.height, roles, spine: f.fig?.spine.map((b) => b.name) ?? null, clips: [...(f.actions?.keys() ?? [])] };
};

window.castReady = true;
