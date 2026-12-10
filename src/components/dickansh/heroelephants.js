// The temple elephants at the King's party, all drawn in code: grey
// and wrinkled, the domed brow of an Asian elephant, ears that flap, tusks
// banded in gold, a trunk of eight segments that hangs, swings, curls and
// lifts, painted with flowers down its front; on its face a nettipattam (the
// gold caparison of Thrissur Pooram, its bosses in relief, a crescent at its
// top); over its back a jhool of velvet, gold-embroidered, its hem fringed with
// tassels and set with mirrors; anklets of bells; marigolds round its neck and
// down its sides; a mahout on its neck, and behind him on a cushion a bearer
// with a muthukuda, the sequinned festival umbrella, turning over it, between
// two alavattam of peacock feathers. Each material is one instanced draw for
// the whole herd, every part in it (an elephant an instance, each vertex hung
// on the node of the rig it moves with, the nodes' matrices a small float
// picture the shader reads), so four elephants cost what one does.
//
// They walk in with the hero through his slow motion, up either side of the
// carpet at his pace (the legs read the ground walked: ./elephantplan.js, which
// says where they go and how their feet fall), peel off to their places at the
// head of the carpet as he goes up to his dais, and stand there through the
// party, swaying to the beat, ears out on every beat; on a drop each lifts its
// trunk and a fore foot in salute and sprays marigold petals from the trunk.
//
// buildElephants(scene, { detail, fx, heroZ, models }) → { group, update(dt, t, cue, beat), drawn, dispose }
//   (`models`: Meshy's elephant, ./herogen.js, in place of the one made in code once it's in;
//   feetOf(positions) finds its feet for its legs' swing, tested)
//   (`fx(spec)` is ./heroset.js's: it adds a spark system to its pool, ./herofx.js; `beat` is ./beatclock.js's clockAt, and may be missing)
// (Made of ./heroshapes.js's pieces, rods, tapering tubes and cloth; on low
// detail in about half the segments; the plain materials in a few draws on
// every tier, ./herokit.js's flatten().)

import * as THREE from 'three';
import { makeFx } from './herofx';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { packRows } from '../../lib/three/crowd';
import { flatten, shadeMesh } from './herokit';
import { loadModel } from './herogen';
import { along, drapeGeometry, drapeProfile, onCloth, painted, pieces, rod, taperTube } from './heroshapes';
import { LEG, LEGS, STRIDE, elephantAt, footAt, heroZ as HERO_Z, herd, legPose } from './elephantplan';

const TAU = Math.PI * 2;
// low detail: about half the segments in every piece (buildElephants sets it while the parts are made)
const LOD = { coarse: false };
const seg = (n) => (LOD.coarse ? Math.max(4, Math.round(n * 0.55)) : n);
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const UP = new THREE.Vector3(0, 1, 0);
const OUT = new THREE.Vector3(0, 0, 1);

// ---- the pictures ----
function pictures() {
  const rnd = (() => {
    let s = 7;
    return () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  })();
  const dot = (g, x, y, r, fill) => {
    g.fillStyle = fill;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  };
  return {
    // grey hide, mottled and creased
    skin: painted(256, 256, (g, w, h) => {
      g.fillStyle = '#6f6864';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) dot(g, rnd() * w, rnd() * h, 2 + rnd() * 9, `rgba(${rnd() < 0.5 ? '40,36,34' : '150,140,134'},0.12)`);
      g.strokeStyle = 'rgba(30,26,24,0.35)';
      for (let i = 0; i < 90; i++) {
        const x = rnd() * w;
        const y = rnd() * h;
        g.lineWidth = 0.8 + rnd();
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + 8, y + (rnd() - 0.5) * 6, x + 14 + rnd() * 14, y + (rnd() - 0.5) * 8);
        g.stroke();
      }
    }),
    // a trunk segment: rings of creases, a painted flower down its front with dots either side
    trunk: painted(128, 128, (g, w, h) => {
      g.fillStyle = '#6c6561';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(28,24,22,0.5)';
      for (let y = 6; y < h; y += 13) {
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(0, y);
        for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * 0.2 + y) * 2);
        g.stroke();
      }
      const cx = w / 2;
      const cy = h / 2;
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU;
        g.fillStyle = k % 2 ? '#fff4d6' : '#ffd23a';
        g.beginPath();
        g.ellipse(cx + Math.cos(a) * 15, cy + Math.sin(a) * 15, 13, 7, a, 0, TAU);
        g.fill();
      }
      dot(g, cx, cy, 9, '#d8102e');
      dot(g, cx, cy, 4, '#ffd23a');
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) dot(g, cx + s * (34 + k * 9), cy + (k - 1) * 18, 4, ['#ffffff', '#ff8a00', '#2fbf5a'][k]);
    }),
    // the ear: grey, freckled pink toward its rim, a border of painted dots
    ear: painted(256, 256, (g, w, h) => {
      g.fillStyle = '#6a6360';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 420; i++) {
        const x = rnd();
        const y = rnd();
        if (x + (1 - y) * 0.6 < 0.95 && rnd() < 0.8) continue;
        dot(g, x * w, y * h, 1.5 + rnd() * 3.5, `rgba(214,150,140,${0.4 + rnd() * 0.4})`);
      }
      for (let i = 0; i < 26; i++) dot(g, w * (0.12 + 0.03 * Math.sin(i)), h * (0.1 + i * 0.032), 4, i % 2 ? '#ffd23a' : '#ffffff');
    }),
    // the nettipattam: gold bosses in rows, a red border, gems down its middle
    netti: painted(256, 384, (g, w, h) => {
      const bg = g.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#f7cf5a');
      bg.addColorStop(1, '#b9831e');
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      for (let y = 18; y < h; y += 22)
        for (let x = 14 + ((y / 22) % 2) * 11; x < w; x += 22) {
          const r = g.createRadialGradient(x - 3, y - 3, 1, x, y, 10);
          r.addColorStop(0, '#fff6c8');
          r.addColorStop(0.5, '#e8b030');
          r.addColorStop(1, '#7a4a08');
          g.fillStyle = r;
          g.beginPath();
          g.arc(x, y, 9, 0, TAU);
          g.fill();
        }
      g.strokeStyle = '#b3122e';
      g.lineWidth = 16;
      g.strokeRect(8, 8, w - 16, h - 16);
      for (let k = 0; k < 6; k++) dot(g, w / 2, 70 + k * 50, 13, k % 2 ? '#1f8a4a' : '#d8102e');
    }),
    // gold embroidery on the jhool (it glows gold whatever the velvet's colour): its borders, mango buttis, dots
    jhool: painted(512, 256, (g, w, h) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffffff';
      for (const x of [0, w - 34]) g.fillRect(x, 0, 34, h);
      for (const y of [0, h - 16]) g.fillRect(0, y, w, 16);
      g.fillStyle = '#000';
      for (let y = 6; y < h; y += 14) for (const x of [10, w - 24]) g.fillRect(x, y, 14, 6);
      g.fillStyle = '#ffffff';
      for (let row = 0; row < 3; row++)
        for (let col = 0; col < 7; col++) {
          const x = 70 + col * 62 + (row % 2) * 31;
          const y = 52 + row * 76;
          // a mango (paisley): a teardrop with a curl
          g.beginPath();
          g.moveTo(x, y + 18);
          g.bezierCurveTo(x - 20, y + 10, x - 14, y - 22, x + 6, y - 20);
          g.bezierCurveTo(x + 2, y - 10, x + 16, y, x, y + 18);
          g.fill();
          dot(g, x + 30, y + 30, 4, '#ffffff');
        }
    }),
    // the umbrella's pattern, round it eight times: scallops and rings of dots
    umbrella: painted(512, 256, (g, w, h) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffffff';
      for (let k = 0; k < 8; k++) {
        const x = (k + 0.5) * (w / 8);
        g.beginPath();
        g.arc(x, h * 0.62, w / 18, 0, Math.PI);
        g.fill();
        for (let j = 0; j < 4; j++) dot(g, x, h * (0.12 + j * 0.1), 5 - j, '#ffffff');
      }
      g.fillRect(0, h * 0.86, w, h * 0.08);
    }),
    // a peacock-feather fan: eyes of the feathers in rings round its middle
    peacock: painted(256, 256, (g, w) => {
      g.fillStyle = '#0d3b2e';
      g.fillRect(0, 0, w, w);
      const c = w / 2;
      for (const [ring, n] of [[108, 22], [80, 16], [52, 10]])
        for (let k = 0; k < n; k++) {
          const a = (k / n) * TAU + ring;
          const x = c + Math.cos(a) * ring * 0.9;
          const y = c + Math.sin(a) * ring * 0.9;
          for (const [r, col] of [[17, '#2f8a3a'], [13, '#c8a04a'], [9, '#1aa6a0'], [6, '#1a2f8a'], [3, '#050a20']]) {
            g.fillStyle = col;
            g.beginPath();
            g.ellipse(x, y, r, r * 1.25, a + Math.PI / 2, 0, TAU);
            g.fill();
          }
        }
      dot(g, c, c, 18, '#e8b030');
    }),
  };
}

function materials(tex) {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  return {
    skin: std({ color: tex.skin ? 0xffffff : 0x6e6763, map: tex.skin, roughness: 0.92 }),
    trunk: std({ color: tex.trunk ? 0xffffff : 0x6c6561, map: tex.trunk, roughness: 0.9 }),
    ear: std({ color: tex.ear ? 0xffffff : 0x6a6360, map: tex.ear, roughness: 0.9, side: THREE.DoubleSide }),
    gold: std({ color: 0xffc94a, metalness: 0.9, roughness: 0.25, emissive: 0x6a3a00, emissiveIntensity: 0.55 }),
    netti: std({ color: tex.netti ? 0xffffff : 0xe0a83a, map: tex.netti, metalness: 0.75, roughness: 0.32, emissive: tex.netti ? 0xffffff : 0x3a2400, emissiveMap: tex.netti, emissiveIntensity: tex.netti ? 0.22 : 0.5, side: THREE.DoubleSide }),
    velvet: std({ color: 0xffffff, roughness: 0.85, emissive: tex.jhool ? 0xffb43a : 0x000000, emissiveMap: tex.jhool, emissiveIntensity: 0.85, side: THREE.DoubleSide }),
    fabric: std({ color: 0xffffff, roughness: 0.6, emissive: tex.umbrella ? 0xffd36a : 0x000000, emissiveMap: tex.umbrella, emissiveIntensity: 0.9, side: THREE.DoubleSide }),
    mirror: std({ color: 0xf4f6ff, metalness: 1, roughness: 0.06, emissive: 0x9aa8c0, emissiveIntensity: 0.5, side: THREE.DoubleSide }),
    tusk: std({ color: 0xf2e8d2, roughness: 0.35 }),
    dark: std({ color: 0x14100e, roughness: 0.4 }),
    marigold: std({ color: 0xff8a00, roughness: 0.75, emissive: 0x401800, emissiveIntensity: 0.6 }),
    yellow: std({ color: 0xffc21a, roughness: 0.75, emissive: 0x402a00, emissiveIntensity: 0.6 }),
    jasmine: std({ color: 0xf6f1e6, roughness: 0.7 }),
    man: std({ color: 0x7a4a2a, roughness: 0.7 }),
    cloth: std({ color: 0xf3eee2, roughness: 0.8 }),
    red: std({ color: 0xc81e2c, roughness: 0.7 }),
    peacock: std({ color: tex.peacock ? 0xffffff : 0x0f6a5a, map: tex.peacock, roughness: 0.6, side: THREE.DoubleSide }),
  };
}

// ---- the elephant, part by part (each part's own space; forward is +z) ----
const HEAD_AT = [0, 2.42, 1.45];
const TRUNK_AT = [0, -0.34, 0.84];
const EAR_AT = [0.6, 0.3, 0.16];
const UMBRELLA_AT = [0, 5.25, -0.12];
const TAIL_AT = [0, 2.28, -1.72];
const SEGS = 8;
const TAPER = 0.87;
const SEG_LEN = 1.85; // a segment's length, in its own radii
const TRUNK_R = 0.2;
const JHOOL = { rx: 1.0, ry: 1.02, y0: 2.1, arc: 1.66, hem: 1.18, flare: 0.08 };
const JHOOL_Z = [-1.05, 0.55];
// how the trunk hangs, and how it goes up in salute (each segment's bend about x; negative is forward)
const REST = [-0.32, 0.06, 0.08, 0.06, 0.04, 0, -0.12, -0.22];
const LIFTED = [-1.2, -0.8, -0.5, -0.35, -0.25, -0.2, -0.2, -0.2]; // (up past the brow, the tip curled back)

function bodyPart(M) {
  const P = pieces(LOD);
  const S = M.skin;
  P.add(S, 'sphere', { p: [0, 2.05, -0.05], s: [0.88, 0.92, 1.55] });
  P.add(S, 'sphere', { p: [0, 2.18, 0.8], s: [0.84, 0.95, 0.85] });
  P.add(S, 'sphere', { p: [0, 1.98, -0.95], s: [0.82, 0.86, 0.8] });
  P.add(S, 'sphere', { p: [0, 2.28, 1.32], s: [0.68, 0.78, 0.6] });
  P.add(S, 'sphere', { p: [0, 1.62, 0], s: [0.8, 0.62, 1.3] });
  // the jhool: velvet, gold edged, tasselled, set with mirrors, a garland swagged down each side
  const at = drapeProfile(JHOOL);
  const [z0, z1] = JHOOL_Z;
  P.add(M.velvet, drapeGeometry(at, z0, z1, seg(40), seg(8)));
  const edge = Array.from({ length: 41 }, (_, i) => {
    const p = at(i / 40);
    return [p.x + p.nx * 0.01, p.y + p.ny * 0.01];
  });
  for (const z of [z0, z1]) P.add(M.gold, taperTube(edge.map(([x, y]) => [x, y, z]), 0.032, 0.032, seg(60), seg(6)).geo);
  const hemX = JHOOL.rx * Math.sin(JHOOL.arc) + JHOOL.flare;
  for (const s of [-1, 1]) {
    rod(P, M.gold, [s * hemX, JHOOL.hem + 0.02, z0], [s * hemX, JHOOL.hem + 0.02, z1], 0.035);
    for (let z = z0 + 0.1; z < z1; z += 0.2) {
      P.add(M.gold, 'cone', { p: [s * hemX, JHOOL.hem - 0.1, z], r: [Math.PI, 0, 0], s: [0.035, 0.18, 0.035] });
      P.add(M.gold, 'ball', { p: [s * hemX, JHOOL.hem - 0.21, z], s: 0.03 });
    }
    for (const z of [z0, z1]) P.add(M.gold, 'ball', { p: [s * hemX, JHOOL.hem - 0.02, z], s: 0.07 });
  }
  for (let row = 0; row < 9; row++)
    for (let k = 0; k < 7; k++) {
      const s = 0.05 + row * 0.1125;
      if (row % 2 && k === 6) continue;
      onCloth(P, M.mirror, at, s, z0 + 0.14 + (k + (row % 2) * 0.5) * ((z1 - z0 - 0.28) / 6), 0.035);
    }
  for (let z = z0 + 0.06; z < z1; z += 0.11) for (const s of [0.015, 0.985]) onCloth(P, M.mirror, at, s, z, 0.025);
  for (const s of [-1, 1])
    for (let i = 0; i <= 16; i++) {
      const k = i / 16;
      const z = lerp(z1 - 0.1, z0 + 0.1, k);
      P.add(i % 2 ? M.yellow : M.marigold, 'ball', { p: [s * (hemX + 0.04), 2.02 - 0.42 * 4 * k * (1 - k), z], s: 0.065 });
    }
  // a girth band of gold under the belly, behind the fore legs
  P.add(M.gold, 'rope', { p: [0, 2.0, 0.42], s: [0.99, 1.03, 1.4] });
  // the marigolds round its neck, a loop of them hanging down its chest
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * TAU;
    P.add(i % 3 === 2 ? M.jasmine : i % 2 ? M.yellow : M.marigold, 'ball', { p: [0.74 * Math.sin(a), 2.28 + 0.82 * Math.cos(a), 1.56 + 0.22 * (1 - Math.cos(a)) / 2], s: 0.07 });
  }
  for (let i = 0; i <= 14; i++) {
    const k = i / 14;
    P.add(i % 2 ? M.yellow : M.marigold, 'ball', { p: [lerp(-0.45, 0.45, k), 1.58 - 0.5 * 4 * k * (1 - k), 1.78 - 0.1 * 4 * k * (1 - k)], s: 0.065 });
  }
  // the cushion behind the mahout, and the bearer on it with the umbrella's pole
  P.add(M.velvet, 'sphere', { p: [0, 3.17, -0.3], s: [0.5, 0.13, 0.48] });
  P.add(M.gold, 'rope', { p: [0, 3.2, -0.3], r: [Math.PI / 2, 0, 0], s: [0.5, 0.48, 1.6] });
  const man = (base, z, arms) => {
    rod(P, M.man, [0, base + 0.05, z - 0.02], [0, base + 0.57, z], 0.16);
    P.add(M.man, 'ball', { p: [0, base + 0.78, z + 0.02], s: 0.12 });
    P.add(M.red, 'sphere', { p: [0, base + 0.87, z + 0.01], s: [0.15, 0.09, 0.15] });
    P.add(M.cloth, 'sphere', { p: [0, base + 0.04, z], s: [0.22, 0.13, 0.2] });
    for (const [a, b] of arms) rod(P, M.man, a, b, 0.05);
  };
  // the mahout, astride its neck, his feet behind its ears, his goad in his hand
  man(3.08, 1.18, [[[0.19, 3.55, 1.18], [0.16, 3.32, 1.44]], [[-0.19, 3.55, 1.18], [-0.15, 3.36, 1.46]]]);
  P.add(M.red, 'box', { p: [0.17, 3.5, 1.16], s: [0.06, 0.32, 0.18] }); // (a towel over his shoulder)
  for (const s of [-1, 1]) {
    rod(P, M.cloth, [s * 0.12, 3.1, 1.15], [s * 0.5, 2.98, 1.3], 0.085);
    rod(P, M.man, [s * 0.5, 2.98, 1.3], [s * 0.7, 2.6, 1.24], 0.065);
  }
  rod(P, M.gold, [-0.15, 3.3, 1.42], [-0.08, 3.85, 1.62], 0.018);
  P.add(M.gold, 'rope', { p: [-0.08, 3.9, 1.66], r: [0, Math.PI / 2, 0], s: [0.06, 0.06, 1] });
  man(3.25, -0.38, [[[0.18, 3.72, -0.36], [0.04, 3.95, -0.15]], [[-0.18, 3.72, -0.36], [-0.04, 3.9, -0.15]]]);
  for (const s of [-1, 1]) rod(P, M.cloth, [s * 0.1, 3.27, -0.32], [s * 0.36, 3.21, -0.06], 0.08);
  rod(P, M.gold, [0, 3.5, -0.12], [0, 5.25, -0.12], 0.03);
  // the alavattam: two peacock-feather fans either side of him, and two white whisks
  for (const s of [-1, 1]) {
    rod(P, M.gold, [s * 0.45, 3.15, -0.42], [s * 0.6, 3.9, -0.36], 0.022);
    P.add(M.peacock, 'disc', { p: [s * 0.62, 4.28, -0.36], s: 0.4 });
    P.add(M.gold, 'rope', { p: [s * 0.62, 4.28, -0.36], s: [0.41, 0.41, 0.8] });
    rod(P, M.gold, [s * 0.32, 3.2, -0.62], [s * 0.36, 3.75, -0.66], 0.02);
    P.add(M.jasmine, 'cone', { p: [s * 0.37, 4.0, -0.67], s: [0.11, 0.5, 0.11] });
  }
  return P.done();
}

function headPart(M) {
  const P = pieces(LOD);
  const S = M.skin;
  P.add(S, 'sphere', { p: [0, 0.14, 0.3], s: [0.6, 0.66, 0.58] });
  for (const s of [-1, 1]) P.add(S, 'sphere', { p: [s * 0.18, 0.58, 0.3], s: 0.32 });
  P.add(S, 'sphere', { p: [0, -0.18, 0.5], s: [0.5, 0.5, 0.42] });
  P.add(S, 'sphere', { p: [0, -0.52, 0.42], s: [0.3, 0.22, 0.3] });
  P.add(S, 'sphere', { p: [0, -0.3, 0.8], s: [0.24, 0.32, 0.26] });
  // the eyes, and painted dots round each
  const skullX = (y, z) => 0.6 * Math.sqrt(Math.max(0, 1 - ((y - 0.14) / 0.66) ** 2 - ((z - 0.3) / 0.58) ** 2));
  for (const s of [-1, 1]) {
    P.add(M.dark, 'ball', { p: [s * 0.5, 0.12, 0.56], s: 0.055 });
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * TAU;
      const y = 0.12 + Math.sin(a) * 0.13;
      const z = 0.56 + Math.cos(a) * 0.12;
      P.add([M.jasmine, M.yellow, M.velvet][k % 3], 'ball', { p: [s * (skullX(y, z) + 0.005), y, z], s: 0.024 });
    }
  }
  // the tusks, banded and tipped in gold
  for (const s of [-1, 1]) {
    const { geo, curve } = taperTube([[s * 0.27, -0.4, 0.72], [s * 0.3, -0.68, 0.98], [s * 0.31, -0.8, 1.25], [s * 0.28, -0.72, 1.5]], 0.085, 0.032, seg(18), seg(9));
    P.add(M.tusk, geo);
    for (const u of [0.15, 0.55]) along(P, M.gold, 'rope', curve.getPointAt(u).toArray(), curve.getTangentAt(u).toArray(), [0.09 - u * 0.06, 0.09 - u * 0.06, 2.2], OUT);
    along(P, M.gold, 'cone', curve.getPointAt(1).toArray(), curve.getTangentAt(1).toArray(), [0.034, 0.1, 0.034]);
  }
  P.add(M.gold, 'rope', { p: [0, -0.4, 0.86], r: [-1.25, 0, 0], s: [0.24, 0.24, 2] });
  // the nettipattam, from its brow down to its trunk: the plate, bosses in relief, a crescent, its pendants
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.13, 0.04, 0.14, 0.28);
  shape.lineTo(0.27, 0.82);
  shape.quadraticCurveTo(0.36, 1.02, 0.2, 1.1);
  shape.quadraticCurveTo(0, 1.16, -0.2, 1.1);
  shape.quadraticCurveTo(-0.36, 1.02, -0.27, 0.82);
  shape.lineTo(-0.14, 0.28);
  shape.quadraticCurveTo(-0.13, 0.04, 0, 0);
  const bend = (x) => -0.55 * x * x;
  const plate = new THREE.ShapeGeometry(shape, seg(10));
  const pp = plate.attributes.position;
  const puv = plate.attributes.uv;
  for (let i = 0; i < pp.count; i++) {
    puv.setXY(i, (pp.getX(i) + 0.38) / 0.76, pp.getY(i) / 1.16);
    pp.setZ(i, bend(pp.getX(i)));
  }
  plate.computeVertexNormals();
  const B = new THREE.Vector3(0, -0.15, 1.06);
  const up = new THREE.Vector3(0, 0.86 + 0.15, 0.72 - 1.06).normalize();
  const n = new THREE.Vector3(1, 0, 0).cross(up);
  const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), up, n).setPosition(B);
  const onPlate = (x, y, z = 0) => new THREE.Vector3(x, y, bend(x) + z).applyMatrix4(basis).toArray();
  P.add(M.netti, plate, basis);
  const outline = shape.getPoints(8).map((p) => onPlate(p.x, p.y, 0.012));
  P.add(M.gold, taperTube(outline, 0.022, 0.022, seg(80), 5).geo);
  const inside = shape.getPoints(12);
  const within = (x, y) => {
    let c = false;
    for (let i = 0, j = inside.length - 1; i < inside.length; j = i++) {
      const a = inside[i];
      const b = inside[j];
      if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c;
    }
    return c;
  };
  const face = (x) => new THREE.Quaternion().setFromUnitVectors(UP, n.clone().add(new THREE.Vector3(1.1 * x, 0, 0)).normalize());
  for (let y = 0.12; y < 1.08; y += 0.095)
    for (let x = -0.3; x <= 0.3; x += 0.085) {
      const xx = x + ((Math.round(y / 0.095) % 2) * 0.085) / 2;
      if (!within(xx, y) || !within(xx + 0.04, y) || !within(xx - 0.04, y) || Math.abs(xx) < 0.05) continue;
      P.add(M.gold, 'half', { p: onPlate(xx, y, 0.005), q: face(xx, y), s: [0.03, 0.022, 0.03] });
    }
  for (const y of [0.3, 0.55, 0.8]) P.add(M.gold, 'half', { p: onPlate(0, y, 0.005), q: face(0, y), s: [0.065, 0.05, 0.065] });
  P.add(M.gold, new THREE.TorusGeometry(0.17, 0.028, seg(6), seg(16), Math.PI), { p: onPlate(0, 1.22, 0.01), q: new THREE.Quaternion().setFromRotationMatrix(basis).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI))) });
  for (const x of [-0.08, 0, 0.08])
    for (let k = 1; k <= 4; k++) P.add(k === 4 ? M.velvet : M.gold, 'ball', { p: onPlate(x, -k * 0.06, 0.03), s: k === 4 ? 0.035 : 0.025 });
  return P.done();
}

// an ear: rounded, its lobe hanging, cupped, a little gold tassel at its foot
function earPart(M, side) {
  const P = pieces(LOD);
  const s = new THREE.Shape();
  s.moveTo(0, 0.28);
  s.bezierCurveTo(0.2, 0.44, 0.62, 0.42, 0.78, 0.15);
  s.bezierCurveTo(0.86, -0.12, 0.8, -0.42, 0.62, -0.62);
  s.bezierCurveTo(0.48, -0.8, 0.32, -0.98, 0.22, -0.8);
  s.bezierCurveTo(0.12, -0.62, 0.06, -0.42, 0, -0.26);
  s.lineTo(0, 0.28);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1, curveSegments: seg(10) });
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const a = pos.getX(i);
    const b = pos.getY(i);
    uv.setXY(i, a / 0.86, (b + 1) / 1.45);
    // (laid along the head's side, going back; cupped out in its middle)
    const t = pos.getZ(i) + 0.09 * Math.sin((Math.PI * clamp(a, 0, 0.86)) / 0.86) * Math.cos((b + 0.25) * 1.6);
    pos.setXYZ(i, side * t, b, -a);
  }
  if (side < 0) {
    const idx = g.index;
    if (idx) for (let i = 0; i < idx.count; i += 3) {
      const t = idx.getX(i + 1);
      idx.setX(i + 1, idx.getX(i + 2));
      idx.setX(i + 2, t);
    }
    else
      for (let i = 0; i < pos.count; i += 3) {
        for (const attr of [pos, uv]) {
          const n = attr.itemSize;
          for (let c = 0; c < n; c++) {
            const t = attr.getComponent(i + 1, c);
            attr.setComponent(i + 1, c, attr.getComponent(i + 2, c));
            attr.setComponent(i + 2, c, t);
          }
        }
      }
  }
  g.computeVertexNormals();
  P.add(M.ear, g);
  P.add(M.gold, 'cone', { p: [side * 0.06, -0.92, -0.25], r: [Math.PI, 0, 0], s: [0.04, 0.16, 0.04] });
  P.add(M.velvet, 'ball', { p: [side * 0.06, -1.02, -0.25], s: 0.035 });
  return P.done();
}

function trunkPart(M) {
  const P = pieces(LOD);
  P.add(M.trunk, new THREE.CylinderGeometry(1, TAPER, SEG_LEN, seg(16), 3, false).translate(0, -SEG_LEN / 2, 0).rotateY(Math.PI));
  P.add(M.skin, new THREE.SphereGeometry(1, seg(14), seg(8)));
  return P.done();
}

function upperPart(M) {
  const P = pieces(LOD);
  P.add(M.skin, 'sphere', { p: [0, -0.05, 0], s: [0.36, 0.42, 0.4] });
  P.add(M.skin, new THREE.CylinderGeometry(1, 0.85, 1, seg(16)), { p: [0, -LEG.upper / 2, 0], s: [0.3, LEG.upper, 0.3] });
  P.add(M.skin, 'sphere', { p: [0, -LEG.upper, 0], s: 0.26 });
  return P.done();
}

// the shin and the foot, its toenails, an anklet of bells
function lowerPart(M) {
  const P = pieces(LOD);
  const L = LEG.lower;
  P.add(M.skin, new THREE.CylinderGeometry(1, 1.12, 1, seg(16)), { p: [0, -(L - 0.14) / 2, 0], s: [0.245, L - 0.14, 0.245] });
  P.add(M.skin, new THREE.CylinderGeometry(1, 1.06, 1, seg(18)), { p: [0, -L + 0.07, 0], s: [0.3, 0.14, 0.3] });
  for (let k = -2; k <= 2; k++) {
    const a = k * 0.42;
    P.add(M.tusk, 'half', { p: [Math.sin(a) * 0.3, -L + 0.04, Math.cos(a) * 0.3], r: [Math.PI / 2, a, 0], order: 'YXZ', s: [0.07, 0.05, 0.06] });
  }
  for (const y of [-0.58, -0.64]) P.add(M.gold, 'rope', { p: [0, y, 0], r: [Math.PI / 2, 0, 0], s: [0.265, 0.265, 0.9] });
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU;
    P.add(M.gold, 'ball', { p: [Math.sin(a) * 0.29, -0.7, Math.cos(a) * 0.29], s: 0.042 });
  }
  return P.done();
}

function tailPart(M) {
  const P = pieces(LOD);
  P.add(M.skin, taperTube([[0, 0, 0], [0, -0.35, -0.14], [0, -0.8, -0.16], [0, -1.1, -0.1]], 0.07, 0.03, seg(12), seg(7)).geo);
  P.add(M.dark, 'cone', { p: [0, -1.2, -0.1], r: [Math.PI, 0, 0], s: [0.06, 0.24, 0.06] });
  return P.done();
}

// the muthukuda: a dome of cloth on a skirt, gold rims, pendants, mirrors, a finial
function umbrellaPart(M) {
  const P = pieces(LOD);
  const prof = [[0.001, 0.44], [0.25, 0.41], [0.5, 0.33], [0.72, 0.2], [0.9, 0.08], [1.0, 0]].map(([r, y]) => new THREE.Vector2(r, y));
  P.add(M.fabric, new THREE.LatheGeometry(prof, seg(28)));
  P.add(M.fabric, new THREE.CylinderGeometry(1.0, 1.04, 0.34, seg(28), 1, true), { p: [0, -0.17, 0] });
  P.add(M.gold, 'rope', { p: [0, 0, 0], r: [Math.PI / 2, 0, 0], s: [1.0, 1.0, 0.9] });
  P.add(M.gold, 'rope', { p: [0, -0.34, 0], r: [Math.PI / 2, 0, 0], s: [1.04, 1.04, 0.9] });
  P.add(M.gold, 'half', { p: [0, 0.38, 0], s: [0.32, 0.16, 0.32] });
  P.add(M.gold, 'ball', { p: [0, 0.6, 0], s: 0.1 });
  P.add(M.gold, 'cone', { p: [0, 0.82, 0], s: [0.05, 0.32, 0.05] });
  for (let k = 0; k < 20; k++) {
    const a = (k / 20) * TAU;
    P.add(M.gold, 'cone', { p: [Math.sin(a) * 1.04, -0.44, Math.cos(a) * 1.04], r: [Math.PI, 0, 0], s: [0.04, 0.16, 0.04] });
    const b = a + Math.PI / 20;
    P.add(M.mirror, 'disc', { p: [Math.sin(b) * 1.035, -0.17, Math.cos(b) * 1.035], r: [0, b, 0], s: 0.05 });
  }
  rod(P, M.gold, [0, 0, 0], [0, -1.7, 0], 0.028);
  return P.done();
}

// the bones each elephant's parts hang on (not in the scene: the instances read their matrices)
function rig() {
  const node = (parent, p) => {
    const o = new THREE.Object3D();
    o.position.set(...p);
    parent?.add(o);
    return o;
  };
  const root = node(null, [0, 0, 0]);
  const body = node(root, [0, 0, 0]);
  const head = node(body, HEAD_AT);
  const ears = [1, -1].map((s) => node(head, [s * EAR_AT[0], EAR_AT[1], EAR_AT[2]]));
  const trunk = [];
  const segs = [];
  let parent = head;
  let at = TRUNK_AT;
  let r = TRUNK_R;
  for (let i = 0; i < SEGS; i++) {
    const j = node(parent, at);
    const shown = node(j, [0, 0, 0]);
    shown.scale.setScalar(r);
    trunk.push(j);
    segs.push(shown);
    parent = j;
    at = [0, -SEG_LEN * r, 0];
    r *= TAPER;
  }
  const hips = LEGS.map((l) => node(root, [l.x, LEG.hip, l.z]));
  const knees = hips.map((h) => node(h, [0, -LEG.upper, 0]));
  return { root, body, head, ears, trunk, segs, hips, knees, umbrella: node(body, UMBRELLA_AT), tail: node(body, TAIL_AT) };
}

// a quiet clock for before the music's: 128 a minute, no drops
const quiet = (t) => {
  const beat = (t * 128) / 60;
  const phase = beat - Math.floor(beat);
  return { bpm: 128, beat, phase, hit: Math.max(0, 1 - phase * 3), bar: Math.floor(beat / 4), barPhase: (beat / 4) % 1, section: 'groove', u: 0, drop: false, level: 0.5 };
};

const VELVET = [0xb3122e, 0x5a1460, 0x0f6b45, 0x8a1020];
const UMBRELLA = [0xc8102e, 0x1f45c0, 0x138a4a, 0x8a1fb0];
const PETALS = [0xff8a00, 0xffb000, 0xffd23a, 0xd8102e, 0xff6a00];

// pieces of one material from every part, joined (their attributes those they all have)
function joinPieces(geos) {
  const flat = geos.some((g) => !g.index);
  const list = flat ? geos.map((g) => (g.index ? g.toNonIndexed() : g)) : geos;
  const names = Object.keys(list[0].attributes).filter((a) => list.every((g) => g.attributes[a]));
  for (const g of list) for (const a of Object.keys(g.attributes)) if (!names.includes(a)) g.deleteAttribute(a);
  const out = mergeGeometries(list, false);
  for (const g of new Set([...geos, ...list])) g.dispose();
  return out;
}

// a material whose vertices hang on the rig's nodes: each vertex's node (aNode), for the elephant
// being drawn (the instance), from the picture of the nodes' matrices
const NODE_PARS = /* glsl */ `
attribute float aNode;
uniform sampler2D uNodes;
mat4 nodeMatrix() {
  ivec2 at = ivec2(int(aNode + 0.5) * 3, gl_InstanceID);
  vec4 a = texelFetch(uNodes, at, 0);
  vec4 b = texelFetch(uNodes, at + ivec2(1, 0), 0);
  vec4 c = texelFetch(uNodes, at + ivec2(2, 0), 0);
  return mat4(vec4(a.x, b.x, c.x, 0.0), vec4(a.y, b.y, c.y, 0.0), vec4(a.z, b.z, c.z, 0.0), vec4(a.w, b.w, c.w, 1.0));
}
`;
function hangOnNodes(mat, uNodes) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNodes = uNodes;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${NODE_PARS}`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nmat4 nodeM = nodeMatrix();\nobjectNormal = mat3(nodeM) * objectNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (nodeM * vec4(transformed, 1.0)).xyz;');
  };
  mat.customProgramCacheKey = () => 'elephant-nodes';
}

// Meshy's elephant's legs, swung from the hips as the rig's are: below its hip and round each
// foot (found from the model: ./herogen.js), a vertex turns about the hip with that leg's angle
const SWING_PARS = /* glsl */ `
attribute vec4 aSwing;
uniform vec4 uFeet[4];
uniform float uHip;
vec3 swung(vec3 p) {
  float below = clamp((uHip - p.y) / (uHip * 0.35), 0.0, 1.0);
  for (int k = 0; k < 4; k++) {
    vec4 f = uFeet[k];
    float near = 1.0 - smoothstep(f.w * 0.75, f.w, length(p.xz - f.xz));
    float a = aSwing[k] * below * near;
    float dy = p.y - uHip;
    float dz = p.z - f.z;
    float c = cos(a);
    float s = sin(a);
    p.y = uHip + dy * c - dz * s;
    p.z = f.z + dy * s + dz * c;
  }
  return p;
}
`;
export const NEAR_MODEL = 16; // metres from the eye to an elephant past which it's drawn as the .lo cut
export const ELEPHANT_HEIGHT = 3.1; // metres to the top of its back: the stand-in's

// its four feet from its own vertices, in LEGS's order: the middle of the lowest of
// them in each quarter, clear of the trunk (which may hang near the ground, down the middle)
export function feetOf(positions, { height = ELEPHANT_HEIGHT, legs = LEGS } = {}) {
  let wide = 0;
  for (let i = 0; i < positions.length; i += 3) wide = Math.max(wide, Math.abs(positions[i]));
  const sums = legs.map(() => [0, 0, 0]);
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y, z] = [positions[i], positions[i + 1], positions[i + 2]];
    if (y > height * 0.08 || Math.abs(x) < wide * 0.2) continue;
    const k = legs.findIndex((l) => Math.sign(l.x) === Math.sign(x) && Math.sign(l.z) === Math.sign(z));
    if (k < 0) continue;
    sums[k][0] += x;
    sums[k][1] += z;
    sums[k][2] += 1;
  }
  return sums.map(([x, z, n], k) => (n ? [x / n, z / n] : [legs[k].x, legs[k].z]));
}

export function buildElephants(scene, { detail = 'high', fx, heroZ = HERO_Z, models = false } = {}) {
  const herdList = herd(detail);
  const n = herdList.length;
  const fxScale = detail === 'low' ? 0.4 : detail === 'mid' ? 0.7 : 1;
  const group = new THREE.Group();
  group.name = 'elephants';
  scene.add(group);
  const tex = pictures();
  const M = materials(tex);
  const rigs = herdList.map(() => rig());
  const low = detail === 'low';
  LOD.coarse = low;
  // (each part with the rig's nodes it hangs on, by name: drawn(e, name, k) reads one back)
  const parts = [
    ['body', bodyPart(M), (r) => [r.body]],
    ['head', headPart(M), (r) => [r.head]],
    ['earL', earPart(M, 1), (r) => [r.ears[0]]],
    ['earR', earPart(M, -1), (r) => [r.ears[1]]],
    ['trunk', trunkPart(M), (r) => r.segs],
    ['thigh', upperPart(M), (r) => r.hips],
    ['shin', lowerPart(M), (r) => r.knees],
    ['tail', tailPart(M), (r) => [r.tail]],
    ['umbrella', umbrellaPart(M), (r) => [r.umbrella]],
  ];
  LOD.coarse = false;
  // every part's pieces of a material in one geometry, each vertex marked with the node it hangs on
  const slot = {};
  let per = 0;
  const byMat = new Map();
  for (const [name, done, of] of parts) {
    slot[name] = per;
    const count = of(rigs[0]).length;
    for (const [mat, geo] of done) {
      for (let j = 0; j < count; j++) {
        const g = geo.clone();
        g.setAttribute('aNode', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(per + j), 1));
        if (!byMat.has(mat)) byMat.set(mat, []);
        byMat.get(mat).push(g);
      }
      geo.dispose();
    }
    per += count;
  }
  const nodesOf = (r) => parts.flatMap(([, , of]) => of(r));
  let pairs = [...byMat].map(([mat, geos]) => [mat, joinPieces(geos)]);
  // (and the plain materials in a few draws, their colours in the vertices: on low those near
  // enough, else those the same but for their colour; the velvet and the umbrella keep theirs,
  // coloured an elephant at a time, and the mirrors, which flash)
  const merged = [];
  const live = new Set([M.velvet, M.fabric, M.mirror]);
  pairs = flatten(pairs, { live, exact: !low, keep: (x) => (x.isMaterial && merged.push(x), x) });
  // the nodes' matrices, an elephant a row, three texels a node (their top three rows)
  const nodeData = new Float32Array(n * per * 12);
  const nodeTex = new THREE.DataTexture(nodeData, per * 3, n, THREE.RGBAFormat, THREE.FloatType);
  const nodeUniform = { value: nodeTex };
  const meshes = [];
  const c = new THREE.Color();
  for (const [mat, geo] of pairs) {
    hangOnNodes(mat, nodeUniform);
    const im = new THREE.InstancedMesh(geo, mat, n);
    im.frustumCulled = false; // (they walk: the herd's bounds move)
    if (mat === M.velvet || mat === M.fabric) for (let e = 0; e < n; e++) im.setColorAt(e, c.set((mat === M.velvet ? VELVET : UMBRELLA)[e % 4]));
    group.add(im);
    meshes.push(im);
  }

  // (a soft shadow under each, on the ground, going where it goes: ./herokit.js shadeMesh)
  const shades = shadeMesh(n, { opacity: 0.7 });
  shades.frustumCulled = false;
  group.add(shades);
  const sm = new THREE.Matrix4();
  const sq = new THREE.Quaternion();
  const sp = new THREE.Vector3();
  const ss = new THREE.Vector3(2.7, 1, 4.6);

  // Meshy's elephant once it's in (`models`), the one made in code put away: each an instance
  // on its rig's body, its legs swung from the hips as the rig's are (SWING_PARS)
  // (the tier's cut within NEAR_MODEL metres of the eye, the .lo cut past it: one draw each)
  const real = []; // [{ im, swing }]: near, then far
  let gone = false;
  const eye = new THREE.Vector3(0, 1e6, 0);
  const make = (got, name) => {
    const feet = feetOf(got.geometry.attributes.position.array);
    const mat = got.material.clone();
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uFeet = { value: feet.map(([x, z]) => new THREE.Vector4(x, 0, z, 0.55)) };
      shader.uniforms.uHip = { value: LEG.hip };
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${SWING_PARS}`).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = swung(transformed);');
    };
    mat.customProgramCacheKey = () => 'elephant-swing';
    const swing = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    got.geometry.setAttribute('aSwing', swing);
    const im = new THREE.InstancedMesh(got.geometry, mat, n);
    im.name = name;
    im.frustumCulled = false;
    im.count = 0;
    group.add(im);
    return { im, swing };
  };
  if (models)
    Promise.all([loadModel('party-elephant', { detail, height: ELEPHANT_HEIGHT }), low ? null : loadModel('party-elephant', { detail: 'low', height: ELEPHANT_HEIGHT })]).then(([near, far]) => {
      if (!near || gone) {
        near?.geometry.dispose();
        far?.geometry.dispose();
        return;
      }
      real.push(make(near, 'elephants (Meshy)'));
      if (far) real.push(make(far, 'elephants (Meshy, far)'));
      for (const im of meshes) im.visible = false;
    });

  // the petals: a burst from each trunk on the drop, and a spray while it's up
  const own = [];
  const addFx = fx ?? ((spec) => {
    const o = makeFx(spec);
    own.push(o);
    group.add(o.points);
    return o;
  });
  const sprays = herdList.map((e, i) => ({
    burst: addFx({ count: Math.round(260 * 2 * fxScale), kind: 'burst', shape: 'petal', size: 0.17, from: () => [0, 0, 0], color: (k) => PETALS[k % PETALS.length], dir: [0, 1, 0.3], rate: 6.5, life: 4.2, seed: 80 + i }),
    jet: addFx({ count: Math.round(120 * 2 * fxScale), kind: 'fountain', shape: 'petal', size: 0.15, from: () => [0, 0, 0], color: (k) => PETALS[(k + 2) % PETALS.length], life: 1.3, rate: 4.2, seed: 90 + i }),
    fired: true,
  }));
  for (const s of sprays) s.jet.points.visible = false;

  const tip = new THREE.Vector3();
  const tipDir = new THREE.Vector3();
  let raised = 0;
  let wasDrop = false;
  let dropAt = -1e9;
  const update = (dt, t, cue, beat) => {
    const b = beat ?? quiet(t);
    const party = !cue || cue.phase === 'party';
    const drop = party && !!b.drop;
    if (drop && !wasDrop) {
      dropAt = t;
      for (const s of sprays) s.fired = false;
    }
    wasDrop = drop;
    const want = drop || t - dropAt < 0.6 ? 1 : 0;
    raised += (want - raised) * (1 - Math.exp(-dt * (want > raised ? 4.5 : 1.4)));
    const level = clamp(b.level ?? 0.5, 0, 1);
    const hit = party ? clamp(b.hit ?? 0, 0, 1) : 0;
    for (let i = 0; i < n; i++) {
      const e = herdList[i];
      const R = rigs[i];
      const p = elephantAt(e, cue, heroZ);
      const go = p.stepping;
      const ph = p.walked / STRIDE + e.seed;
      const lift = party ? clamp(raised * 1.15 - i * 0.05, 0, 1) : 0;
      const sway = party ? Math.sin(Math.PI * b.beat + i * 0.9) * (0.5 + 0.5 * level) : 0;
      R.root.position.set(p.x, 0, p.z);
      R.root.rotation.y = p.face;
      shades.setMatrixAt(i, sm.compose(sp.set(p.x, 0.025, p.z), sq.setFromAxisAngle(UP, p.face), ss));
      const bob = 0.035 * Math.sin(TAU * 2 * ph) * go - 0.03 * hit * level;
      R.body.position.y = bob;
      R.body.rotation.set(-0.05 * lift, 0, 0.03 * Math.sin(TAU * ph) * go + 0.045 * sway);
      R.head.rotation.set(0.04 * Math.sin(TAU * 2 * ph + 1) * go + 0.07 * hit - 0.35 * lift, 0.05 * Math.sin(t * 0.4 + i * 2) + 0.08 * sway * (1 - lift), 0);
      // the ears: slow fanning, out with each step, flung out on the beat, wide as the trunk goes up
      const fan = 0.22 + 0.12 * (0.5 + 0.5 * Math.sin(t * 1.6 + e.seed * 7)) ** 2 + 0.1 * Math.sin(TAU * ph) * go + 0.45 * (1 - (b.phase ?? 0)) ** 2 * (0.4 + 0.6 * level) * (party ? 1 : 0) + 0.5 * lift;
      R.ears[0].rotation.set(0, -fan, -0.04 * fan);
      R.ears[1].rotation.set(0, fan, 0.04 * fan);
      // the trunk: hanging and swinging (with its stride, to the beat), curling up in salute
      for (let k = 0; k < SEGS; k++) {
        const swing = Math.sin(t * 1.1 + k * 0.35 + e.seed * 9) * 0.05 * (0.3 + k / 7) + Math.sin(TAU * ph) * 0.06 * go + (party ? 0.08 * sway * (k / 7) : 0);
        R.trunk[k].rotation.set(lerp(REST[k] + swing, LIFTED[k] + 0.03 * Math.sin(t * 6 + k), lift), 0, 0.06 * Math.sin(t * 0.7 + k * 0.5 + e.seed * 3) * (1 - lift) * (k / 7));
      }
      R.tail.rotation.set(0.12 + 0.05 * Math.sin(t * 0.9 + i), 0, 0.3 * Math.sin(t * 1.4 + e.seed * 5));
      R.umbrella.rotation.y += dt * (party ? 0.6 + 2 * lift + (b.section === 'drop' ? 1.2 * hit : 0) : 0.35);
      // the legs: each foot planted or stepping (./elephantplan.js), the left fore up in salute on a drop
      for (let k = 0; k < LEGS.length; k++) {
        const f = footAt(ph, LEGS[k], go);
        let d = f.d;
        let h = LEG.hip + bob - f.lift;
        if (k === 0) {
          d += 0.35 * lift;
          h -= 0.42 * lift;
        }
        const r = legPose(d, LEG.hip + bob - h, LEG.hip + bob);
        R.hips[k].position.y = r.hipY;
        R.hips[k].rotation.x = r.hip;
        R.knees[k].rotation.x = r.knee;
      }
      R.root.updateMatrixWorld(true);
      // the petals from the trunk's tip
      const s = sprays[i];
      const end = R.segs[SEGS - 1];
      tip.set(0, -SEG_LEN, 0).applyMatrix4(end.matrixWorld);
      s.jet.points.visible = party && lift > 0.75;
      if (s.jet.points.visible) s.jet.points.position.copy(tip);
      if (!s.fired && lift > 0.9) {
        s.fired = true;
        tipDir.set(0, -1, 0).transformDirection(end.matrixWorld).add(UP).normalize();
        s.burst.points.position.copy(tip);
        // a pooled burst (./herofx.js createFxPool) has no dir of its own: the
        // pool turns its spray by the stand-in's rotation.y, so that faces the trunk
        if (s.burst.uniforms.dir) s.burst.uniforms.dir.value.copy(tipDir);
        else s.burst.points.rotation.y = Math.atan2(tipDir.x, tipDir.z);
        s.burst.fire(t);
      }
    }
    rigs.forEach((r, e) => nodesOf(r).forEach((node, j) => packRows(node.matrixWorld, nodeData, (e * per + j) * 12)));
    shades.instanceMatrix.needsUpdate = true;
    if (real.length) {
      const counts = real.map(() => 0);
      rigs.forEach((r) => {
        const w = real.length > 1 && r.root.position.distanceTo(eye) > NEAR_MODEL ? 1 : 0;
        const { im, swing } = real[w];
        const k = counts[w]++;
        im.setMatrixAt(k, r.body.matrixWorld);
        r.hips.forEach((h, j) => (swing.array[k * 4 + j] = h.rotation.x));
      });
      real.forEach(({ im, swing }, w) => {
        im.count = counts[w];
        im.instanceMatrix.needsUpdate = true;
        swing.needsUpdate = true;
      });
    }
    nodeTex.needsUpdate = true;
    // the mirrors catch the light on the beat
    M.mirror.emissiveIntensity = 0.35 + (party ? 1.3 * hit : 0.2 * (1 + Math.sin(t * 3)));
    for (const o of own) o.uniforms.time.value = t;
  };
  update(0, 0, { phase: 'party', u: 1 });

  return {
    group,
    update,
    // (where the eye is: which cut each draws as, ./heroset.js near())
    near(at) {
      eye.copy(at);
    },
    // (what's drawn of elephant `e`'s node `name` (its k-th), as the shader has it: for the tests)
    drawn(e, name, k = 0) {
      const at = (e * per + slot[name] + k) * 12;
      const r = nodeData;
      return new THREE.Matrix4().set(r[at], r[at + 1], r[at + 2], r[at + 3], r[at + 4], r[at + 5], r[at + 6], r[at + 7], r[at + 8], r[at + 9], r[at + 10], r[at + 11], 0, 0, 0, 1);
    },
    dispose() {
      gone = true;
      scene.remove(group);
      nodeTex.dispose();
      for (const { im } of real) {
        im.geometry.dispose();
        im.material.dispose();
        im.dispose();
      }
      shades.geometry.dispose();
      shades.material.alphaMap.dispose();
      shades.material.dispose();
      shades.dispose();
      for (const im of meshes) {
        im.geometry.dispose();
        im.dispose();
      }
      for (const m of Object.values(M)) m.dispose();
      for (const m of merged) m.dispose();
      for (const t of Object.values(tex)) t?.dispose();
      for (const o of own) o.dispose();
    },
  };
}
