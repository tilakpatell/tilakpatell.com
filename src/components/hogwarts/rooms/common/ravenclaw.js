// The Ravenclaw common room (the design’s §4.4, and docs/superpowers/specs/
// 2026-12-03-hogwarts-houses-design.md): high at the top of the west tower,
// airy, in through the door with the eagle knocker that asks a riddle
// instead of a password. An octagon, not a round: seven of its eight sides a
// tall arched window almost floor to ceiling with the Highlands and the open
// sky in it (the view from seventy metres, ./view.js), the eighth the door;
// bookcases filling every pier between the windows to the springing; over
// it all a dome painted midnight blue with stars that turn, ribbed in
// bronze to a ring at its crown. Long tables to work at, a brass telescope
// at the south window, a window seat, and by the dormitory stair a tall
// statue of Rowena Ravenclaw in white marble with her diadem. The fire is a
// small one in a slim white marble surround: the room is lit by the sky.
// Cool and high; the wind goes round the tower. The Grey Lady drifts through.

import * as THREE from 'three';
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import { attribute, float, sin, time, vec3 } from 'three/tsl';
import { HOUSES } from '../../rules/sorting';
import { STARS, along, caption, night } from '../../rules/stars';
import { bookcase, chair, frame, table } from '../parts/furniture';
import { armchair, commonRoom } from './shared';
import { ringSolids, ringWalls, onSide } from './plan';
import { marbleMaterial, seat } from './furnish';
import { createView } from './view';
import { createRoomSound } from './sound';
import { createBooks } from '../parts/shelves';
import { bookpile, candlestick, chandelier } from './dress';
import { figure } from '../../cast/figures';

const R = 9; // the faces’ distance from the middle
const N = 8;
const H = 7;
const DOME = 4.5; // m the dome rises over the walls
const START = -Math.PI / 8; // (side i faces the middle from i·45°: side 0 the south, 2 the east, 4 the north)
const [BLUE, BRONZE] = HOUSES.ravenclaw.colours;
const DOOR = 2;
const HEARTH = 4;
const STAIR = 6;
const WINDOWS = [0, 1, 3, 5, 7];
const CORNER = R / Math.cos(Math.PI / N); // the corners’ distance from the middle

// the dome’s painted stars: little bright points on its inside, twinkling each on its own
function stars(count = 360) {
  // faceted: a star’s point of light, drawn unlit
  const geo = new THREE.OctahedronGeometry(0.035, 0);
  const at = new Float32Array(count * 4);
  let a = 77;
  const rnd = () => ((a = (a * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < count; i++) {
    const u = rnd() * Math.PI * 2;
    const v = Math.acos(1 - rnd() * 0.95);
    const r = R - 0.2;
    at.set([Math.sin(v) * Math.cos(u) * r, H + Math.cos(v) * DOME - 0.1, Math.sin(v) * Math.sin(u) * r, rnd() * 6.28], i * 4);
  }
  geo.setAttribute('aStar', new THREE.InstancedBufferAttribute(at, 4));
  const mat = new MeshBasicNodeMaterial({ fog: false });
  mat.userData.noHouse = true;
  const s = attribute('aStar', 'vec4');
  mat.positionNode = attribute('position', 'vec3').mul(sin(time.mul(1.3).add(s.w)).mul(0.35).add(1)).add(s.xyz);
  mat.colorNode = vec3(1.0, 0.86, 0.6).mul(sin(time.mul(2.1).add(s.w.mul(3))).mul(0.3).add(1.2)).mul(float(1.6));
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const id = new THREE.Matrix4();
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, id);
  mesh.frustumCulled = false;
  return { mesh, dispose: () => (geo.dispose(), mat.dispose()) };
}

// the telescope: a brass tube on a turned wooden tripod, pointed up out of the south window
function telescope(kit, { at, ry }) {
  const f = frame(kit, { at, ry });
  const brass = kit.paint(BRONZE, { rough: 0.3, metal: 0.9 });
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    f.add('darkoak', new THREE.CylinderGeometry(0.025, 0.03, 1.4, 6).translate(0, 0.7, 0), { x: Math.sin(a) * 0.32, z: Math.cos(a) * 0.32, rx: Math.cos(a) * 0.24, rz: -Math.sin(a) * 0.24 });
  }
  f.cyl(brass, 0, 1.32, 0, 0.06, 0.06, 0.12, { seg: 10 });
  const tube = new THREE.CylinderGeometry(0.07, 0.05, 1.5, 14);
  tube.rotateX(-Math.PI / 2 + 0.55);
  f.add(brass, tube, { y: 1.55, z: 0.25 });
  f.add(brass, new THREE.TorusGeometry(0.075, 0.012, 6, 14).rotateX(-0.55), { y: 1.88, z: 0.85 });
}

// the hearth: a slim surround of white marble, a moulded shelf, a small grate of coals
function marbleHearth(kit, { at, ry }) {
  const f = frame(kit, { at, ry });
  // (marble, polished and veined: ./furnish.js)
  const marble = marbleMaterial();
  f.box(marble, -0.75, 0, 0, 0.3, 1.2, 0.3);
  f.box(marble, 0.75, 0, 0, 0.3, 1.2, 0.3);
  f.box(marble, 0, 1.2, 0, 1.9, 0.3, 0.3);
  f.box(marble, 0, 1.5, 0.04, 2.1, 0.06, 0.42);
  const soot = kit.paint('#14100e', { rough: 1 });
  f.box(soot, 0, 0, -0.2, 1.2, 1.2, 0.1);
  for (const x of [-0.6, 0.6]) f.box(soot, x, 0, -0.05, 0.02, 1.2, 0.3);
  f.box(soot, 0, 1.18, -0.05, 1.2, 0.02, 0.3);
  f.box('iron', 0, 0.12, -0.05, 0.8, 0.28, 0.3);
  f.box('freestone', 0, 0, 0.35, 2.1, 0.04, 0.6);
  const coal = kit.glow('#ff6a2a', 1.3);
  for (let i = 0; i < 6; i++) f.add(coal, new THREE.SphereGeometry(0.06, 6, 4), { x: (i / 5 - 0.5) * 0.6, y: 0.4, z: -0.05 + (i % 2) * 0.08, scale: [1.2, 0.6, 1] });
  const [x, z] = f.to(0, 0);
  return { fireAt: [x, at[1] + 0.35, z], marble };
}

export default commonRoom({
  id: 'ravenclaw',
  name: 'The Ravenclaw common room',
  house: 'ravenclaw',
  bounds: { x0: -R + 0.7, x1: R - 0.7, z0: -R + 0.7, z1: R - 0.7 },
  colliders: [
    // (the walls: a circle through the octagon’s faces, as near as the walk needs)
    ...ringSolids({ r: R }),
    { kind: 'box', at: [-2.8, 0], w: 4.2, d: 1.2, turn: 0 },
    { kind: 'box', at: [2.8, -0.2], w: 4.2, d: 1.2, turn: 0 },
    { kind: 'circle', at: [-6.0, 0.9], r: 0.9 },
    { kind: 'circle', at: [0, 6.8], r: 0.6 },
    { kind: 'circle', at: [-1.7, -6.4], r: 0.6 },
    { kind: 'circle', at: [1.7, -6.4], r: 0.6 },
  ],
  spawn: { at: [R - 1.5, 0, 0], yaw: Math.PI / 2 },
  // (named places others can anchor to: the duels lane’s spell page past the riddle, by the south table’s end)
  places: [{ id: 'eagle-page', at: [4.9, -1.4] }],
  floo: [0, -R + 2.0],
  dorm: { at: [-R + 1.5, -1.2], to: 'ravenclawDorm', name: 'The turret stair, to the dormitory' },
  boardAt: [R - 2.0, -1.9],
  ghostPath: [[-4, -3], [4, -3], [4, 3.5], [-4, 3.5]],
  light: { hemi: [0xd4e0ff, 0x1c2234, 1.05], points: [[0, H + 2, 0, 0xc8d8ff, 9], [0, 1.0, -R + 1.4, 0xff9a4a, 5], [-5, 3.5, 5, 0xbfd0ff, 5], [5, 3.5, 5, 0xbfd0ff, 5], [0, 3, 0, 0xffe2c0, 3]] },
  full: 1.35,
  exposure: 1.65,
  shade: 0x1a2032,
  poses: {
    dome: { at: [0, 1.5, 5], look: [0, 10, -2] },
    statue: { at: [-2.5, 1.6, 2.5], look: [-6.0, 2, 0.9] },
    room: { at: [R - 1.5, 1.6, 0], look: [-R, 2.5, 0] },
    window: { at: [0, 1.6, 3], look: [0, 2.6, R + 2] },
    nearBooks: { at: [4.5, 1.5, 6.4], look: [5.6, 1.4, 7.9] },
    hearth: { at: [0.4, 1.5, -3.4], look: [0, 1.0, -R] },
  },
  make(kit, { group, rt, props, toast }) {
    const open = { [DOOR]: { w: 1.6, sill: 0, head: 3.0, point: 0.6 }, [STAIR]: { w: 1.4, sill: 0, head: 2.8, point: 0.6 } };
    for (const i of WINDOWS) open[i] = { w: 2.6, sill: 0.55, head: 6.4, point: 0.62 };
    const sides = ringWalls(kit, { r: R, n: N, h: H, thick: 0.8, mat: 'ashlar', start: START, open });
    const floor = new THREE.CylinderGeometry(CORNER + 0.9, CORNER + 0.9, 0.2, N, 1);
    floor.rotateY(Math.PI / N + START);
    kit.add('board', floor, { at: [0, -0.1, 0] });
    // the dome: midnight blue, painted (its stars a draw of their own), its ribs in bronze from every corner
    const dome = new THREE.SphereGeometry(CORNER + 0.3, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    dome.scale(1, DOME / (CORNER + 0.3), 1);
    dome.translate(0, H, 0);
    const domeMat = new MeshStandardNodeMaterial({ color: new THREE.Color('#141c3a'), roughness: 0.9, side: THREE.BackSide });
    const domeMesh = new THREE.Mesh(dome, domeMat);
    group.add(domeMesh);
    const bronze = kit.paint(BRONZE, { rough: 0.35, metal: 0.8 });
    for (let i = 0; i < N; i++) {
      const a = START + (i * Math.PI * 2) / N;
      const pts = [];
      for (let k = 0; k <= 10; k++) {
        const t = (k / 10) * (Math.PI / 2) * 0.93;
        pts.push(new THREE.Vector3(Math.sin(a) * Math.cos(t) * (CORNER - 0.1), H + Math.sin(t) * DOME * 0.98, Math.cos(a) * Math.cos(t) * (CORNER - 0.1)));
      }
      kit.add(bronze, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.07, 6, false));
    }
    kit.add(bronze, new THREE.TorusGeometry(CORNER * Math.cos((Math.PI / 2) * 0.93), 0.08, 6, 24).rotateX(Math.PI / 2), { at: [0, H + DOME * 0.98 * Math.sin((Math.PI / 2) * 0.93), 0] });
    kit.add(bronze, new THREE.TorusGeometry(R + 0.02, 0.1, 6, 8).rotateX(Math.PI / 2).rotateY(Math.PI / 8 + START), { at: [0, H, 0], scale: [CORNER / R, 1, CORNER / R] });
    const sky = stars(rt?.quality?.tier === 'low' ? 140 : 360);
    group.add(sky.mesh);
    // the windows: the view in each, the leading of a tall light in bronze, silk drawn back either side
    const view = createView('ravenclaw', { hour: props.hour ?? 21 });
    const silk = kit.cloth(BLUE, { rough: 0.6, weave: 0.003, sheen: 0.5, nap: 0.12 });
    for (const i of WINDOWS) {
      const s = sides[i];
      const [gx, gz] = onSide(s, 0, s.thick - 0.1);
      group.add(view.pane(2.8, 6.0, [gx, 0.5, gz], s.ry));
      for (const dx of [-0.65, 0, 0.65]) kit.box(bronze, ...on3(s, dx, s.thick - 0.15, 0.55), 0.04, 5.1, 0.04, { ry: s.a });
      for (const y of [2.2, 4.0]) kit.box(bronze, ...on3(s, 0, s.thick - 0.15, y), 2.6, 0.04, 0.04, { ry: s.a });
      for (const side of [-1, 1]) kit.box(silk, ...on3(s, side * 1.55, 0.08, 0.3), 0.36, 6.3, 0.1, { ry: s.a });
    }
    // the bookcases in every pier, either side of every opening
    const shelves = [];
    for (const s of sides) {
      if (s.i === HEARTH) continue;
      const half = s.open ? s.open.w / 2 + 0.25 : 0;
      for (const k of s.open ? [-1, 1] : [0]) {
        // (the pier by the door keeps its wall for the notice board)
        if (s.i === DOOR && k === 1) continue;
        const w = s.open ? Math.min(2.2, s.len / 2 - half - 0.15) : 3.2;
        const along = s.open ? k * (half + w / 2) : 0;
        const [x, z] = onSide(s, along, -0.24);
        shelves.push(...bookcase(kit, { at: [x, 0, z], ry: s.ry, w, h: 4.6, shelves: 9 }));
      }
    }
    const books = createBooks(shelves, { seed: 41, fill: 0.9 });
    group.add(books.mesh);
    // the hearth on the north side, a bookcase over it to the springing, two blue chairs at it
    const hs = sides[HEARTH];
    const { fireAt, marble: hearthMarble } = marbleHearth(kit, { at: on3(hs, 0, -0.15, 0), ry: hs.ry });
    const over = bookcase(kit, { at: on3(hs, 0, -0.24, 1.9), ry: hs.ry, w: 3.4, h: 3.2, shelves: 6 });
    const overBooks = createBooks(over, { seed: 77, fill: 0.92 });
    group.add(overBooks.mesh);
    armchair(kit, { at: [-1.7, 0, -6.4], ry: 0.6, cloth: BLUE });
    armchair(kit, { at: [1.7, 0, -6.4], ry: -0.6, cloth: '#2a3a6a' });
    // the long tables to work at, chairs down them, books open and piled
    for (const [x, z] of [[-2.8, 0], [2.8, -0.2]]) {
      table(kit, { at: [x, 0, z], ry: 0, len: 4.2, w: 1.1, top: 0.76, mat: 'oak' });
      for (const dx of [-1.4, 0, 1.4]) {
        chair(kit, { at: [x + dx, 0, z - 0.95], ry: 0, back: 1.0 });
        chair(kit, { at: [x + dx, 0, z + 0.95], ry: Math.PI, back: 1.0 });
      }
    }
    for (const [x, z, n, seed] of [[-3.3, 0.2, 3, 2], [3.4, -0.35, 4, 7], [-1.6, -0.2, 2, 9], [1.8, 0.05, 2, 14]]) bookpile(kit, { at: [x, 0.76, z], n, seed });
    // the telescope at the south window, and a seat in the next
    telescope(kit, { at: [0, 0, R - 2.2], ry: 0 });
    const ws = sides[7];
    seat(kit, { at: on3(ws, 0, 0.1, 0), ry: ws.a, w: 2.4, cloth: BLUE, d: 0.8 });
    // candles to read by down the tables, and a ring of them under the dome
    const tapers = [
      ...[-2.8, 2.8].flatMap((x) => [candlestick(kit, { at: [x - 1.0, 0.76, x < 0 ? 0 : -0.2] }), candlestick(kit, { at: [x + 1.0, 0.76, x < 0 ? 0 : -0.2] })]),
      ...chandelier(kit, { at: [0, H - 1.0, 0], r: 1.8, n: 12, drop: 1.2, mat: 'brass' }),
    ];
    // the statue’s plinth by the stair door, and a dark doorway up
    const st = sides[STAIR];
    kit.cyl('freestone', -6.0, 0, 0.9, 0.75, 0.85, 0.7, { seg: 16 });
    kit.box(kit.paint('#0c0e18'), ...on3(st, 0, st.thick - 0.1, 0), 1.6, 2.9, 0.06, { ry: st.a });
    const ds = sides[DOOR];
    kit.box(kit.paint('#0c0e18'), ...on3(ds, 0, ds.thick - 0.1, 0), 1.8, 3.1, 0.06, { ry: ds.a });
    // (the door’s inside: oak, an eagle knocker in bronze on this side too)
    kit.add(bronze, new THREE.TorusGeometry(0.12, 0.02, 6, 16), { at: [...on3(ds, 0.4, 0.3, 1.3)], ry: ds.ry });
    // the board on the pier by the door
    const [bx, bz] = onSide(ds, 1.9, -0.08);
    const sound = createRoomSound(rt, 'ravenclaw');
    // Rowena in white marble: one of the cast stood still in stone, her diadem in gold on her brow
    const marble = marbleMaterial();
    const statue = figure('greylady', { rt, height: 2.3, ink: false, material: () => marble });
    statue.group.position.set(-6.0, 0.7, 0.9);
    statue.group.rotation.y = 1.2;
    statue.set({ base: 'idle' });
    let posed = false;
    statue.ready.then((ok) => {
      if (!ok || posed) return;
      posed = true;
      // (one breath of the idle, then still: a statue doesn’t breathe)
      statue.tick(0.4);
      const head = statue.bone('Head');
      if (head) {
        const diadem = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.012, 6, 20), kit.paint('#d8b450', { rough: 0.25, metal: 1 }));
        diadem.rotation.x = Math.PI / 2;
        diadem.position.y = 0.09;
        diadem.scale.setScalar(1 / Math.max(1e-3, head.getWorldScale(new THREE.Vector3()).x));
        head.add(diadem);
      }
    });
    group.add(statue.group);
    const hour = props.hour ?? 21;
    return {
      fires: [{ at: fireAt, w: 0.7, h: 0.5, tongues: 3 }],
      board: { w: 1.75, h: 1.12, at: [bx, 1.62, bz], ry: ds.ry },
      rug: { colours: ['#18204a', BRONZE, '#0e1430'], r: 4.2, at: [0, 0.01, 0] },
      tapers,
      // (the north side’s bare wall either side of the hearth, for pictures)
      hangs: [-2.7, 2.7].map((d) => ({ at: on3(hs, d, -0.02, 2.4), ry: hs.ry, w: 1.2, h: 1.5 })),
      live: [
        { step: (dt) => sound.step(dt), set: (p) => view.set(p) },
        {
          dispose() {
            books.dispose();
            overBooks.dispose();
            dome.dispose();
            domeMat.dispose();
            sky.dispose();
            view.dispose();
            statue.dispose();
            marble.dispose();
            hearthMarble.dispose();
            sound.dispose();
          },
        },
      ],
      doors: [
        {
          id: 'telescope',
          at: [0, R - 3.0],
          r: 1.0,
          verb: 'Look through',
          name: 'The telescope',
          act: () => {
            if (!night(hour)) return toast('Daylight, and nothing up there but a buzzard over the mountains. Come back after dark.');
            const seen = along(180, 30, { fov: 50 });
            toast(seen.length ? caption(seen) : `Low in the south: ${STARS[0].says}.`);
          },
        },
        {
          id: 'statue',
          at: [-4.8, 0.6],
          r: 1.1,
          verb: 'Read',
          name: 'The words on Rowena’s plinth',
          act: () => toast('Cut in the marble at her feet: “What you know is less than what you wonder.”'),
        },
        {
          id: 'seat',
          at: onSide(ws, 0, -1.0),
          r: 1.0,
          verb: 'Sit in',
          name: 'The window seat',
          act: () => toast(night(hour) ? 'The mountains are black against the stars, and the lake far below has the moon in it.' : 'The mountains go on and on into the west, snow on the far ones, cloud on the nearest.'),
        },
      ],
    };
  },
});

function on3(s, along, out, y) {
  const [x, z] = onSide(s, along, out);
  return [x, y, z];
}
