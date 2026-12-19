// Dejarik's holograms over the Falcon's hold table (the game is lib/aboard/dejarik.js's): the board's cells lit where
// the game asks (the one under the cursor, where the picked creature may go, what it would take), a creature a piece,
// turned on a lathe (round, as the house style asks) and drawn as light: additive, built-in materials only (no
// ShaderMaterial), an InstancedMesh a ring of cells. The pieces glide from cell to cell with a little hop; a taken
// one flares and is gone. At rest (nobody playing) the pieces stand faint on the board, so the table is never dead;
// played, the board brightens and its cyan falls on the table's rim from a lamp of its own (lit 0 at rest).
//
//   BOARD: { at, yaw, top, radius }: the table's board (src/components/falcon/hold/table.js placed by falcon.js's
//     PARTS.table): its middle in the ship's frame, its turn, its face's height and its radius
//   cellAt(id, out) → the middle of a cell in the ship's frame (lib/aboard/dejarik.js's cells), a THREE.Vector3
//   createDejarikHolo() → { root, set(game, marks), frame(dt, clock, lit), dispose() }
//     marks: { cursor, picked, targets: [cell], takes: [cell] } (any may be missing); lit: 0 at rest … 1 played
import * as THREE from 'three';
import { CELLS, RING, ringOf, sectorOf } from '../../../lib/aboard/dejarik';

const TAU = Math.PI * 2;
export const BOARD = Object.freeze({ at: Object.freeze([3.0, 0.772, -7.4]), yaw: 0.91, top: 0.769, radius: 0.405 });
// (the rings' middles and edges, the table's checker's: 0.095…0.249 and 0.249…0.403)
const RINGS = [
  [0, 0.09],
  [0.097, 0.247],
  [0.251, 0.401],
];
const MID = [0, 0.172, 0.326];
const MOVE = 0.45; // seconds a piece takes from cell to cell
const FADE = 0.55; // seconds a taken piece flares and goes
const COLOUR = Object.freeze({ you: 0x66dcff, them: 0x7dffe0, cursor: 0x9ff2ff, target: 0x2a7f96, take: 0xff9b54, picked: 0x56c8e6 });

// (a creature's outline turned on a lathe: [radius, height] pairs, a kind's own shape; both sides' alike kinds share it)
const SHAPES = {
  heavy: [[0, 0], [0.028, 0], [0.032, 0.012], [0.024, 0.03], [0.031, 0.055], [0.026, 0.075], [0.016, 0.09], [0.008, 0.098], [0, 0.1]],
  bulky: [[0, 0], [0.034, 0], [0.037, 0.02], [0.032, 0.045], [0.022, 0.064], [0.012, 0.074], [0, 0.077]],
  squat: [[0, 0], [0.03, 0], [0.034, 0.014], [0.028, 0.034], [0.015, 0.046], [0, 0.049]],
  quick: [[0, 0], [0.022, 0], [0.012, 0.01], [0.009, 0.05], [0.016, 0.07], [0.012, 0.086], [0.004, 0.094], [0, 0.096]],
};
const SHAPE_OF = { savrip: 'heavy', molator: 'heavy', monnok: 'bulky', ngok: 'bulky', houjix: 'squat', klorslug: 'squat', ghhhk: 'quick', strider: 'quick' };

const local = (id, out = new THREE.Vector3()) => {
  const r = ringOf(id);
  if (r === 0) return out.set(0, 0, 0);
  const a = (TAU * (sectorOf(id) + 0.5)) / RING;
  return out.set(MID[r] * Math.cos(a), 0, -MID[r] * Math.sin(a));
};
const toShip = (v) => v.applyAxisAngle(THREE.Object3D.DEFAULT_UP, BOARD.yaw).add(new THREE.Vector3(...BOARD.at));
export const cellAt = (id, out = new THREE.Vector3()) => toShip(local(id, out));

const glowMat = (colour) => new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
const smooth = (t) => t * t * (3 - 2 * t);

export function createDejarikHolo() {
  const root = new THREE.Group();
  root.name = 'dejarik-holo';
  root.position.set(...BOARD.at);
  root.rotation.y = BOARD.yaw;
  const made = [];
  const keep = (x) => (made.push(x), x);

  // the cells: the middle's disc, and each ring's twelve as instances of one sector, turned into place
  const cellMat = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  const middle = new THREE.Mesh(keep(new THREE.CircleGeometry(RINGS[0][1], 32).rotateX(-Math.PI / 2)), keep(cellMat.clone()));
  middle.position.y = 0.003;
  root.add(middle);
  const rings = [1, 2].map((r) => {
    const g = keep(new THREE.RingGeometry(RINGS[r][0], RINGS[r][1], 8, 1, -TAU / 24 + 0.012, TAU / 12 - 0.024).rotateX(-Math.PI / 2));
    const m = new THREE.InstancedMesh(g, cellMat, RING);
    const at = new THREE.Matrix4();
    for (let s = 0; s < RING; s++) {
      at.makeRotationY((TAU * (s + 0.5)) / RING).setPosition(0, 0.003, 0);
      m.setMatrixAt(s, at);
      m.setColorAt(s, new THREE.Color(0));
    }
    m.instanceMatrix.needsUpdate = true;
    m.frustumCulled = false;
    root.add(m);
    return m;
  });
  // (subtle slate-teal projection stage dimming the bright checkerboard while playing)
  const sheen = new THREE.Mesh(keep(new THREE.CircleGeometry(BOARD.radius, 64).rotateX(-Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ color: 0x04131a, transparent: true, opacity: 0, depthWrite: false })));
  sheen.position.y = 0.0015;
  root.add(sheen);
  const lamp = new THREE.PointLight(0x8fe9ff, 0, 1.6, 2);
  lamp.position.set(0, 0.45, 0);
  root.add(lamp);

  // the pieces: one a creature, each with its own glow and a ring of light at its foot
  const lathes = Object.fromEntries(Object.entries(SHAPES).map(([k, pts]) => [k, keep(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 24))]));
  const foot = keep(new THREE.RingGeometry(0.026, 0.04, 32).rotateX(-Math.PI / 2));
  const pieces = new Map(); // id → { mesh, mat, side, from, to, t, dying, base }
  const pieceOf = (p) => {
    let it = pieces.get(p.id);
    if (!it) {
      const mat = keep(glowMat(COLOUR[p.side]));
      const mesh = new THREE.Mesh(lathes[SHAPE_OF[p.kind] ?? 'squat'], mat);
      const ring = new THREE.Mesh(foot, mat);
      ring.position.y = -0.004;
      mesh.add(ring);
      root.add(mesh);
      it = { mesh, mat, side: p.side, from: local(p.at), to: local(p.at), t: 1, dying: null, cell: p.at, seed: pieces.size * 1.7 };
      pieces.set(p.id, it);
    }
    return it;
  };

  let marks = {};
  const colours = new Map();
  const tmp = new THREE.Color();
  const self = {
    root,
    set(game, m = {}) {
      marks = m;
      const alive = new Set();
      for (const p of game?.pieces ?? []) {
        alive.add(p.id);
        const it = pieceOf(p);
        if (it.dying !== null) {
          // (a new game: back on the board where it starts)
          it.dying = null;
          it.from = local(p.at);
          it.to = local(p.at);
          it.t = 1;
          it.cell = p.at;
        } else if (it.cell !== p.at) {
          it.from = it.mesh.position.clone().setY(0);
          it.to = local(p.at);
          it.t = 0;
          it.cell = p.at;
        }
      }
      for (const [id, it] of pieces) if (!alive.has(id) && it.dying === null) it.dying = 0;
      // (what each cell shows: the cursor over a target over a take over the picked creature)
      colours.clear();
      const paint = (cells, c) => cells?.forEach?.((cell) => cell != null && colours.set(cell, c));
      paint(m.targets, COLOUR.target);
      paint(m.takes, COLOUR.take);
      paint([m.picked], COLOUR.picked);
      paint([m.cursor], COLOUR.cursor);
    },
    frame(dt, clock, lit = 0) {
      const glow = 0.3 + 0.7 * lit;
      // cells, pulsing gently where the game asks
      const pulse = 0.75 + 0.25 * Math.sin(clock * 5.2);
      for (let id = 0; id < CELLS; id++) {
        const c = colours.get(id);
        tmp.set(c ?? 0).multiplyScalar(c == null ? 0 : (id === marks.cursor ? pulse * 1.05 : 0.65) * lit);
        if (id === 0) middle.material.color.copy(tmp);
        else rings[ringOf(id) - 1].setColorAt(sectorOf(id), tmp);
      }
      for (const r of rings) r.instanceColor.needsUpdate = true;
      sheen.material.opacity = 0.52 * lit;
      lamp.intensity = 0.1 * lit;
      // pieces: gliding, hopping, standing with a breath and a flicker, flaring as they go
      for (const it of pieces.values()) {
        const { mesh, mat } = it;
        if (it.t < 1) it.t = Math.min(1, it.t + dt / MOVE);
        const k = smooth(it.t);
        mesh.position.lerpVectors(it.from, it.to, k);
        mesh.position.y = 0.004 + Math.sin(Math.PI * it.t) * 0.035 + 0.003 * Math.sin(clock * 2.1 + it.seed);
        mesh.rotation.y += dt * (it.t < 1 ? 2.4 : 0.35);
        const flicker = 0.9 + 0.1 * Math.sin(clock * 31 + it.seed * 5) * Math.sin(clock * 7.3 + it.seed);
        if (it.dying !== null) {
          it.dying += dt / FADE;
          const d = Math.min(1, it.dying);
          mesh.scale.setScalar(1 + 0.8 * d);
          mat.color.set(COLOUR.take).multiplyScalar(2.2 * (1 - d));
          mat.opacity = 1 - d;
          mesh.visible = d < 1;
        } else {
          mesh.visible = true;
          mesh.scale.setScalar(1);
          mat.color.set(COLOUR[it.side]).multiplyScalar(it.cell === marks.picked ? 1.55 : 1.15);
          mat.opacity = glow * flicker;
        }
      }
    },
    dispose() {
      root.removeFromParent();
      for (const r of rings) r.dispose();
      for (const x of made) x.dispose?.();
      pieces.clear();
    },
  };
  return self;
}
