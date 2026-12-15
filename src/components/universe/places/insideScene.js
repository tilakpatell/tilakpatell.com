// A station's inside, drawn: insideBuild.js's shell (its floors, walls and
// ceilings) in metres, at the origin (the map is hidden while you are in:
// dockScene.js), dressed in its family's Meshy kit (insideKit.js lays it,
// insideDress.js draws it), with the sky behind its windows and the bay's
// open side, and the lift shaft the ship rides down and up while the inside
// is made and warmed.
//
// Few draws, whatever the station's size: the floors, the walls, the
// ceilings, each one geometry under one material (every box of them merged,
// its UVs in metres, so the grain is as fine on a long wall as a short one);
// the skirting and the lamp strips one geometry each, unlit, their light the
// family's; the door leaves one instanced mesh, two leaves a door, slid
// apart as the doors open; the bay's open side a pane of light. Lit by the
// scene's own lights, set for indoors (dockScene.js), so nothing here adds a
// light and no material is compiled again for one.
//
// The kit stands in front of the shell's walls, so a piece whose model
// doesn't come leaves the plain wall; the door leaves are the kit's leaf
// once it is in, boxes till then; the pad's model hides the painted deck, and the
// kit's floor and ceiling tiles the shell's floors and ceilings. Only the
// rooms the rooms library's plan shows are dressed (stream(here, open), as
// you walk); the shell is a few hundred triangles and stays whole. The sky
// is the Earth's (the map's own is hidden with it), on a sphere round it
// all, unlit.
//
// The lift: liftShaft.js's shaft round the pad, its frame, girders and bands
// of light running past the ship, its lamps counting down
// (dockStates.js's lamps) and its deck. The pad here, till the kit's model
// is in, is that deck too.
//
// LOOKS: { [family]: { floor, wall, ceiling, door, glow, lamp } } (hex)
// createInside(layout, { family, tier, seed, batch?, load?, forget?, look?, shell? }) → { root, lift, pieces, kit, dress,
//   ready, solids, stream(here, open), shows(room), doors(state), liftAt(dt, lamps, dir), dispose() }
//   root: the rooms (hidden until shown); lift: the shaft, round the pad;
//   pieces: insideBuild.js's; kit: insideKit.js's; dress: insideDress.js's; ready: the kit's
//   models in hand (or given up); solids: the walker's, what stands out of the walls and the props;
//   stream(here, open): the rooms the plan shows from `here` dressed (open: a door's leaves apart
//   at all); shows(room): whether it is one of them (every room before the first plan);
//   doors(state): the leaves where the doors are
//   (src/lib/rooms/doors.js's state, { [id]: { open } }); liftAt: liftShaft.js's, the girders and
//   bands moved on by dt, `dir` 1 going down, −1 up, the lamps as given ({ of, lit, round })
//   look: a LOOKS entry's colours over the family's (a home station's glow its own colour: homeDock.js)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { grain } from '../../../lib/three/grain';
import { plan } from '../../../lib/rooms/stream';
import { loadTexture } from '../../../lib/three/textures';
import { piecesOf } from './insideBuild';
import { createDress } from './insideDress';
import { kitOf } from './insideKit';
import { createDeck, createLift } from './liftShaft';

export const LOOKS = Object.freeze({
  own: { floor: '#4b5563', wall: '#a7b1bf', ceiling: '#6b7380', door: '#5f6b7c', glow: '#cfe8ff', lamp: '#f4f8ff' },
  rm: { floor: '#5a5247', wall: '#8e9a85', ceiling: '#5d6559', door: '#6f7a63', glow: '#b6ff6a', lamp: '#f2ffe6' },
  sw: { floor: '#3e3d3b', wall: '#bdb4a6', ceiling: '#77716a', door: '#8a8174', glow: '#ffc27a', lamp: '#fff4e2' },
});
const UV = 2; // metres a grain tile
const LEAF = 0.12; // a door leaf's thickness
const SKY = 600; // metres: the sky's sphere, round the biggest station
const skyUrl = tier => tier === 'low' ? '/textures/universe/sky-sm.webp' : '/astra/sky/milky-way-4k.webp';

// one box as a geometry, its UVs in metres over UV
function boxGeometry(b) {
  const w = b.x1 - b.x0;
  const h = b.y1 - b.y0;
  const d = b.z1 - b.z0;
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  // (BoxGeometry's faces in order: +x, −x, +y, −y, +z, −z, four corners each)
  const span = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++)
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      uv.setXY(k, (uv.getX(k) * span[f][0]) / UV, (uv.getY(k) * span[f][1]) / UV);
    }
  g.translate((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);
  return g;
}
function merged(list) {
  if (!list.length) return null;
  const parts = list.map(boxGeometry);
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return g;
}

export function createInside(layout, { family = 'own', tier = 'high', seed = 0, batch = true, load, forget, sky = true, look: over = null, shell = true } = {}) {
  const look = { ...(LOOKS[family] ?? LOOKS.own), ...over };
  // (shell: false, a station that builds its own rooms: no kit laid, nothing of the shell drawn; the lift, the
  // pad’s place and the walker’s walls are still the layout’s)
  const kit = shell ? kitOf(layout, { tier, seed, family }) : { items: [], solids: [], panes: [] };
  const pieces = piecesOf(layout, { panes: kit.panes });
  const own = []; // (geometries and materials made here, freed at dispose)
  const keep = (x) => (own.push(x), x);
  const root = new THREE.Group();
  root.name = 'station-inside';
  root.visible = false;
  // (the grains: a brushed metal's lines, fine and faint, on the deck; a painted panel's on walls and
  // ceilings, where the metal's, a hand's span apart, read as ripples on water)
  const lit = (colour, kind, extra = {}, { repeat = 1, strength = 1 } = {}) => keep(grain(new THREE.MeshStandardMaterial({ color: colour, roughness: 0.7, metalness: 0.35, ...extra }), kind, { repeat, strength, tier }));
  const glow = (colour, extra = {}) => keep(new THREE.MeshBasicMaterial({ color: colour, toneMapped: false, ...extra }));
  const add = (list, material, name) => {
    const g = shell ? merged(list) : null;
    if (!g) return null;
    keep(g);
    const m = new THREE.Mesh(g, material);
    m.name = name;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    root.add(m);
    return m;
  };
  const floors = add(pieces.floors, lit(look.floor, 'metal', { roughness: 0.8 }, { repeat: 4, strength: 0.35 }), 'inside-floors');
  add(pieces.walls, lit(look.wall, 'plaster', { metalness: 0.2 }, { strength: 0.6 }), 'inside-walls');
  const ceilings = add(pieces.ceilings, lit(look.ceiling, 'plaster', { roughness: 0.85, metalness: 0.2 }, { strength: 0.6 }), 'inside-ceilings');
  add(pieces.skirts, glow(look.glow), 'inside-skirting');
  add(pieces.lamps, glow(look.lamp), 'inside-lamps');

  // the bay's open side: the mouth's field, a pane of its light
  if (pieces.field && shell) {
    const f = pieces.field;
    const g = keep(new THREE.PlaneGeometry(f.x1 - f.x0, f.y1 - f.y0));
    const m = new THREE.Mesh(g, glow(look.glow, { transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.name = 'inside-field';
    m.position.set((f.x0 + f.x1) / 2, (f.y0 + f.y1) / 2, f.z);
    root.add(m);
  }

  // the pad, till the kit's comes (or if it doesn't): the lift's deck, its markings painted, a hair over the floor
  // and drawn over it (polygonOffset), never a disc and a ring laid on it to flicker
  const padAt = pieces.pad ?? { x: 0, z: 0, yaw: 0 };
  const disc = createDeck(look, { radius: 9, thick: 0, tier });
  keep(disc.geometry);
  keep(disc.material);
  Object.assign(disc.material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  disc.position.set(padAt.x, 0.02, padAt.z);
  disc.name = 'inside-pad';
  root.add(disc);
  disc.visible = shell;

  // the kit, and the sky behind its windows and the bay's open side
  const dress = createDress(kit.items, { family, tier, batch, ...(load ? { load } : {}), ...(forget ? { forget } : {}) });
  root.add(dress.root);
  const ready = dress.ready.then(() => {
    disc.visible = shell && !dress.has('pad');
    // (the kit's tiles cover the shell's floors and ceilings, room by room: two draws fewer)
    if (floors) floors.visible = !dress.has('floor');
    if (ceilings) ceilings.visible = !dress.has('ceiling');
  });
  if (sky && shell) {
    const dome = new THREE.Mesh(keep(new THREE.SphereGeometry(SKY, 48, 24)), glow('#ffffff', { side: THREE.BackSide, depthWrite: false }));
    dome.name = 'inside-sky';
    dome.position.set((pieces.box.x0 + pieces.box.x1) / 2, 0, (pieces.box.z0 + pieces.box.z1) / 2);
    dome.renderOrder = -1;
    dome.visible = false; // (till its picture is in)
    root.add(dome);
    (async () => loadTexture(skyUrl(tier)))()
      .catch(() => loadTexture('/textures/universe/sky.webp'))
      .then((t) => {
        if (!dome.parent) return;
        // (seen from inside, the picture the right way round)
        const map = t.clone();
        map.colorSpace = THREE.SRGBColorSpace;
        map.wrapS = THREE.RepeatWrapping;
        map.repeat.x = -1;
        map.needsUpdate = true;
        keep(map);
        dome.material.map = map;
        dome.material.needsUpdate = true;
        dome.visible = true;
      })
      .catch(() => {});
  }
  // the rooms dressed: those the plan shows from where you are, planned again only when the room
  // you're in or a door's being ajar changes (a number for both, so a frame that changes nothing
  // makes nothing)
  const roomIds = [...layout.rooms.keys()];
  const doorIds = [...layout.doors.keys()];
  let shownAt = -1;
  const stream = (here, open) => {
    const at = roomIds.indexOf(here);
    if (at < 0) return;
    let sig = at;
    for (let i = 0; i < doorIds.length; i++) sig = sig * 2 + (open(doorIds[i]) ? 1 : 0);
    if (sig === shownAt) return;
    shownAt = sig;
    shown = plan(layout, here, open).show;
    dress.show(shown);
  };
  let shown = null; // (the rooms dressed now: null till the first plan, every room)
  const shows = (id) => !shown || shown.has(id);

  // the doors' leaves: two a door, slid along the wall into it as it opens
  const leafMat = lit(look.door, 'metal', { metalness: 0.5 });
  const leaves = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(1, 1, 1)), leafMat, Math.max(1, pieces.doors.length * 2));
  leaves.name = 'inside-doors';
  leaves.count = pieces.doors.length * 2;
  leaves.frustumCulled = false;
  root.add(leaves);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const boxes = pieces.doors.flatMap(() => [{}, {}]); // (the leaves as boxes, for the kit's leaf)
  const doors = (state) => {
    pieces.doors.forEach((d, i) => {
      const open = state?.[d.id]?.open ?? 0;
      const half = d.w / 2;
      for (const side of [-1, 1]) {
        const off = side * (half / 2 + open * half);
        const k = i * 2 + (side < 0 ? 0 : 1);
        if (d.axis === 'x') {
          p.set(d.x + off, d.y + d.h / 2, d.z);
          s.set(half, d.h, LEAF);
          Object.assign(boxes[k], { x: p.x, y: d.y, z: p.z, w: half, h: d.h, d: LEAF, yaw: 0 });
        } else {
          p.set(d.x, d.y + d.h / 2, d.z + off);
          s.set(LEAF, d.h, half);
          Object.assign(boxes[k], { x: p.x, y: d.y, z: p.z, w: half, h: d.h, d: LEAF, yaw: Math.PI / 2 });
        }
        leaves.setMatrixAt(k, m4.compose(p, q, s));
      }
    });
    leaves.instanceMatrix.needsUpdate = true;
    // (the kit's leaf once it's in, the boxes till then)
    leaves.visible = shell && !dress.leaves(boxes);
  };
  doors(null);

  // ── the lift shaft, round the pad (liftShaft.js) ──
  const shaft = createLift(look, { pad: padAt, tier });
  const { lift, liftAt } = shaft;

  return {
    root,
    lift,
    pieces,
    kit,
    dress,
    ready,
    solids: kit.solids,
    stream,
    shows,
    doors,
    liftAt,
    dispose() {
      dress.dispose();
      root.removeFromParent();
      lift.removeFromParent();
      shaft.dispose();
      leaves.dispose();
      for (const x of own) x.dispose?.();
    },
  };
}
