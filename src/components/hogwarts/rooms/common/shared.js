// What the four common rooms and the kitchens share (the design’s §4.4):
// a round room or a long one built into the room kit, the squashy chairs and
// the sofas, a rug painted in the house’s colours, the notice board with the
// week’s notices pinned to it (a prop: Lane F’s quests write it), the Floo
// in the fireplace that says where the fire will go next, the bed that moves
// the term on, the house ghost drifting through, and the room put together
// with its doors, its light and its count. Each house’s file says what is
// its own.
//
//   NOTICES: the board’s pins until the term’s lane writes them: [{ title, text }]
//   roundWalls(kit, { r, h, mat, gaps, segs }) → the wall as runs of ashlar; gaps: [[from, to, lintel?]] (angles)
//     left open for a doorway to its lintel (2.9 m), a dark passage behind each
//   warmToward(hex, k) → Color: a warm light's colour k of the way to the grey of its brightness (a coloured one as it is)
//   armchair(kit, { at, ry, cloth })   sofa(kit, { at, ry, cloth, len })   lowTable(kit, { at, r })
//   paintRug(colours, { size }) / paintBoard(notices, { w, h }) → canvas (in a browser)
//   paintChalk(title, lines, { w, h }) → canvas: a blackboard, chalked (a classroom’s)
//   flat(canvas, { renderer, w, h, at, ry, rx }) → a plane with the canvas on it (a rug, a board, a tapestry)
//   lessonDoor({ id, name, at, spot, yaw, teacher, lesson, toast }) → a door: E takes your place for
//     the lesson (the host’s lesson(id, spot, yaw), Lane E’s to run), or says it isn’t on now
//   commonRoom(spec) → { id, name, build(rt, ctx) }: spec { id, name, house, make(kit, ctx) → parts
//     (parts: fires, onFires(fires) (the room’s own hold on them), board, rug, flats, live (each step(dt, c, budget):
//     the room’s cast/budget.js, framed once a step, for its figures’ tick), doors, lessons, shades,
//     hangs, tapers and torches: [[x, y, z]] flames to light),
//     bounds, colliders (a collider marked `bare` has no dark under it), spawn, doors, poses, light: { hemi: [sky, ground, k], points: [[x, y, z, colour, k]] },
//     full, exposure, shade (the host’s light for the room: rooms/host.js), dorm: { at, to, name } (the way up to the
//     dormitory, a door to that room), hangs: [{ at, ry, w, h }] (bare wall left for pictures: the paintings lane’s) }

import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { bumpMap, mx_noise_float, positionLocal, sin, vec3 } from 'three/tsl';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { canvasTexture } from '../../../../lib/three/canvasTexture';
import { hangPictures } from '../paintings/hung';
import { countOf, createRoomKit } from '../kit';
import { doors as doubleDoors } from '../parts/furniture';
import { createFire } from '../parts/fire';
import { createFlames, createShades } from '../parts/light';
import { warmToward } from '../parts/warm';

export { warmToward };
import { PROFILES, ring } from '../parts/stone';
import { roomEnv, wearEnv } from '../parts/env';
import { createGhost, GHOSTS } from '../../cast/ghosts';
import { createCastBudget } from '../../cast/budget';
import { SAVE } from '../../rules/save';
import { noticeOf, sleep, waiting } from '../../rules/post';
import { picture } from './dress';
import { noticesFor } from '../../rules/houses';

export const NOTICES = [
  { title: 'Flying lessons', text: 'First years, Thursday, on the lawn. Madam Hooch will not be lending anyone her own broom.' },
  { title: 'Lost', text: 'One toad. Answers to nothing. Please return to the fifth-year dormitory.' },
  { title: 'Hogsmeade', text: 'Third years and up, the first weekend of next month. Slips to your Head of House by Friday.' },
  { title: 'Gobstones club', text: 'Wednesdays in the trophy room. Bring a cloth for your face.' },
  { title: 'Exploding Snap', text: 'The common room tournament starts Saturday. Bring your own eyebrows.' },
];

// the Floo says where the fire will go next (the design’s §2: Diagon Alley is a later phase)
export const FLOO = 'The fire says its next stop is Diagon Alley. It isn’t going there yet.';


export function roundWalls(kit, { r, h, mat = 'stone', gaps = [], segs = 28, thick = 0.6 }) {
  const run = (Math.PI * 2) / segs;
  const len = 2 * (r + thick / 2) * Math.tan(run / 2) + 0.05;
  for (let i = 0; i < segs; i++) {
    const a = (i + 0.5) * run;
    const gap = gaps.find(([g0, g1]) => angleIn(a, g0, g1));
    const at = [Math.sin(a) * (r + thick / 2), Math.cos(a) * (r + thick / 2)];
    // (over a doorway the wall goes on from its lintel up: an opening, not a slot to the sky)
    if (gap) kit.box(mat, at[0], gap[2] ?? 2.9, at[1], len, h - (gap[2] ?? 2.9), thick, { ry: a });
    else kit.box(mat, at[0], 0, at[1], len, h, thick, { ry: a });
  }
  // a moulded cornice round the top of the wall, and a skirting course at its foot between the doorways
  kit.add('freestone', ring(PROFILES.cornice.map(([o, z]) => [z, o]), r, { n: segs * 2 }), { at: [0, h - 0.5, 0] });
  for (let i = 0; i < segs; i++) {
    const a = (i + 0.5) * run;
    if (gaps.some(([g0, g1]) => angleIn(a, g0 - run * 0.6, g1 + run * 0.6))) continue;
    kit.box('freestone', Math.sin(a) * (r - 0.05), 0, Math.cos(a) * (r - 0.05), len, 0.24, 0.12, { ry: a });
  }
  // behind each doorway, a short dark passage turning away, so it leads somewhere
  for (const [g0, g1, top = 2.9] of gaps) {
    const m = (g0 + g1) / 2;
    const w = (g1 - g0) * r + 0.2;
    const deep = 1.8;
    const out = (d) => [Math.sin(m) * (r + d), Math.cos(m) * (r + d)];
    const back = out(deep + thick);
    kit.box('stonedark', back[0], 0, back[1], w + 0.8, top + 0.2, 0.3, { ry: m });
    for (const side of [-1, 1]) {
      const mid = out(thick + deep / 2);
      const off = [Math.cos(m) * side * (w / 2), -Math.sin(m) * side * (w / 2)];
      kit.box('stonedark', mid[0] + off[0], 0, mid[1] + off[1], 0.5, top + 0.2, deep + thick, { ry: m });
    }
    const roof = out(thick + deep / 2);
    kit.box('stonedark', roof[0], top, roof[1], w + 0.6, 0.3, deep + thick, { ry: m });
    kit.box('flags', roof[0], -0.05, roof[1], w + 0.6, 0.05, deep + thick, { ry: m });
  }
}
const angleIn = (a, g0, g1) => {
  const n = (x) => ((x % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const [x, s, e] = [n(a), n(g0), n(g1)];
  return s <= e ? x >= s && x <= e : x >= s || x <= e;
};

// a piece’s own frame: put(mat, geometry, x, y, z, { ry, rx, rz }) places a geometry by its middle
const piece = (kit, at, ry) => {
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  return (m, g, x, y, z, o = {}) => kit.add(m, g, { at: [at[0] + x * c + z * s, at[1] + y, at[2] - x * s + z * c], ry: ry + (o.ry ?? 0), rx: o.rx ?? 0, rz: o.rz ?? 0 });
};
const soft = (w, h, d, r = 0.08) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 0.005, h / 2 - 0.005, d / 2 - 0.005));
const FEET = [[0.03, 0], [0.045, 0.02], [0.03, 0.06], [0.05, 0.1], [0.055, 0.13]];
const foot = () => new THREE.LatheGeometry(FEET.map(([r, y]) => new THREE.Vector2(r, y)), 8);

// a squashy armchair: a fat seat cushion on a sprung base, a high winged back, rolled arms, turned feet
export function armchair(kit, { at, ry = 0, cloth = '#7a1c22' }) {
  const put = piece(kit, at, ry);
  // (the cloth’s nap: the plaster scan read small and strong enough to break up a face of one colour)
  // (velvet: a deep nap and the bright rim of the pile where it turns from the eye)
  const fab = kit.cloth(cloth, { rough: 0.9, nap: 0.28, sheen: 0.6, weave: 0.004 });
  put(fab, soft(0.92, 0.26, 0.86, 0.06), 0, 0.26, 0);
  put(fab, soft(0.66, 0.2, 0.66, 0.09), 0, 0.47, 0.06);
  put(fab, soft(0.9, 0.86, 0.24, 0.11), 0, 0.82, -0.36, { rx: -0.12 });
  put(fab, soft(0.56, 0.5, 0.12, 0.06), 0, 0.82, -0.23, { rx: -0.12 });
  for (const x of [-1, 1]) {
    // the arm: a roll along its top, the wing where it meets the back
    put(fab, soft(0.2, 0.42, 0.82, 0.08), x * 0.42, 0.5, 0.02);
    put(fab, new THREE.CapsuleGeometry(0.115, 0.6, 4, 10).rotateX(Math.PI / 2), x * 0.42, 0.72, 0.04);
    put(fab, soft(0.14, 0.46, 0.3, 0.07), x * 0.41, 1.0, -0.26, { rx: -0.12 });
  }
  put(fab, new THREE.CapsuleGeometry(0.12, 0.66, 4, 10).rotateZ(Math.PI / 2), 0, 1.25, -0.42);
  for (const [x, z] of [[-0.37, -0.34], [0.37, -0.34], [-0.37, 0.34], [0.37, 0.34]]) put('darkoak', foot(), x, 0, z);
}

export function sofa(kit, { at, ry = 0, cloth = '#2a4a32', len = 2.1 }) {
  const put = piece(kit, at, ry);
  const fab = kit.cloth(cloth, { rough: 0.85 });
  put(fab, soft(len, 0.26, 0.9, 0.06), 0, 0.26, 0);
  put(fab, soft(len - 0.1, 0.6, 0.22, 0.1), 0, 0.72, -0.37, { rx: -0.1 });
  const n = Math.max(2, Math.round((len - 0.4) / 0.72));
  const cw = (len - 0.44) / n;
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + 0.22 + (i + 0.5) * cw;
    put(fab, soft(cw - 0.02, 0.2, 0.66, 0.09), x, 0.47, 0.07);
    put(fab, soft(cw - 0.04, 0.46, 0.16, 0.07), x, 0.78, -0.22, { rx: -0.14 });
  }
  for (const x of [-1, 1]) {
    put(fab, soft(0.2, 0.4, 0.88, 0.08), x * (len / 2 - 0.1), 0.5, 0);
    put(fab, new THREE.CapsuleGeometry(0.115, 0.64, 4, 10).rotateX(Math.PI / 2), x * (len / 2 - 0.1), 0.71, 0.02);
  }
  for (const x of [-len / 2 + 0.14, len / 2 - 0.14]) for (const z of [-0.36, 0.36]) put('darkoak', foot(), x, 0, z);
}

// a low round table on a turned pedestal and three feet
const PEDESTAL = [[0.2, 0], [0.2, 0.03], [0.07, 0.07], [0.05, 0.16], [0.085, 0.24], [0.05, 0.33], [0.1, 0.4], [0.12, 0.42]];
export function lowTable(kit, { at, r = 0.6, mat = 'darkoak' }) {
  kit.cyl(mat, at[0], at[1] + 0.42, at[2], r, r, 0.035, { seg: 24 });
  kit.cyl(mat, at[0], at[1] + 0.385, at[2], r - 0.05, r - 0.02, 0.035, { seg: 24 });
  kit.add(mat, new THREE.LatheGeometry(PEDESTAL.map(([rr, y]) => new THREE.Vector2(rr, y)), 12), { at });
}

const ctx2d = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, g: c.getContext('2d') };
};

// a round rug: rings of the house’s two colours, a border of knots, worn in the middle
export function paintRug([a, b, ground = '#3a2a1e'], { size = 512 } = {}) {
  const { c, g } = ctx2d(size, size);
  const m = size / 2;
  const rings = [[1, ground], [0.94, a], [0.86, b], [0.8, a], [0.55, ground], [0.5, b], [0.32, a]];
  for (const [k, col] of rings) {
    g.beginPath();
    g.arc(m, m, m * k, 0, Math.PI * 2);
    g.fillStyle = col;
    g.fill();
  }
  // knots round the border, and the wear: lighter where feet go, in specks
  g.fillStyle = b;
  for (let i = 0; i < 64; i++) {
    const t = (i / 64) * Math.PI * 2;
    g.beginPath();
    g.arc(m + Math.cos(t) * m * 0.97, m + Math.sin(t) * m * 0.97, size * 0.008, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 2200; i++) {
    const r = Math.sqrt(Math.random()) * m * 0.9;
    const t = Math.random() * Math.PI * 2;
    g.fillStyle = `rgba(255,240,220,${0.03 + Math.random() * 0.05})`;
    g.fillRect(m + Math.cos(t) * r, m + Math.sin(t) * r, 2, 2);
  }
  return c;
}

// the notice board: cork, and the notices pinned at a slant, each a title and its words
export function paintBoard(notices = NOTICES, { w = 640, h = 420 } = {}) {
  const { c, g } = ctx2d(w, h);
  g.fillStyle = '#8a6a44';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 3000; i++) {
    g.fillStyle = `rgba(${60 + Math.random() * 60},${40 + Math.random() * 40},20,0.35)`;
    g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
  g.strokeStyle = '#3a2614';
  g.lineWidth = 14;
  g.strokeRect(7, 7, w - 14, h - 14);
  const cols = 3;
  notices.slice(0, 6).forEach((n, i) => {
    const nw = w / cols - 24;
    const nh = h / 2 - 34;
    const x = 18 + (i % cols) * (w / cols) + (i % 2) * 4;
    const y = 22 + Math.floor(i / cols) * (h / 2 - 6);
    g.save();
    g.translate(x + nw / 2, y + nh / 2);
    g.rotate(((i * 37) % 9) / 100 - 0.04);
    g.fillStyle = i % 3 === 1 ? '#e8dcc0' : '#f2e8d0';
    g.fillRect(-nw / 2, -nh / 2, nw, nh);
    g.fillStyle = '#b02a2a';
    g.beginPath();
    g.arc(0, -nh / 2 + 8, 5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#2a1d12';
    g.font = 'bold 17px Georgia, serif';
    g.textAlign = 'center';
    g.fillText(n.title, 0, -nh / 2 + 32);
    g.font = '13px Georgia, serif';
    const words = n.text.split(' ');
    let line = '';
    let ly = -nh / 2 + 52;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (g.measureText(test).width > nw - 18) {
        g.fillText(line, 0, ly);
        line = word;
        ly += 16;
      } else line = test;
    }
    if (line) g.fillText(line, 0, ly);
    g.restore();
  });
  return c;
}

// a blackboard: slate dark, the last lesson’s rubbings-out in a haze, the title
// underlined and the lines in a teacher’s chalk hand, numbered
export function paintChalk(title, lines, { w = 768, h = 512 } = {}) {
  const { c, g } = ctx2d(w, h);
  g.fillStyle = '#1c2420';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(230,230,220,${0.015 + Math.random() * 0.03})`;
    g.beginPath();
    g.ellipse(Math.random() * w, Math.random() * h, 40 + Math.random() * 120, 10 + Math.random() * 30, Math.random(), 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = '#5a3e26';
  g.lineWidth = 18;
  g.strokeRect(9, 9, w - 18, h - 18);
  g.fillStyle = 'rgba(240,238,228,0.92)';
  g.font = `italic 600 ${Math.round(h * 0.085)}px Georgia, serif`;
  g.textAlign = 'center';
  g.fillText(title, w / 2, h * 0.17);
  g.fillRect(w * 0.3, h * 0.2, w * 0.4, 2);
  g.textAlign = 'left';
  g.font = `italic ${Math.round(h * 0.052)}px Georgia, serif`;
  lines.slice(0, 9).forEach((line, i) => g.fillText(`${i + 1}. ${line}`, w * 0.08, h * 0.31 + i * h * 0.075));
  return c;
}

export function flat(canvas, { renderer = null, w, h, at, ry = 0, rx = 0, rough = 0.9, pile = 0 }) {
  const tex = canvas ? canvasTexture(canvas, renderer, { wrap: false }) : null;
  if (tex) tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new MeshStandardNodeMaterial({ map: tex, roughness: rough, metalness: 0, color: tex ? 0xffffff : 0x8a6a44 });
  // (a rug's relief: the wool's pile in a fine weave, its rows running the one way and its tufts uneven)
  if (pile) {
    const q = positionLocal.xy.mul(260);
    mat.normalNode = bumpMap(sin(q.x).mul(0.5).add(0.5).mul(sin(q.y.mul(0.5)).mul(0.3).add(0.7)).add(mx_noise_float(vec3(q.mul(1.6), 0)).mul(0.35)), pile);
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(...at);
  mesh.rotation.set(rx, ry, 0, 'YXZ');
  mesh.receiveShadow = true;
  return {
    mesh,
    dispose() {
      mesh.geometry.dispose();
      mat.dispose();
      tex?.dispose();
    },
  };
}

const browser = () => typeof document !== 'undefined';

export function lessonDoor({ id, name, at, spot, yaw = 0, teacher, lesson = null, toast = () => {} }) {
  return {
    id: `lesson:${id}`,
    at,
    r: 1.3,
    verb: 'Take your place for',
    name,
    act: () => (lesson ? lesson(id, spot, yaw) : toast(`${teacher} isn’t teaching just now. The lessons are on your common room’s board.`)),
  };
}

// a common room put together: the house’s own parts made into the kit, the
// shared ones round them, the doors (the Floo, the bed, the board), the ghost
// (the least fill a room has on low, where its lamps are not lit)
const LOW_FILL = 1.1;

export function commonRoom(spec) {
  function build(rt, ctx = {}) {
    const tier = ctx.tier ?? rt?.quality?.tier ?? 'high';
    const house = ctx.house ?? null;
    const renderer = ctx.renderer ?? rt?.gfx?.renderer ?? null;
    const props = ctx.props ?? {};
    const tell = ctx.tell ?? (() => {});
    const toast = (text) => tell('toast', { text });
    const group = new THREE.Group();
    group.name = `room:${spec.id}`;
    const kit = createRoomKit({ house, tier });
    if (spec.staircaseDoor) {
      doubleDoors(kit, { at: spec.staircaseDoor, ry: Math.PI, w: 1.7, h: 3.35 });
    }
    const parts = spec.make(kit, { tier, renderer, props, group, rt, tell, toast, load: ctx.load ?? ((url) => rt?.assets?.gltf?.(url)), place: (at, yaw) => ctx.place?.(at, yaw), enter: (id) => ctx.enter?.(id), lesson: ctx.lesson ?? null }) ?? {};
    // (the bare walls a room leaves for pictures hung with the kit’s picture(): the paintings lane paints them)
    for (const h of [...(spec.hangs ?? []), ...(parts.hangs ?? [])]) picture(kit, h);
    // (the pictures the room asked for, hung before the kit is built: their frames go into it)
    const pictures = hangPictures(kit, { renderer, tier, rt, seed: spec.id.length * 97 + spec.id.charCodeAt(0) });
    if (pictures) group.add(pictures.group);
    const statics = kit.build(group);
    const live = [...(parts.live ?? [])];
    const fires = (parts.fires ?? []).map((f) => createFire({ tier, ...f }));
    for (const f of fires) group.add(f.group);
    parts.onFires?.(fires);
    const flats = [];
    // (the week’s notices, and a reply by owl pinned over them once you’ve slept on a letter: rules/post.js)
    const saved = () => rt?.saves?.get?.(SAVE.key, null) ?? null;
    // (and in your own house’s room, its own notices first: a prefect’s, and a word overheard on the stairs)
    const own = spec.house && props.house === spec.house ? noticesFor(spec.house, props.week ?? 1) : [];
    const withPost = (list) => {
      const n = noticeOf(saved());
      const rest = [...own, ...list.filter((x) => !own.includes(x))];
      return n ? [n, ...rest.filter((x) => !x.title.startsWith('By owl'))] : rest;
    };
    let notices = withPost(props.notices ?? NOTICES);
    let board = null;
    if (browser() && parts.board) {
      board = flat(paintBoard(notices), { renderer, ...parts.board });
      flats.push(board);
      group.add(board.mesh);
    }
    if (browser() && parts.rug) {
      const r = flat(paintRug(parts.rug.colours), { renderer, w: parts.rug.r * 2, h: parts.rug.r * 2, at: parts.rug.at, rx: -Math.PI / 2, pile: 0.02 });
      flats.push(r);
      group.add(r.mesh);
    }
    for (const f of parts.flats ?? []) {
      flats.push(f);
      group.add(f.mesh);
    }
    // the light: the room’s own lamps and its fire do the work (they light what is near them and leave the
    // corners to the dark); the fill is half what a flat room wanted, and on low, with no lamps, all of it
    const [sky, ground, k] = spec.light?.hemi ?? [0xffe0c0, 0x30281e, 0.9];
    const points = { low: 0, mid: 3, high: 5, ultra: 6 }[tier] ?? 3;
    // (on mid and up a room's `light.tone` takes its warm lamps and fill toward white: lamplight on stone, not orange)
    const toned = (c) => (tier === 'low' ? c : warmToward(c, spec.light?.tone ?? 0));
    // (on low, with no lamps, never under a floor of fill: a room lit for its lamps, Gryffindor's, was all but black)
    group.add(new THREE.HemisphereLight(toned(sky), toned(ground), points ? k * 0.8 : Math.max(k, LOW_FILL)));
    for (const [x, y, z, colour, power] of (spec.light?.points ?? []).slice(0, points)) {
      const l = new THREE.PointLight(toned(colour), power * 2.6, 16, 1.7);
      l.position.set(x, y, z);
      group.add(l);
    }
    // the dark under what stands on the floor (the walk’s colliders say where: a chair, a table, a bed)
    const floorOf = spec.floorAt ?? (() => 0);
    const under = [...(spec.colliders ?? []), ...(parts.shades ?? [])].filter((c) => !c.bare).map((c) => (c.kind === 'box' ? { at: [c.at[0], floorOf(c.at[0], c.at[1]), c.at[1]], w: c.w * 1.25, d: c.d * 1.25, ry: c.turn ?? 0 } : { at: [c.at[0], floorOf(c.at[0], c.at[1]), c.at[1]], w: c.r * 2.5, d: c.r * 2.5 }));
    // (the candles a room’s dressing lit, and its torches: a draw each)
    for (const [list, size] of [[parts.tapers, { w: 0.05, h: 0.11 }], [parts.torches, {}]]) {
      if (!list?.length) continue;
      const f = createFlames(list, { ...size, ...(parts.flame ? { colour: parts.flame } : {}) });
      group.add(f.mesh);
      live.push(f);
    }
    const shades = under.length ? createShades(under, { k: 0.5 }) : null;
    if (shades) {
      group.add(shades.mesh);
      live.push(shades);
    }
    // the house ghost on its loop
    const ghostName = spec.ghost ?? GHOSTS[spec.house];
    const budget = createCastBudget({ tier });
    const ghost = ghostName && spec.ghostPath ? createGhost(ghostName, { rt, path: spec.ghostPath, seed: 3 }) : null;
    if (ghost) group.add(ghost.group);
    house?.adopt?.(group);
    let gone = false;
    let env = null;
    roomEnv(renderer)
      .then((tex) => {
        if (gone) return tex?.dispose();
        env = tex;
        const mats = new Set();
        group.traverse((o) => o.material && [o.material].flat().forEach((m) => mats.add(m)));
        wearEnv([...mats].filter((m) => m.metalness > 0.3), env, 0.7);
      })
      .catch(() => {});

    let slept = false;
    const doors = [
      ...(spec.staircaseDoor ? [{
        id: 'staircase', at: [spec.staircaseDoor[0], spec.staircaseDoor[2]], r: 0.9,
        verb: 'Return to', name: 'The Grand Staircase', to: 'staircase',
      }] : []),
      ...(spec.floo ? [{ id: 'floo', at: spec.floo, r: 1.4, verb: 'Look into', name: 'The Floo', act: () => toast(FLOO) }] : []),
      ...(spec.bed ? [{ id: 'bed', at: spec.bed, r: 1.4, verb: 'Sleep', name: spec.bedName ?? 'Your four-poster', act: () => {
        // (the term’s lane moves the week on; until then the night passes and says so)
        tell('sleep', { house: spec.house ?? null });
        const save = saved();
        if (waiting(save)) {
          rt?.saves?.set?.(SAVE.key, sleep(save));
          room.set({ notices: withPost(notices) });
          toast('In the morning there’s an owl at the window with a reply. It’s pinned to the board.');
        } else toast(slept ? 'You sleep again. Nobody wakes you this time either.' : 'You sleep. The castle creaks, the fire burns down, and the morning comes.');
        slept = true;
      } }] : []),
      ...(spec.dorm ? [{ id: 'dorm', at: spec.dorm.at, r: 1.3, verb: 'Go up', name: spec.dorm.name ?? 'The dormitories', to: spec.dorm.to }] : []),
      ...(spec.boardAt ? [{ id: 'board', at: spec.boardAt, r: 1.6, verb: 'Read', name: 'The notice board', act: () => {
        // (the term’s list of things to do, as the board on the shore opens it: Lane F’s play/school.js)
        tell('board', {});
      } }] : []),
      ...(parts.doors ?? []),
    ];
    const room = {
      id: spec.id,
      name: spec.name,
      group,
      statics,
      spawn: spec.spawn,
      colliders: spec.colliders ?? [],
      bounds: spec.bounds,
      floorAt: spec.floorAt ?? (() => 0),
      doors,
      places: spec.places ?? [],
      poses: spec.poses ?? {},
      // (the room’s own light for the host, and the walls it leaves bare for pictures)
      full: spec.full,
      exposure: spec.exposure,
      shade: spec.shade,
      // (settled when what the room loads late has come: its models; the door's cover waits for it)
      ready: parts.ready ?? null,
      hangs: [...(spec.hangs ?? []), ...(parts.hangs ?? [])],
      // (where each lesson held here is set out, in the room’s frame: Lane E’s hook)
      lessons: parts.lessons ?? {},
      step(dt, c = {}) {
        for (const f of fires) f.step(dt);
        // (the room’s figures, the ghost with them, posed only on screen: cast/budget.js)
        budget.frame(c.camera);
        for (const l of live) l.step?.(dt, c, budget);
        const said = ghost?.step(dt, c.at, budget);
        if (said) tell('line', said);
      },
      // (a new week’s notices, from the term’s lane: the board painted again)
      set(p = {}) {
        for (const l of live) l.set?.(p);
        if (!p.notices?.length || p.notices === notices) return;
        notices = withPost(p.notices);
        if (!board || !browser()) return;
        const tex = canvasTexture(paintBoard(notices), renderer, { wrap: false });
        tex.colorSpace = THREE.SRGBColorSpace;
        board.mesh.material.map?.dispose();
        board.mesh.material.map = tex;
        board.mesh.material.needsUpdate = true;
      },
      // (a word typed into the HUD’s card, for the room that asked: the Owlery’s letter)
      word: (text) => parts.word?.(text),
      info: () => ({ ...countOf(group) }),
      dispose() {
        gone = true;
        env?.dispose();
        for (const f of fires) f.dispose();
        for (const f of flats) f.dispose();
        for (const l of live) l.dispose?.();
        ghost?.dispose();
        pictures?.dispose();
        kit.dispose();
        group.removeFromParent();
      },
    };
    return room;
  }
  // (the spec too, for the tests: its bounds, its colliders and its doors are plain data)
  return { id: spec.id, name: spec.name, build, spec };
}
