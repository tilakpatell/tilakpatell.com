// Red Five: an X-wing's cockpit, from the pilot's seat. A narrow canopy of
// flat panes in a dark frame, the instrument panel under the windscreen
// (a scope, the targeting display's trench and a radar), the throttle on
// the left console and the stick between your knees, the targeting computer
// folded up overhead; ahead, the long white nose with its red markings, and
// to each side, behind you, the upper wings with their engines and cannons.
// Outside, Yavin and the Death Star beyond it, and two of Red Squadron
// alongside. You're Luke, in the orange flight suit he flies in at Yavin (the
// game's own X-wing pilot: from the seat you see his arms and legs; ../pilot.js), your right hand on the stick and your left on the throttle,
// your feet on the pedals; behind you, through the canopy's back, Artoo in
// his socket, his dome turning now and then (./xwingDroid.js). The finer things within an
// arm are ./xwingDetail.js's, the seat and its harness ./xwingSeat.js's.
// Going: Artoo whistles, the S-foils close, the throttle goes home under
// your hand, the wingmates jump first, then you: the stars stretch, the
// tunnel, the flash.
//
// The cockpit's floor is y = 0, the nose down −z; units are metres.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { blinkers, consoleMaps, consoleMat, glassMat, glowSprite, glowTexture, plated, platingMaps, rng, roundedBox, screen, tubeAlong } from '../kit';
import { hyperspace, sky } from '../space';
import { world as planet } from '../planetAir';
import { clamp01, smooth } from '../timeline';
import { shadowRadius } from '../levels';
import { dimmer } from '../dim';
import { loadTexture } from '../../../lib/three/textures';
import { gasGiantMap } from '../gasGiant';
import { conduit, knobs, rivets } from '../greebles';
import { prefetchGameCrew } from '../crew';
import { loadPilot } from '../pilot';
import { bezels, crtFinish, footwell, labels, mergeConduits, screenAtlas, sheen, stickParts, switches, throttleParts, unify } from './xwingDetail';
import { HIPS, harness, looseHarness, seatParts } from './xwingSeat';
import { ARTOO, GAME_ARTOO, droid, rearDeck } from './xwingDroid';
import { loadGLTF } from '../../../lib/three/gltfCache';
import { loadPart, scanned } from '../parts';
import { grain } from '../../../lib/three/grain';

const EYE = [0, 1.02, 0.18];
// the struts' and the ring's scanned paint (ambientCG's PaintedMetal004 in grey: public/models/cockpit/parts/tex/
// frame-paint/): how many times over a face, and the tint that brings the scan's own grey down to the frame's old one
const FRAME_SCAN = { repeat: 2, tint: 0x5c6068 };
// the real switch panels on each side console: how deep each is across the console (m), and where along it each
// stands, by side (the left's forward end is the throttle's)
const CONSOLE_PANEL = { deep: 0.14, at: { [-1]: [-0.15], 1: [-0.15, 0.15] } };
const PILOT = 'rebelpilot'; // (lib/cast/bodies.js: the game's X-wing pilot, in the orange flight suit Luke flies in at Yavin)
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const SUN_HALO = 0.08; // the halo round the sun, at its fullest
const SNAP = 1950; // ms into the launch: the stars stretched, the tunnel

export function prefetch() {
  // (Yavin is painted, ../gasGiant.js: only the Death Star's maps to fetch)
  for (const f of ['starwars', 'starwars-glow']) fetch(`/textures/universe/${f}.webp`).catch(() => {});
  prefetchGameCrew(PILOT);
}

// A quad from four corners (a, b, c, d round the edge), as a geometry.
function quad(a, b, c, d) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
  g.computeVertexNormals();
  return g;
}

// A bar of frame between two points, a rounded rectangle in section.
function bar(a, b, w = 0.035, d = 0.03) {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const g = roundedBox(w, d, A.distanceTo(B), Math.min(w, d) * 0.35, 2);
  const m = new THREE.Matrix4().lookAt(A, B, new THREE.Vector3(0, 1, 0));
  m.setPosition(A.clone().add(B).multiplyScalar(0.5));
  return g.applyMatrix4(m);
}

// A box whose two ends are different sizes: `back` and `front` are
// [halfWidth, top, bottom] at z0 and z1. For the nose.
function taper(back, front, z0, z1) {
  const g = new THREE.BoxGeometry(1, 1, 1, 1, 1, 8);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const f = p.getZ(i) + 0.5; // 0 at the back (+z), 1 at the front
    const k = 1 - f;
    const w = back[0] * k + front[0] * f;
    const top = back[1] * k + front[1] * f;
    const bot = back[2] * k + front[2] * f;
    p.setX(i, p.getX(i) * 2 * w);
    p.setY(i, p.getY(i) > 0 ? top : bot);
    p.setZ(i, z0 + (z1 - z0) * f);
  }
  // (the box's +z made the front, −z: a mirror, so every face is turned back the right way
  // round; it was inside out, and from the seat the nose read as a trench)
  const idx = g.index.array;
  for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  g.computeVertexNormals();
  return g;
}

// What stands still, one draw a material: every plain lit mesh under `root`
// baked into its place in root's space and merged with the others of its
// material (anything else under one, a screen on a box, is kept where it
// was). → Map(material → the merged mesh)
function bake(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const by = new Map();
  const done = new Set();
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || o.material.transparent || !o.material.isMeshStandardMaterial) return;
    if (!by.has(o.material)) by.set(o.material, []);
    by.get(o.material).push(o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)));
    done.add(o);
  });
  for (const o of done) for (const c of [...o.children]) if (!done.has(c)) root.attach(c);
  for (const o of done) {
    o.removeFromParent();
    o.geometry.dispose();
  }
  const out = new Map();
  for (const [mat, geos] of by) {
    const m = new THREE.Mesh(unify(geos), mat);
    root.add(m);
    out.set(mat, m);
  }
  return out;
}

// one of the wingmates: an X-wing from a few shapes, seen from far off
function wingmate(mats) {
  const parts = [];
  parts.push(new THREE.BoxGeometry(0.9, 0.7, 6).translate(0, 0, -1));
  parts.push(new THREE.ConeGeometry(0.45, 3, 4).rotateX(-Math.PI / 2).rotateZ(Math.PI / 4).translate(0, 0, -5.4));
  const red = [];
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      const w = new THREE.BoxGeometry(5, 0.08, 1.6).translate(sx * 2.8, 0, 1.2);
      w.rotateZ(sx * sy * 0.22);
      w.translate(0, sy * 0.3, 0);
      parts.push(w);
      parts.push(new THREE.CylinderGeometry(0.06, 0.06, 4.2, 6).rotateX(Math.PI / 2).translate(sx * 5.3, sy * (0.3 + 0.22 * 5.3 * 0.98), -0.4));
      parts.push(new THREE.CylinderGeometry(0.34, 0.34, 2.4, 10).rotateX(Math.PI / 2).translate(sx * 0.85, sy * 0.45, 1.6));
      red.push(new THREE.BoxGeometry(0.9, 0.1, 1.62).translate(sx * 3.6, 0, 1.2).rotateZ(sx * sy * 0.22).translate(0, sy * 0.3, 0));
    }
  const strip = (gs) => gs.map((g) => (g.index ? g.toNonIndexed() : g)).map((g) => {
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
    return g;
  });
  const body = new THREE.Mesh(mergeGeometries(strip(parts)), mats.hull);
  const stripes = new THREE.Mesh(mergeGeometries(strip(red)), mats.red);
  const g = new THREE.Group();
  g.add(body, stripes);
  return g;
}
// its four engines, where they glow (all the wingmates' one draw: build's `burn`)
const ENGINES = [-1, 1].flatMap((sx) => [-1, 1].map((sy) => new THREE.Vector3(sx * 0.85, sy * 0.45, 2.9)));

export async function build({ rich, level, coarse, renderer, reduced = false, pilot: seated = false }) {
  const inside = new THREE.Group();
  const outside = new THREE.Group();
  const r = rng(5);
  // you, as Luke in his orange flight suit (../pilot.js), fetched beside
  // everything else; not at the lowest level, which has the cockpit as it was
  const pilotLoad = seated && level?.id !== 'low' ? loadPilot(PILOT, { eye: EYE, hips: HIPS, level: level?.id }).catch(() => null) : null;

  // ── materials ──
  const whiteMaps = platingMaps({ base: '#d9d8d1', cols: 4, rows: 6, seed: 21, grime: 0.28, scuffs: 50, seam: 0.4 });
  const greyMaps = platingMaps({ base: '#5a5c60', cols: 3, rows: 3, seed: 8, grime: 0.3, rivets: false });
  const hullWhite = plated(whiteMaps, { rx: 1, ry: 3 });
  const hullGrey = plated(greyMaps, { rx: 2, ry: 2, color: 0xd0d0d0 });
  // (painted gunmetal: at 0.65 metalness the frame was a mirror of Yavin's
  // warm light and read as bronze)
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x30343b, roughness: 0.62, metalness: 0.28 });
  // (its struts, the canopy's ring and the cowl in a scanned painted metal once the maps have come, ../parts.js: the
  // flat grey they were tinted to its own colour, chipped, rubbed and rough where hands and years have been)
  scanned(frameMat, 'frame-paint', { level: level?.id ?? 'high', repeat: FRAME_SCAN.repeat, root: 'models/cockpit/parts/tex' })
    .then((m) => m.color.set(FRAME_SCAN.tint))
    .catch(() => {});
  // (the black of housings, bezels and guards is paint or anodising, nearly no metal; the chrome of the stick's
  // shaft, the hat and the toggles bare and fine, so the worn bright edges stand out of the dark round them)
  const black = grain(new THREE.MeshStandardMaterial({ color: 0x151518, roughness: 0.66, metalness: 0.12 }), 'metal', { repeat: 6, strength: 0.65 });
  const red = grain(new THREE.MeshStandardMaterial({ color: 0xa62a1f, roughness: 0.55, metalness: 0.02 }), 'plaster', { repeat: 4, strength: 0.45 });
  const chrome = grain(new THREE.MeshStandardMaterial({ color: 0xb9bcc0, roughness: 0.26, metalness: 1 }), 'metal', { repeat: 8, strength: 0.5 });
  // (rubber, and the rubber where a hand has held it for years: paler, duller)
  const rubber = grain(new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.92, metalness: 0 }), 'plaster', { repeat: 8, strength: 0.6 });
  const worn = grain(new THREE.MeshStandardMaterial({ color: 0x3a3936, roughness: 0.8, metalness: 0.05 }), 'plaster', { repeat: 6, strength: 0.75 });
  const mats = { frame: frameMat, black, red, chrome, rubber, worn };
  // (their lit buttons a glow, not white squares the bloom spreads over the panel)
  const panelMats = [0, 1].map((k) => consoleMat(consoleMaps({ w: 512, h: 320, seed: 60 + k, base: '#2a2b2e', lit: 0.28 }), { glow: 1.05 }));
  // what stands still is built here and merged into one draw a material at the end (bake, below)
  const still = new THREE.Group();
  inside.add(still);

  // ── the canopy: flat panes in a dark frame ──
  const S = { y: 0.82, zb: 0.6, zf: -0.42, xb: 0.37, xf: 0.32 }; // the sill
  const T = { y: 1.26, zf: -0.16, xf: 0.19, yb: 1.33, zb: 0.6, xb: 0.24 }; // the top edges
  const sillF = (sx) => [sx * S.xf, S.y, S.zf];
  const sillB = (sx) => [sx * S.xb, S.y, S.zb];
  const topF = (sx) => [sx * T.xf, T.y, T.zf];
  const topB = (sx) => [sx * T.xb, T.yb, T.zb];
  const mid = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  // behind you: the fuselage running back, the canopy's back panes and the droid's socket (./xwingDroid.js)
  const rear = rearDeck(mats, { sill: sillB, top: topB });
  const bars = [rear.frame];
  bars.push(bar(sillF(-1), sillF(1), 0.05, 0.04)); // the windscreen's foot
  bars.push(bar(topF(-1), topF(1), 0.036, 0.03));
  for (const sx of [-1, 1]) {
    bars.push(bar(sillF(sx), topF(sx), 0.032, 0.03)); // the windscreen's sides
    bars.push(bar(topF(sx), topB(sx), 0.03, 0.03)); // along the top
    bars.push(bar(sillF(sx), sillB(sx), 0.05, 0.05)); // the sills
    const k = 0.42;
    bars.push(bar(mid(sillF(sx), sillB(sx), k), mid(topF(sx), topB(sx), k), 0.028, 0.026)); // the side panes' divider
  }
  still.add(new THREE.Mesh(unify(bars), frameMat));
  const glassM = glassMat({ opacity: 0.045, rim: 0.3, smudge: 0.5, seed: 4 });
  const panes = [quad(sillF(-1), sillF(1), topF(1), topF(-1)), quad(topF(-1), topF(1), topB(1), topB(-1))];
  for (const sx of [-1, 1]) panes.push(quad(sillF(sx), sillB(sx), topB(sx), topF(sx)));
  panes.push(rear.glass);
  const glass = new THREE.Mesh(unify(panes), glassM);
  glass.renderOrder = 10;
  inside.add(glass);
  // bolts on a pitch: along the sills' tops and up the windscreen's sides, facing in
  const bolts = [];
  const along = (a, b, step, lift, n) => {
    const A = new THREE.Vector3(...a);
    const B = new THREE.Vector3(...b);
    const k = Math.max(1, Math.round(A.distanceTo(B) / step));
    for (let i = 1; i < k; i++) bolts.push({ at: A.clone().lerp(B, i / k).add(lift), n });
  };
  for (const sx of [-1, 1]) {
    along(sillF(sx), sillB(sx), 0.1, new THREE.Vector3(-sx * 0.012, 0.026, 0), new THREE.Vector3(-sx * 0.2, 1, 0));
    along(sillF(sx), topF(sx), 0.1, new THREE.Vector3(-sx * 0.004, 0, 0.016), new THREE.Vector3(-sx * 0.3, 0, 1));
  }
  along(sillF(-1), sillF(1), 0.09, new THREE.Vector3(0, 0.022, 0.012), new THREE.Vector3(0, 0.6, 1));

  // the tub: walls to the sills, a bulkhead behind the seat, inset plates on
  // both with bevelled seams; knobs along each side console, its switches in
  // their guards (./xwingDetail.js) and conduit clamped down each wall (../greebles.js)
  const knobSpots = [];
  const tub = [];
  const consoles = [];
  const conduits = [];
  // two real switch panels on a side console (`con`, a plane 0.6 × 0.16 m in its own x and y, facing +z), each turned
  // to run along it, scaled to its depth (CONSOLE_PANEL) and stood on its face; one load, a copy a panel
  const panelLoad = loadPart('switches', level?.id ?? 'high').catch(() => null);
  const fitPanels = (con, sx) =>
    panelLoad.then((real) => {
      if (!real) return;
      for (const x of CONSOLE_PANEL.at[sx]) {
        const p = real.clone();
        p.rotation.z = Math.PI / 2;
        const box = new THREE.Box3().setFromObject(p);
        const k = CONSOLE_PANEL.deep / (box.max.y - box.min.y);
        p.scale.setScalar(k);
        box.setFromObject(p);
        p.position.set(x - (box.min.x + box.max.x) / 2, -(box.min.y + box.max.y) / 2, -box.min.z);
        // (placed on the console, then carried into `inside` where it stands: what is added to `still` once the
        // cockpit is built is never drawn)
        con.add(p);
        con.updateMatrixWorld(true);
        inside.attach(p);
      }
    });
  for (const sx of [-1, 1]) {
    tub.push(new THREE.PlaneGeometry(1.1, 0.82).rotateY((-sx * Math.PI) / 2).translate(sx * 0.4, 0.41, 0.08));
    // its plates under the conduit, proud of the wall by their bevel
    for (const [z, w] of [
      [0.42, 0.22],
      [0.14, 0.28],
      [-0.16, 0.24],
    ])
      tub.push(roundedBox(w, 0.27, 0.012, 0.004, 1).rotateY((-sx * Math.PI) / 2).translate(sx * 0.396, 0.27, z));
    // the side consoles, sloping in under the sills
    const con = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.16), panelMats[0]);
    con.position.set(sx * 0.34, 0.74, 0.02);
    con.rotation.order = 'YXZ';
    con.rotation.y = -sx * Math.PI / 2;
    con.rotation.x = -0.9;
    still.add(con);
    con.updateMatrixWorld(true);
    consoles.push(con);
    // (on it, two real switch panels once they have come: the Apollo command module's, ../parts.js; laid on its face
    // along its length, as deep as it is, their guarded toggles standing off it)
    fitPanels(con, sx);
    const out = new THREE.Vector3(0, 0, 1).transformDirection(con.matrixWorld);
    for (let i = 0; i < 6; i++) knobSpots.push({ at: new THREE.Vector3(-0.27 + i * 0.03 + (sx > 0 ? 0.36 : 0), 0.05, 0.001).applyMatrix4(con.matrixWorld), n: out, spin: i * 1.9 + sx });
    for (const u of [-0.29, 0.29]) for (const v of [-0.07, 0.07]) bolts.push({ at: new THREE.Vector3(u, v, 0.001).applyMatrix4(con.matrixWorld), n: out });
    const wallRun = [0.58, 0.3, 0.0, -0.22].map((z, i) => [sx * 0.385, 0.5 - i * 0.02, z]);
    conduits.push(conduit(wallRun, hullGrey, { count: 3, radius: 0.007, gap: 0.019, clampMat: black, every: 0.24, seed: sx > 0 ? 5 : 8 }));
  }
  tub.push(new THREE.PlaneGeometry(0.8, 0.82).rotateY(Math.PI).translate(0, 0.41, 0.62));
  for (const sx of [-1, 1]) tub.push(roundedBox(0.3, 0.34, 0.012, 0.004, 1).translate(sx * 0.18, 0.3, 0.614));
  still.add(new THREE.Mesh(unify(tub), hullGrey));
  inside.add(mergeConduits(conduits));
  inside.add(knobs(knobSpots, black, { radius: 0.008, height: 0.01 }));
  const blacks = [new THREE.PlaneGeometry(0.8, 1.6).rotateX(-Math.PI / 2).translate(0, 0.05, 0.1), footwell()];

  // ── the instrument panel, under the windscreen ──
  const panelGeo = quad([-0.3, 0.64, -0.24], [0.3, 0.64, -0.24], [0.33, 0.86, -0.42], [-0.33, 0.86, -0.42]);
  const panel = new THREE.Mesh(panelGeo, panelMats[1]);
  panel.material.side = THREE.DoubleSide;
  still.add(panel);
  const cowl = new THREE.Mesh(roundedBox(0.68, 0.025, 0.07, 0.01), frameMat);
  cowl.position.set(0, 0.875, -0.43);
  still.add(cowl);

  // its displays: one canvas for the three, in bezels behind glass
  const panelN = new THREE.Vector3(0, 0.63, 0.78).normalize();
  const onPanel = (u, v) => new THREE.Vector3(u, 0.86 - 0.22 * v, -0.42 + 0.18 * v);
  const panelQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), panelN.clone().negate(), new THREE.Vector3(0, 1, 0)));
  const sensor = (g, w, h, t) => {
    g.fillStyle = '#04110a';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,255,160,0.45)';
    g.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      g.beginPath();
      g.moveTo(0, (i * h) / 6);
      g.lineTo(w, (i * h) / 6);
      g.stroke();
    }
    g.strokeStyle = '#7dffa8';
    g.lineWidth = 2;
    g.beginPath();
    for (let x = 0; x <= w; x += 3) {
      const y = h * 0.55 + Math.sin(x * 0.05 + t * 3) * h * 0.2 * Math.sin(t * 0.7 + x * 0.01);
      if (x) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.stroke();
  };
  const trench = (g, w, h, t) => {
    g.fillStyle = '#120700';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,170,60,0.9)';
    g.lineWidth = 1.4;
    const vx = w / 2;
    const vy = h * 0.42;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(vx + s * w * 0.06, vy);
      g.lineTo(vx + s * w * 0.5, h);
      g.moveTo(vx + s * w * 0.06, vy);
      g.lineTo(vx + s * w * 0.06, vy - h * 0.25);
      g.stroke();
    }
    for (let k = 0; k < 7; k++) {
      const f = ((k + ((t * 1.2) % 1)) / 7) ** 2;
      const x = w * 0.06 + (w * 0.44) * f;
      const y = vy + (h - vy) * f;
      g.beginPath();
      g.moveTo(vx - x, y);
      g.lineTo(vx - x, y - (h * 0.25 + (h - vy) * 0.6 * f) * 0.4);
      g.moveTo(vx + x, y);
      g.lineTo(vx + x, y - (h * 0.25 + (h - vy) * 0.6 * f) * 0.4);
      g.stroke();
    }
    g.fillStyle = '#ffb347';
    g.font = `${Math.round(h * 0.12)}px monospace`;
    g.fillText(`${String(Math.max(0, 9999 - Math.floor(t * 211) % 9999)).padStart(4, '0')}`, 6, h * 0.15);
  };
  const radar = (g, w, h, t) => {
    g.fillStyle = '#060a10';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(140,200,255,0.5)';
    for (let i = 1; i <= 3; i++) {
      g.beginPath();
      g.arc(w / 2, h / 2, (i * w) / 7, 0, Math.PI * 2);
      g.stroke();
    }
    g.fillStyle = '#ff6a5a';
    g.beginPath();
    g.arc(w / 2 + Math.cos(t * 0.6) * w * 0.25, h / 2 + Math.sin(t * 0.6) * h * 0.2, 3, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#9fd8ff';
    for (const [a, d] of [
      [2.2, 0.3],
      [0.9, 0.35],
    ]) {
      g.beginPath();
      g.arc(w / 2 + Math.cos(a) * w * d, h / 2 + Math.sin(a) * h * d, 2.5, 0, Math.PI * 2);
      g.fill();
    }
  };
  const cells = [
    { draw: sensor, w: 0.13, h: 0.095, u: -0.17, v: 0.5 },
    { draw: trench, w: 0.14, h: 0.1, u: 0.0, v: 0.42 },
    { draw: radar, w: 0.1, h: 0.095, u: 0.17, v: 0.5 },
  ];
  const places = cells.map((c) => ({ at: onPanel(c.u, c.v).addScaledVector(panelN, 0.014), quat: panelQ, w: c.w, h: c.h }));
  const atlas = screenAtlas(cells, { px: level?.id === 'high' || level?.id === 'ultra' ? 768 : 512, fps: 20 });
  inside.add(atlas.mesh(places));
  inside.add(sheen(places));
  blacks.push(bezels(places));
  for (const p of places)
    for (const [dx, dy] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      bolts.push({ at: p.at.clone().add(new THREE.Vector3((dx * (p.w + 0.011)) / 2, 0, 0).applyQuaternion(panelQ)).add(new THREE.Vector3(0, (dy * (p.h + 0.011)) / 2, 0.019).applyQuaternion(panelQ)), n: panelN });
  const screens = [atlas];
  // rows of little lights along the panel's top
  const spots = [];
  for (let i = 0; i < 22; i++) {
    const p = onPanel(-0.28 + (i / 21) * 0.56, 0.1 + (i % 2) * 0.05).addScaledVector(panelN, 0.004);
    spots.push([p.x, p.y, p.z]);
  }
  const lights = blinkers(spots, { size: 0.004, normal: [0, 0.6, 0.8], seed: 9 });
  inside.add(lights.mesh);

  // the stick, between your knees (./xwingDetail.js): over with the turn and
  // the roll, back as the nose comes up, your right hand round its grip
  const stickP = stickParts(mats);
  const stick = stickP.pivot;
  stick.position.set(0, 0.34, -0.08);
  stick.rotation.x = 0.15;
  inside.add(stick);
  blacks.push(stickP.base.translate(0, 0.34, -0.08));
  // the throttle, on the left console: push it to go
  const thrP = throttleParts(mats);
  thrP.group.position.set(-0.27, 0.722, -0.07);
  thrP.group.rotation.z = -0.12;
  inside.add(thrP.group);
  const throttle = thrP.lever;
  throttle.rotation.x = 0.5;
  const tHit = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.2), new THREE.MeshBasicMaterial({ visible: false }));
  tHit.position.set(-0.27, 0.78, -0.07);
  inside.add(tHit);
  const tGlow = new THREE.Mesh(new THREE.RingGeometry(0.046, 0.05, 32), new THREE.MeshBasicMaterial({ color: '#ffb35c', toneMapped: false, transparent: true, opacity: 0.4, side: THREE.DoubleSide }));
  tGlow.rotation.x = -Math.PI / 2;
  tGlow.scale.set(1, 2.3, 1);
  tGlow.position.set(-0.27, 0.744, -0.07);
  inside.add(tGlow);
  inside.updateMatrixWorld(true);
  // the consoles' switches, in their guards, clear of the throttle, a placard under each row
  const sw = switches(consoles, mats, { avoid: thrP.group.getWorldPosition(new THREE.Vector3()) });
  inside.add(sw.group);
  inside.add(labels(sw.labelAt));

  // the targeting computer, folded up overhead on its arm
  const tc = new THREE.Group();
  const tcBox = new THREE.Mesh(roundedBox(0.17, 0.1, 0.06, 0.012), black);
  const tcScreen = screen(0.13, 0.07, (g, w, h, t) => {
    trench(g, w, h, t);
    crtFinish(g, w, h);
  }, { px: level?.id === 'high' || level?.id === 'ultra' ? 384 : 192, fps: 15, glow: 1.4 });
  tcScreen.mesh.position.set(0, 0, 0.0315);
  tcBox.add(tcScreen.mesh);
  screens.push(tcScreen);
  tc.add(tcBox);
  // its hood over the screen, a grip each side and the hinge's knuckle
  const tcHood = new THREE.Mesh(
    unify([
      roundedBox(0.17, 0.012, 0.03, 0.004, 1).translate(0, 0.056, 0.035),
      roundedBox(0.17, 0.012, 0.03, 0.004, 1).translate(0, -0.046, 0.035),
      roundedBox(0.012, 0.1, 0.03, 0.004, 1).translate(-0.085, 0, 0.035),
      roundedBox(0.012, 0.1, 0.03, 0.004, 1).translate(0.085, 0, 0.035),
      tubeAlong([[-0.095, -0.03, 0], [-0.115, 0, 0.005], [-0.095, 0.03, 0]], 0.006, { segs: 10, radial: 6 }),
      tubeAlong([[0.095, -0.03, 0], [0.115, 0, 0.005], [0.095, 0.03, 0]], 0.006, { segs: 10, radial: 6 }),
    ]),
    black,
  );
  tc.add(tcHood);
  const tcArm = new THREE.Mesh(
    unify([tubeAlong([[0, 0.05, -0.04], [0, 0.12, -0.08], [0, 0.16, -0.06]], 0.01, { segs: 8, radial: 8 }), new THREE.CylinderGeometry(0.016, 0.016, 0.05, 12).rotateZ(Math.PI / 2).translate(0, 0.16, -0.06)]),
    frameMat,
  );
  tc.add(tcArm);
  tc.scale.setScalar(0.85);
  tc.position.set(0, T.y - 0.07, T.zf + 0.2);
  tc.rotation.x = -1.15;
  still.add(tc);

  // the seat, its harness (./xwingSeat.js) and its rails
  const seatP = seatParts(mats, level?.id);
  inside.add(seatP.group);
  // the ship's droid, in its socket behind you, seen when you look round
  // (the game's astromech; the site's r2d2.glb where his file won't come)
  const astro = droid(mats, { model: loadGLTF(GAME_ARTOO).catch(() => loadGLTF(ARTOO)) });
  inside.add(astro.group);
  blacks.push(rear.socket);
  still.add(new THREE.Mesh(unify(blacks), black));
  const boltMesh = rivets(bolts, frameMat, { radius: 0.0045 });
  inside.add(boltMesh);

  // ── the ship around you: the nose ahead, the upper wings behind ──
  // (open at its back: your legs go in under the panel, ./xwingDetail.js's footwell)
  const noseGeo = taper([0.4, 0.8, 0.15], [0.13, 0.44, 0.18], -0.45, -5.2);
  const backFace = noseGeo.groups.find((g) => g.materialIndex === 5);
  noseGeo.setIndex(Array.from(noseGeo.index.array).filter((_, i) => i < backFace.start || i >= backFace.start + backFace.count));
  noseGeo.clearGroups();
  still.add(new THREE.Mesh(unify([noseGeo, rear.hull]), hullWhite));
  // the nose's tip, and the raised strip down its middle with its vents ahead of the glass
  const tip = taper([0.13, 0.44, 0.18], [0.07, 0.36, 0.24], -5.2, -5.7);
  const ridge = [];
  for (let i = 0; i < 6; i++) {
    const z = -0.7 - i * 0.62;
    const k = (-z - 0.45) / 4.75;
    const y = 0.8 + (0.44 - 0.8) * k;
    ridge.push(roundedBox(0.09, 0.02, 0.4, 0.006, 1).rotateX(-Math.atan2(0.36, 4.75)).translate(0, y + 0.006, z - 0.2));
  }
  for (const sx of [-1, 1]) ridge.push(roundedBox(0.1, 0.03, 0.12, 0.008, 1).translate(sx * 0.2, 0.81, -0.58));
  still.add(new THREE.Mesh(unify([tip, ...ridge]), hullGrey));
  // Red Five's markings on the nose
  const marks = [];
  for (const z of [-3.2, -3.55]) {
    const k = (-z - 0.45) / 4.75;
    const w = 0.4 + (0.13 - 0.4) * k;
    const y = 0.8 + (0.44 - 0.8) * k;
    marks.push(new THREE.PlaneGeometry(w * 1.9, 0.18).rotateX(-Math.PI / 2 - Math.atan2(0.36, 4.75)).translate(0, y + 0.006, z));
  }
  still.add(new THREE.Mesh(unify(marks), red));
  // the upper wings, with their engines and cannons, and their stripes: each
  // a draw a material (they turn as the S-foils close)
  const wings = [];
  const ROOT = [0.42, 0.62, 1.0];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * ROOT[0], ROOT[1], ROOT[2]);
    const wingGeo = new THREE.BoxGeometry(5.2, 0.06, 1.7, 8, 1, 1);
    const wp = wingGeo.attributes.position;
    for (let i = 0; i < wp.count; i++) {
      const f = wp.getX(i) / 5.2 + 0.5; // root 0 → tip 1
      wp.setZ(i, wp.getZ(i) * (1 - 0.45 * f) - 0.35 * f);
    }
    wingGeo.computeVertexNormals();
    wingGeo.translate(sx * 2.6, 0, 0);
    pivot.add(new THREE.Mesh(wingGeo, hullWhite));
    pivot.add(new THREE.Mesh(unify([3.4, 4.1].map((off) => new THREE.BoxGeometry(0.38, 0.065, 1.02).translate(sx * off, 0.002, -0.3))), red));
    const ex = sx * 0.45;
    // the engine: its cowl, the rings round it, the nozzle's cone at the back; the cannon and its flash rings
    const grey = [
      new THREE.CylinderGeometry(0.3, 0.3, 2.3, 20).rotateX(Math.PI / 2).translate(ex, 0.25, 0.6),
      ...[-0.25, 0.4, 1.2].map((z) => new THREE.TorusGeometry(0.305, 0.018, 4, 20).translate(ex, 0.25, z)),
      new THREE.CylinderGeometry(0.24, 0.29, 0.3, 24, 1, true).rotateX(Math.PI / 2).translate(ex, 0.25, 1.9),
      new THREE.CylinderGeometry(0.045, 0.06, 4.0, 12).rotateX(Math.PI / 2).translate(sx * 5.25, 0.02, -1.2),
      ...[-2.75, -2.9, -3.05].map((z) => new THREE.CylinderGeometry(0.075, 0.075, 0.06, 12).rotateX(Math.PI / 2).translate(sx * 5.25, 0.02, z)),
    ];
    pivot.add(new THREE.Mesh(unify(grey), hullGrey));
    const dark = [
      new THREE.TorusGeometry(0.27, 0.04, 6, 20).translate(ex, 0.25, -0.55),
      // the intake's fan, its hub and blades
      new THREE.CircleGeometry(0.25, 24).translate(ex, 0.25, -0.48),
      new THREE.CylinderGeometry(0.07, 0.09, 0.08, 16).rotateX(Math.PI / 2).translate(ex, 0.25, -0.5),
      new THREE.CylinderGeometry(0.2, 0.2, 0.02, 24).rotateX(Math.PI / 2).translate(ex, 0.25, 2.04),
      new THREE.CylinderGeometry(0.07, 0.07, 0.3, 12).rotateX(Math.PI / 2).translate(sx * 5.25, 0.02, -3.2),
    ];
    pivot.add(new THREE.Mesh(unify(dark), black));
    pivot.rotation.z = sx * 0.24; // the S-foils open, in attack position
    inside.add(pivot);
    wings.push({ pivot, sx });
  }
  const baked = bake(still);
  const frame = baked.get(frameMat);

  // ── light: Yavin's orange bounce (fades out into hyperspace) and a hard white sun ──
  const yavinBounce = new THREE.PointLight(0xd8884c, 0.85, 8, 1.5);
  yavinBounce.position.set(-0.9, 0.3, -1.0);
  inside.add(yavinBounce);
  const sun = new THREE.DirectionalLight(0xfff4e8, 2.6);
  sun.position.set(3, 4, -2);
  sun.target.position.set(0, 0.8, -0.5);
  inside.add(sun, sun.target);
  if (rich) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    sun.castShadow = true;
    // (the level's map, ./levels.js; softened over the same width at any size)
    const map = level?.shadows || 1024;
    sun.shadow.mapSize.set(map, map);
    sun.shadow.radius = shadowRadius(level);
    Object.assign(sun.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5, near: 0.5, far: 9 });
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.02;
    frame.castShadow = true;
    inside.traverse((o) => {
      if (o.isMesh && o !== glass) o.receiveShadow = true;
    });
  }
  const panelGlow = new THREE.PointLight(0xffc98a, 0.5, 1.4, 1.6);
  panelGlow.position.set(0, 0.86, -0.25);
  inside.add(panelGlow);
  const jump = new THREE.DirectionalLight(0x3b88ff, 0);
  jump.position.set(0, 1.6, -3.0);
  jump.target.position.set(0, 0.78, 0.15);
  inside.add(jump, jump.target);
  if (rich) {
    jump.castShadow = true;
    const jMap = Math.min(1024, level?.shadows || 1024);
    jump.shadow.mapSize.set(jMap, jMap);
    jump.shadow.radius = shadowRadius(level);
    Object.assign(jump.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5, near: 0.5, far: 9 });
    jump.shadow.bias = -0.0008;
    jump.shadow.normalBias = 0.02;
  }
  const jumpBounce = new THREE.PointLight(0x3b88ff, 0, 10, 1.4);
  jumpBounce.position.set(0, 1.15, -1.6);
  inside.add(jumpBounce);

  // ── outside: Yavin, the Death Star beyond it, Red Squadron ──
  const space = sky({ seed: 23, nebula: ['#1d2c55', '#3a2350'], band: [-0.4, 1, 0.3], count: Math.round(5200 * (level?.stars ?? 1)) });
  outside.add(space.group);
  const small = coarse || Math.min(window.innerWidth, window.innerHeight) < 600;
  // (decoded off the main thread, and shared with the universe map's planets)
  const load = (n) => loadTexture(`/textures/universe/${n}${small && n !== 'starwars-glow' ? '-sm' : ''}.webp`, { color: true }).catch(() => null);
  // Yavin Prime, the gas giant: painted here (it borrowed the music planet's
  // map, which since 2026-10-23 is that world's own, purple with a flower)
  const yavinTex = gasGiantMap(small ? { w: 512, h: 256 } : { w: 1024, h: 512 });
  const [dsTex, dsGlow] = await Promise.all([load('starwars'), load('starwars-glow')]);
  // (a gas giant: its edge darkened by deep air, its air marched through: ../planetAir.js)
  const yavin = planet({ map: yavinTex, radius: 1100, sun: [0.8, 0.5, 0.3], atmosphere: '#ffc890', dusk: '#d0582a', strength: 0.75, fall: 6, light: 1.05, tint: 0xfff1e2, limb: 0.45, thick: 0.035, steps: rich ? 8 : 4 });
  yavin.group.position.set(-700, -1150, -2100);
  yavin.body.rotation.set(0.25, 0.4, -0.18);
  outside.add(yavin.group);
  // Yavin 4, the moon the Rebels’ base is on: jungle under cloud, lit from
  // the same sun (its lights left out: Yavin’s already light the scene)
  const moon = planet({ radius: 40, sun: [0.8, 0.5, 0.3], ground: ['#24401f', '#5c6c3a'], atmosphere: '#9ab8ff', strength: 0.8, fall: 5, clouds: 0.5, steps: 4, lights: false });
  moon.group.position.set(-380, 180, -1650);
  moon.body.rotation.set(0.2, 1.1, 0.1);
  outside.add(moon.group);
  const ds = new THREE.Mesh(
    new THREE.SphereGeometry(60, 64, 40),
    new THREE.MeshStandardMaterial({ map: dsTex, color: dsTex ? 0xffffff : 0x8a8f96, emissive: 0xffffff, emissiveMap: dsGlow, emissiveIntensity: dsGlow ? 0.8 : 0, roughness: 0.8, metalness: 0.2 }),
  );
  ds.position.set(520, 260, -1500);
  ds.rotation.y = 0.9;
  outside.add(ds);
  const dsLight = new THREE.DirectionalLight(0xffffff, 2);
  dsLight.position.set(1000, 500, -1000);
  dsLight.target = ds;
  outside.add(dsLight);
  // (faded as the jump takes them, not gone in a frame)
  const dimWorld = dimmer(yavin.group, moon.group, ds, dsLight);
  const mates = [
    { at: new THREE.Vector3(-14, 2.5, -26), roll: 0.12 },
    { at: new THREE.Vector3(19, -4, -44), roll: -0.18 },
  ].map((m) => {
    const g = wingmate({ hull: new THREE.MeshStandardMaterial({ color: 0xd8d6cf, roughness: 0.6, metalness: 0.2 }), red });
    g.position.copy(m.at);
    g.rotation.z = m.roll;
    outside.add(g);
    return { g, ...m, phase: r() * 6 };
  });
  // (their engines' glow, as big on the screen as a sprite of 1.6 m was)
  const burnAt = new Float32Array(mates.length * ENGINES.length * 3);
  const burnGeo = new THREE.BufferGeometry();
  burnGeo.setAttribute('position', new THREE.BufferAttribute(burnAt, 3));
  const burn = new THREE.Points(burnGeo, new THREE.PointsMaterial({ map: glowTexture(), color: '#ff8a6a', size: 2.9, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  burn.frustumCulled = false;
  outside.add(burn);
  const burnV = new THREE.Vector3();
  outside.add(new THREE.AmbientLight(0x8090b0, 0.25));
  const mateSun = new THREE.DirectionalLight(0xfff4e8, 2.2);
  mateSun.position.set(3, 4, -2);
  outside.add(mateSun);
  // the hard white sun that lights you, off to the right: seen when you
  // look round at it, and the lens's glare (scene.js) when you do (lower
  // than the light's own way, which is past where the view turns)
  const sunDisc = glowSprite('#fff6ea', 170, 1);
  sunDisc.position.set(3, 1.8, -2.4).normalize().multiplyScalar(1500);
  const sunHalo = glowSprite('#ffe6c4', 440, SUN_HALO); // (was 760 at 0.16: a lens's light, small and faint)
  sunHalo.position.copy(sunDisc.position);
  outside.add(sunDisc, sunHalo);
  const glare = { at: sunDisc.position, color: '#fff6ea', k: 1, size: 0.012 };
  const hyper = hyperspace({ count: level?.streaks ?? (rich ? 2200 : 1300), seed: 31, level: level?.id, srgb: !rich });
  outside.add(hyper.group);

  // you, sat; the seat under your hips wherever the clip put them (a
  // hand's width either way at most), the harness on your bones, or else
  // lying loose on the empty seat
  const pilot = await pilotLoad;
  let straps = null;
  if (pilot) {
    inside.add(pilot.group);
    const hipsAt = pilot.bones.Hips?.getWorldPosition(new THREE.Vector3());
    if (hipsAt) seatP.group.position.set(0, clamp(hipsAt.y - HIPS[1], -0.06, 0.06), clamp(hipsAt.z - HIPS[2], -0.06, 0.06));
    straps = harness(pilot.bones, mats);
    if (rich) {
      pilot.group.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.receiveShadow = !/hair|fur/i.test(o.material?.name ?? o.name);
      });
    }
  }
  if (!straps) for (const m of looseHarness(mats)) seatP.group.add(m);
  // each hand's hold, in the cockpit's space, where the stick and the throttle are this frame
  const holdR = { at: new THREE.Vector3(), w: 1, grip: { axis: new THREE.Vector3(), back: new THREE.Vector3(), curl: 0 } };
  const holdL = { at: new THREE.Vector3(), w: 1, grip: { axis: new THREE.Vector3(), back: new THREE.Vector3(), curl: 0 } };
  const hold = (h, part, g) => {
    part.updateWorldMatrix(true, false);
    h.at.copy(g.at).applyMatrix4(part.matrixWorld);
    h.grip.axis.copy(g.axis).transformDirection(part.matrixWorld);
    h.grip.back.copy(g.back).transformDirection(part.matrixWorld);
  };
  // the feet on the pedals: the ankle over each plate's heel, the toes up it
  const toe = new THREE.Vector3(0, 0.582, -0.813);
  const feet = { left: { at: new THREE.Vector3(-0.15, 0.133, -0.395), w: 1, toe }, right: { at: new THREE.Vector3(0.15, 0.133, -0.395), w: 1, toe } };
  // looking round and back: the head goes with the look, past the headrest
  // (the eyes over to that side, up and forward), so the droid's in view
  const lean = new THREE.Vector3();
  let squeeze = 0;

  let foil = 0;
  const jumpColor = new THREE.Color();
  const jumpBase = new THREE.Color(0x3b88ff);
  const jumpSnap = new THREE.Color(0x74b8ff);
  const glassLight = new THREE.Color();
  const blue = new THREE.Color(0.55, 0.75, 1.3);

  return {
    inside,
    outside,
    // the cabin rig's handles (cockpit/rigLights.js's bindRig): the flight turns and colours these
    rig: { key: sun, practicals: [panelGlow] },
    eye: EYE,
    rest: [0, -0.14],
    range: [2.9, 0.45],
    hfov: 90,
    vmin: 58,
    vmax: 98,
    envIntensity: 0.55,
    flash: '#eef5ff',
    rumble: 0.9,
    glare,
    triggers: [tHit, throttle, stick],
    // (out of the pilot's eyes where they're sat, or the seat's eye; either leaning to look behind: scene.js)
    eyeAt: (out) => (pilot ? pilot.eyeAt(out) : out.set(...EYE)).add(lean),
    resize(w, h, px) {
      hyper.resize(w, h, px);
      space.set({ px });
    },
    launch() {},
    update(dt, t, { launching, t: lt, throttle: thr, fly = null, look = null }) {
      // (screens stay live and surge during hyperspace spool and jump)
      const screenT = launching ? t * (1 + thr * 1.8) : t;
      for (const s of screens) s.tick(screenT);
      lights.tick(t);
      yavin.spin(dt);
      moon.spin(dt);
      ds.rotation.y += dt * 0.01;
      astro.update(dt, t, reduced);
      // the S-foils close for the jump, and the throttle goes forward
      foil += ((launching ? 1 : 0) - foil) * Math.min(1, dt * 3.5);
      for (const w of wings) w.pivot.rotation.z = w.sx * 0.24 * (1 - foil);
      const ease = 1 - Math.exp(-dt * 14);
      const push = launching ? smooth(lt / 300) : fly ? 0.55 * Math.max(0, fly.throttle) + 0.35 * fly.boost : 0;
      throttle.rotation.x += (0.5 - push - throttle.rotation.x) * ease;
      // (flown from the seat, the map's: the stick over with the turn and the roll,
      // and back as the nose comes up; a hand's small corrections when still)
      const life = reduced ? 0 : 1;
      const sx = 0.15 + (fly ? fly.climb * 0.2 : 0) + life * 0.01 * Math.sin(t * 0.9);
      const sz = (fly ? -clamp(fly.turn * 0.6 + fly.roll * 0.6, -1, 1) * 0.26 : 0) + life * 0.008 * Math.sin(t * 0.63 + 1);
      stick.rotation.x += (sx - stick.rotation.x) * ease;
      stick.rotation.z += (sz - stick.rotation.z) * ease;
      tGlow.material.opacity = launching ? Math.max(0, tGlow.material.opacity - dt * 3) : 0.2 + 0.15 * Math.sin(t * 2.4);
      // the head with the look: over to the side and forward as it turns past a quarter
      const yaw = look?.yaw ?? 0;
      const round = smooth((Math.abs(yaw) - 0.9) / 1.6);
      lean.set(-Math.sign(yaw) * 0.2 * round, 0.07 * round, -0.05 * round);
      // you: the right hand round the stick's grip, the left on the throttle's
      // bar, riding them as they move; a squeeze on the boost and the push
      if (pilot) {
        squeeze += ((reduced ? 0 : Math.max(fly?.boost ?? 0, launching ? smooth(lt / 300) : 0)) - squeeze) * Math.min(1, dt * 6);
        hold(holdR, stick, stickP.grip);
        hold(holdL, throttle, thrP.grip);
        holdR.grip.curl = 0.04 + 0.12 * squeeze;
        holdL.grip.curl = 0.04 + 0.1 * squeeze;
        pilot.set({ lean: 0, left: holdL, right: holdR, feet });
        pilot.update(dt);
      }
      // the wingmates bob along; in the launch they go first, streaking ahead
      for (const [i, m] of mates.entries()) {
        const away = launching ? Math.pow(clamp01((lt - 900) / 900), 3) : 0;
        m.g.position.set(m.at.x + Math.sin(t * 0.6 + m.phase) * 0.4, m.at.y + Math.sin(t * 0.9 + m.phase) * 0.3, m.at.z - away * 4000);
        m.g.scale.set(1, 1, 1 + away * 30);
        m.g.visible = away < 0.98;
        m.g.updateMatrix();
        ENGINES.forEach((e, k) => burnV.copy(e).applyMatrix4(m.g.matrix).toArray(burnAt, (i * ENGINES.length + k) * 3));
        if (!m.g.visible) for (let k = 0; k < ENGINES.length; k++) burnAt[(i * ENGINES.length + k) * 3 + 1] = -1e6;
      }
      burnGeo.attributes.position.needsUpdate = true;
      // the jump
      const tunnel = launching ? smooth((lt - SNAP) / 220) : 0;
      const snap = launching ? Math.max(0, 1 - Math.abs(lt - SNAP - 60) / 180) : 0;
      const pre = 1 - tunnel;
      hyper.update(dt, t, { throttle: launching ? thr : 0, tunnel, shown: 1 });
      space.set({ fade: 0.15 + 0.85 * pre });
      if (launching) dimWorld(pre);
      yavin.group.visible = moon.group.visible = ds.visible = pre > 0.01;
      sunDisc.material.opacity = glare.k = pre;
      sunHalo.material.opacity = SUN_HALO * pre;
      const k = hyper.light(jumpColor, { throttle: launching ? thr : 0, tunnel });
      const flicker = 0.84 + 0.16 * Math.sin(t * 11.3) * Math.cos(t * 6.7);
      jump.color.copy(jumpBase).lerp(jumpSnap, clamp01(snap * 0.9 + tunnel * 0.25));
      jump.intensity = (clamp01(k / 1.8) * 3.8 + snap * 1.1) * (k > 0 ? flicker : 1);
      jumpBounce.color.copy(jump.color);
      jumpBounce.intensity = jump.intensity * 0.55;
      sun.intensity = 2.6 * pre;
      yavinBounce.intensity = 0.85 * pre;
      panelGlow.intensity = 0.5 * (0.45 + 0.55 * pre);
      glassLight.setRGB(1, 0.95, 0.88).lerp(blue, clamp01(tunnel + thr * 0.3));
      glassM.userData.setLight?.(glassLight);
    },
    dispose() {
      hyper.dispose?.();
      pilot?.dispose();
      astro.dispose();
      atlas.dispose();
      burnGeo.dispose();
      renderer.shadowMap.enabled = false;
      for (const tx of [yavinTex, dsTex, dsGlow]) tx?.dispose();
    },
  };
}
