// What a loose piece of cargo looks like (draw.js draws them): its shape and
// its material, one each for the four kinds.
//
// Why these: a piece is a third of the ship and is flown right up to, so it
// is seen close. Flat-shaded lumps, a ten-sided drum and a single flat-lit
// diamond read as a game from 2003 there. So:
// - ore: stone.js's stone, smooth, its grain on its corners, the rocks' own
//   pits, ledges and rifts over it (rock.js's stone, held still: a drifting
//   piece's pits stay on it), and a glint of metal through the rock.
// - ice: stone.js's ice, smooth, glassy: a clear coat over it and a pale blue
//   sheen at its rim, where light through ice shows.
// - can: a turned canister, every edge bevelled so it catches the light, ribs
//   at its ends, its lit band a strip of cells round its middle, bright in
//   the middle of each and soft at its edges.
// - rare: a cluster of crystals, each a six-sided prism to a point, lit from
//   within toward its tips and shimmering as it turns.
// The low tier keeps the shapes and gives each a plain standard material.
//
// geometryOf(kind) → a BufferGeometry about a unit across
// materialOf(kind, tier) → a material, or two for the canister (its hull, its band)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { grained, rockHook, stone } from '../../../lib/three/rock';
import { hot } from '../../../lib/three/canvasTexture';
import { PALETTE } from '../palette';

export const KINDS = ['ore', 'ice', 'can', 'rare'];

// a canister's profile, turned: a cap, its bevelled edge, a rib, the hull, a recess for the band,
// and the same back up (x: the radius, y: up it)
const CAN = [
  [0, -0.8],
  [0.3, -0.8],
  [0.36, -0.79],
  [0.38, -0.775],
  [0.46, -0.775],
  [0.52, -0.76],
  [0.57, -0.73],
  [0.6, -0.68],
  [0.6, -0.6],
  [0.63, -0.58],
  [0.64, -0.55],
  [0.64, -0.47],
  [0.63, -0.44],
  [0.6, -0.42],
  [0.6, -0.22],
  [0.585, -0.2],
  [0.56, -0.19],
];
const CAN_SEGS = 24;
// the band’s cells: CELLS round it, each lit but for a dark gap where one meets the next
const CELLS = 8;

function canister() {
  const half = CAN.map(([x, y]) => new THREE.Vector2(x, y));
  const top = CAN.slice()
    .reverse()
    .map(([x, y]) => new THREE.Vector2(x, -y));
  const hull = new THREE.LatheGeometry([...half, ...top], CAN_SEGS);
  // the band: a strip just inside the hull's recess, rows from its bottom to its top
  const band = new THREE.LatheGeometry(
    [0.565, 0.57, 0.572, 0.57, 0.565].map((x, i) => new THREE.Vector2(x, -0.18 + i * 0.09)),
    CAN_SEGS,
  );
  // (a colour on every corner of both, so they merge: the hull's caps a touch darker than its sides)
  const shade = (g, fn) => {
    const p = g.attributes.position;
    const c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const k = fn(p.getX(i), p.getY(i), p.getZ(i), i);
      c.set([k, k, k], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  };
  shade(hull, (x, y, z) => (Math.hypot(x, z) < 0.5 ? 0.55 : Math.abs(y) > 0.42 ? 0.8 : 1));
  shade(band, (x, y, z) => {
    const row = Math.exp(-((y / 0.11) ** 2)); // (bright along its middle, soft to its edges)
    const turn = ((Math.atan2(z, x) / (Math.PI * 2)) * CELLS + 8) % 1; // (a cell's way round it)
    const cell = turn < 0.12 || turn > 0.88 ? 0.15 : 1;
    return row * cell;
  });
  const g = mergeGeometries([hull, band], true);
  hull.dispose();
  band.dispose();
  return g;
}

// a crystal: a six-sided prism with a point, flat-faced as crystals are, brighter toward its tip
function crystal(r, h) {
  const g = new THREE.LatheGeometry(
    [
      [0, -0.12],
      [r * 0.8, -0.1],
      [r, 0],
      [r * 0.92, h],
      [0, h + r * 1.9],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    6,
  ).toNonIndexed();
  g.computeVertexNormals();
  const p = g.attributes.position;
  const c = new Float32Array(p.count * 3);
  const tip = h + r * 1.9;
  for (let i = 0; i < p.count; i++) {
    const k = 0.45 + 0.75 * Math.max(0, p.getY(i) / tip) ** 1.5;
    c.set([k, k, k], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

function cluster() {
  // (one tall in the middle, four round it leaning out, each its own length)
  const parts = [
    [0.22, 0.9, 0, 0, 0],
    [0.15, 0.55, 0.55, 0, 0.12],
    [0.13, 0.45, -0.5, 1.3, 0.1],
    [0.12, 0.4, 0.6, 2.6, 0.08],
    [0.1, 0.32, -0.65, 4.2, 0.12],
  ].map(([r, h, lean, turn, off]) => {
    const g = crystal(r, h);
    g.rotateZ(lean).rotateY(turn);
    g.translate(Math.sin(turn) * off, 0, Math.cos(turn) * off);
    return g;
  });
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  g.translate(0, -0.35, 0).scale(1.35, 1.35, 1.35); // (about its middle, so it turns round itself; as big as a chunk of ore)
  return g;
}

// ice broken off: its lump cut by a few planes where it split, so it has clean broken faces and
// edges that catch a highlight, its body still round (each plane: a way out and how far along it)
const SPLITS = [
  [0.82, 0.45, 0.35, 0.62],
  [-0.5, 0.75, -0.43, 0.66],
  [-0.2, -0.6, 0.77, 0.6],
];
function broken(g) {
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // (a few passes: a corner pushed back onto one face can be pushed past another)
    for (let pass = 0; pass < 6; pass++)
      for (const [x, y, z, d] of SPLITS) {
        const over = v.dot(n.set(x, y, z).normalize()) - d;
        if (over > 0) v.addScaledVector(n, -over);
      }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

export function geometryOf(kind) {
  if (kind === 'ore') return stone(11, { detail: 3, smooth: true });
  if (kind === 'ice') return broken(stone(23, { detail: 3, ice: true, smooth: true })).scale(0.85, 1.05, 0.85);
  if (kind === 'rare') return cluster();
  return canister();
}

export function materialOf(kind, tier = 'mid') {
  const low = tier === 'low';
  if (kind === 'ore') {
    // (rock with a little metal through it: it takes the sky's light a touch where the rock doesn't)
    const m = grained(new THREE.MeshStandardMaterial({ color: '#7a716a', roughness: 0.66, metalness: 0.42, envMapIntensity: 0.7, emissive: hot(PALETTE.sun.hex, 0.025) }));
    return low ? m : rockHook(m, { tier, scale: 0.7, still: true }); // (its pits sized to a piece, not a field's rock)
  }
  if (kind === 'ice') {
    if (low) return grained(new THREE.MeshStandardMaterial({ color: '#d6ecf7', roughness: 0.15, metalness: 0, envMapIntensity: 1.1, emissive: hot(PALETTE.engine.hex, 0.1) }));
    // (clear-coated, so it takes sharp highlights over a softer body, and a cold light inside it. Little of
    // the sky in it: the map's sky is blue, and ice that mirrors it reads as blue plastic)
    return grained(new THREE.MeshPhysicalMaterial({ color: '#e6f1f7', roughness: 0.3, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.08, envMapIntensity: 0.4, emissive: hot('#dceefa', 0.14) }));
  }
  if (kind === 'rare') {
    const glow = hot(PALETTE.nebula.hex, 0.45);
    // faceted: a crystal’s planes, each catching the light on its own
    if (low) return new THREE.MeshStandardMaterial({ color: '#b49cff', vertexColors: true, roughness: 0.15, metalness: 0.1, emissive: glow, flatShading: true });
    return new THREE.MeshPhysicalMaterial({
      color: '#cbbcff',
      vertexColors: true,
      roughness: 0.1,
      metalness: 0.35,
      emissive: glow,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      iridescence: 1,
      iridescenceIOR: 1.7,
      iridescenceThicknessRange: [200, 700],
      envMapIntensity: 1.8,
      // faceted: a crystal’s planes, as on the low tier
      flatShading: true,
    });
  }
  return [
    new THREE.MeshStandardMaterial({ color: PALETTE.bone.hex, vertexColors: true, roughness: 0.42, metalness: 0.35, envMapIntensity: 0.8 }),
    new THREE.MeshBasicMaterial({ color: hot(PALETTE.sun.hex, 2.2), vertexColors: true, toneMapped: false }),
  ];
}
