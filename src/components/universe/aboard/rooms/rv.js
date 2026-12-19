// The RV's coach, built: rvPlan.js's rooms as a 1980s Class A coach of the site's own design, at the measured inside
// (2.30 m wide, 1.98 m high). Every surface a scanned material laid in metres (cedar panelling, old linoleum in the
// galley and the wet bay, carpet in the saloon and the bedroom, wood cabinets with rounded corners, fabric cushions,
// almond appliances, a steel sink), lit only by its fittings: 12 V incandescent domes in the ceiling (about 2,700 K),
// a strip under the galley's cabinets and two reading lamps over the bed. The windows look out on the stars.
// Contact shading is baked into the built meshes once, off the page's thread, as the Falcon's and the Destroyer's are.
// The finishes are told apart by their sheen as a photograph of one would show them: a sun-faded carpet that sheds no
// highlight, waxed old linoleum with a soft one, satin wood-grain cabinets, almond appliances in paint (a dielectric,
// not a metal) and a brushed stainless sink. The domes fall off gently (LAMP_DECAY) and the carpet under the saloon's
// and the bedroom's sends a warm bounce back up (./bounce.js), so the corners hold light without the domes clipping;
// dust drifts through their shafts (RV_MOTES); and as it is first drawn, the coach is taken as its own reflection
// (./reflect.js), so the sink, the lino and the fridge mirror the lamps and the panelling.
//
//   plan (rvPlan.js's RV), buildInside({ tier }) → Promise<{ root, lamps, sun, glass, solids, aim, ao, dispose }>,
//   airOf({ lamps }) → the beams and haze the walk's picture puts under the ceiling lamps
//   MATERIALS: where each finish's scan comes from and how big one tile is, in metres   (pure)
//   LAMPS: the fittings, each a row: where, its colour, power and reach, and the floor it bounces off (pure)
//   FLOORS: each floor's linear albedo (its scan's mean times its tint), for a bounce          (pure)
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { boxUV, bakeStationAO, withAO } from "../../stationFinish";
import { teachFinish } from "../../../../lib/three/light/finish";
import { liftFor } from "../../../../lib/three/light/aoBake";
import { gltfLoader } from "../../../../lib/three/gltf";
import { COACH, RV } from "./rvPlan";
import { airOf } from "./air";
import { bounceOf } from "./bounce";
import { roomProbe } from "./reflect";

export const plan = RV;
export { airOf };
// (the coach's lamps were set under the picture's one exposure, not the walk's own: its air says so)
export const RV_EXPOSURE = 1;
// (an old coach's dust in the domes' shafts, a little brighter than the picture's own 0.9)
export const RV_MOTES = 1.15;
// (the domes' fall-off: three's own inverse square. 1.6, gentler, was for the light the cream panelling and the
// ceiling send round a room 2.3 m across, which three's lights stop short of; that light is carried twice over now,
// by the room's cube (./reflect.js, every lit finish's envMap) and by the carpet's bounce (./bounce.js) under the
// saloon's and the bedroom's domes, and at 1.6 the domes over-lit the far walls and the doorway, the rear bulkhead,
// the passage's ceiling and the refrigerator's front clipped to white at Ultra (2026-12-19))
export const LAMP_DECAY = 2;
// (the cube's share: the coach's light off its panelling, at 0.4 of what the cube sees, the rest being the lamps'
// and the bounces' already; at 1 it lit every finish a second time over)
export const RV_PROBE = 0.4;

const W = COACH.width / 2;
const H = COACH.height;
const L = COACH.length;

// (each from public/cc0/materials or public/hq/tex, credited there; `tile`: metres a repeat; `tint`: a linear multiply,
// or with `plain` the colour itself, the scan giving only its relief and roughness: a red enamel's scan made almond;
// `matte`: the row's roughness throughout, a cloth that sheds no highlight; `bump`: the scan's relief scaled, a smooth
// enamel's dents damped so a lamp beside it leaves no glitter)
export const MATERIALS = Object.freeze({
  panel: {
    at: "/cc0/materials/rv-wall",
    tile: 1.2,
    tint: [0.78, 0.62, 0.46],
    rough: 0.62,
  },
  lino: {
    at: "/cc0/materials/rv-floor",
    tile: 1.6,
    tint: [0.92, 0.86, 0.74],
    rough: 0.36,
  },
  carpet: {
    at: "/hq/tex/m64-carpet",
    small: "-512",
    tile: 0.9,
    tint: [0.46, 0.34, 0.24],
    rough: 0.95,
  },
  wood: {
    at: "/cc0/materials/rv-bench",
    tile: 0.8,
    tint: [0.95, 0.74, 0.54],
    rough: 0.78,
  },
  fabric: {
    at: "/hq/tex/carbon",
    small: "-256",
    tile: 0.35,
    tint: [0.62, 0.36, 0.2],
    rough: 0.95,
    plain: true,
    matte: true,
  },
  ceiling: {
    at: "/hq/tex/m64-plaster",
    small: "-512",
    tile: 1.4,
    tint: [0.84, 0.8, 0.72],
    rough: 0.85,
  },
  almond: {
    at: "/hq/tex/painted-metal",
    small: "-512",
    tile: 1.0,
    tint: [0.72, 0.64, 0.5],
    rough: 0.62,
    metal: 0,
    plain: true,
    bump: 0.35,
  },
  steel: {
    at: "/hq/tex/brushed-steel",
    small: "-256",
    tile: 0.6,
    tint: [0.67, 0.64, 0.6],
    rough: 0.26,
    metal: 1,
  },
  rubber: {
    at: "/hq/tex/rubber-tiles",
    small: "-512",
    tile: 0.5,
    tint: [0.05, 0.05, 0.05],
    rough: 0.8,
  },
});

const WARM = 0xffc38a; // (about 2,700 K: an incandescent 12 V bulb)
export const FLOORS = Object.freeze({
  carpet: Object.freeze([0.21, 0.155, 0.11]),
  lino: Object.freeze([0.5, 0.47, 0.41]),
});
export const LAMPS = Object.freeze([
  {
    id: "saloon-fore",
    at: [0, H - 0.04, 0.9],
    colour: WARM,
    power: 1.6,
    reach: 3.6,
    dome: 0.16,
    bounce: "carpet",
  },
  {
    id: "saloon-aft",
    at: [0, H - 0.04, 2.5],
    colour: WARM,
    power: 1.6,
    reach: 3.6,
    dome: 0.16,
    bounce: "carpet",
  },
  {
    id: "passage",
    at: [-0.45, H - 0.04, 3.95],
    colour: WARM,
    power: 1.1,
    reach: 2.4,
    dome: 0.12,
  },
  {
    id: "shower",
    at: [0.72, H - 0.04, 3.95],
    colour: 0xffe2c4,
    power: 1.0,
    reach: 2.2,
    dome: 0.12,
  },
  {
    id: "bedroom",
    at: [0, H - 0.04, 5.6],
    colour: WARM,
    power: 1.3,
    reach: 3.4,
    dome: 0.16,
    bounce: "carpet",
  },
  {
    id: "galley-strip",
    // (flush under the kerb-side overhead cabinet, whose underside is at H - 0.21 - 0.19, over the counter)
    at: [W - 0.22, H - 0.405, 2.1],
    colour: 0xffd6a8,
    power: 0.7,
    reach: 1.6,
    strip: [0.04, 1.4],
  },
  {
    id: "read-port",
    at: [-0.95, 1.12, 6.35],
    colour: WARM,
    power: 0.45,
    reach: 1.4,
    dome: 0.06,
  },
  {
    id: "read-star",
    at: [0.95, 1.12, 6.35],
    colour: WARM,
    power: 0.45,
    reach: 1.4,
    dome: 0.06,
  },
]);

// the fittings that are models: Sketchfab, CC Attribution, credited in public/cc0/README.md; each stood on the floor
// at `at`, turned `turn` about the up axis (its front to the aisle: +z in the file, but the refrigerator's doors are
// on its +x); `cutout`: a file whose finish is marked see-through only for its holes, drawn solid with the holes cut,
// and `pane` a smoked glass laid over the hole in the file's own frame, `at` its centre and `size` its width and height
export const FITTINGS = Object.freeze([
  {
    id: "fridge",
    file: "/models/universe/aboard/rv-fridge.glb",
    at: [1.15 - 0.3, 0, 3.07], // (0.6 m along the coach, between the galley's end and the wet bay's wall at 3.375)
    turn: Math.PI,
  },
  {
    id: "sofa",
    file: "/models/universe/aboard/rv-sofa.glb",
    at: [-1.15 + 0.33, 0, 2.75],
    turn: Math.PI / 2,
  },
  {
    id: "dinette",
    file: "/models/universe/aboard/rv-dinette.glb",
    at: [-1.15 + 0.57, 0, 1.05],
    turn: Math.PI / 2,
  },
  {
    id: "galley",
    file: "/models/universe/aboard/rv-galley.glb",
    at: [1.15 - 0.31, 0, 1.97], // (1.6 m: from just aft of the door to the refrigerator)
    turn: -Math.PI / 2,
    cutout: true,
    pane: { at: [0.493, 0.431, 0.254], size: [0.592, 0.426] }, // (the oven door's window)
  },
  {
    id: "vanity",
    file: "/models/universe/aboard/rv-vanity.glb",
    at: [-1.15 + 0.25, 0, 3.95],
    turn: Math.PI / 2,
  },
  {
    id: "bed",
    file: "/models/universe/aboard/rv-bed.glb",
    at: [0, 0, 5.75],
    turn: Math.PI / 2,
  },
]);
async function loadFitting(f) {
  try {
    const gltf = await gltfLoader().loadAsync(
      `${import.meta.env.BASE_URL}${f.file.slice(1)}`,
    );
    const o = gltf.scene;
    o.rotation.y = f.turn;
    o.position.set(...f.at);
    o.updateMatrixWorld(true);
    o.userData.height = new THREE.Box3()
      .setFromObject(o)
      .getSize(new THREE.Vector3()).y;
    o.traverse((m) => {
      if (!m.isMesh) return;
      m.castShadow = m.receiveShadow = true;
      // (a blended finish writes no depth, so one mesh draws its inside over its own casing: the oven's racks)
      if (f.cutout)
        for (const mat of [].concat(m.material))
          [mat.transparent, mat.depthWrite, mat.alphaTest] = [false, true, 0.5];
    });
    if (f.pane) {
      const glass = new THREE.Mesh(
        new THREE.PlaneGeometry(...f.pane.size),
        new THREE.MeshPhysicalMaterial({
          color: 0x1a1612,
          roughness: 0.04,
          metalness: 0,
          transparent: true,
          opacity: 0.62,
          depthWrite: false,
        }),
      );
      glass.position.set(...f.pane.at);
      o.add(glass);
    }
    return o;
  } catch {
    return null;
  }
}

const base = () => import.meta.env.BASE_URL.replace(/\/$/, "");
async function loadFinish(loader, row, cheap) {
  const cut = cheap && row.small ? row.small : "";
  const isCc0 = row.at.startsWith("/cc0");
  const files = isCc0
    ? ["color.webp", "normal.webp", "arm.webp"]
    : [`color${cut}.webp`, `normal${cut}.jpg`, `arm${cut}.jpg`];
  const [map, normalMap, arm] = await Promise.all(
    files.map((f) =>
      loader.loadAsync(`${base()}${row.at}/${f}`).catch(() => null),
    ),
  );
  for (const t of [map, normalMap, arm])
    if (t)
      [t.wrapS, t.wrapT, t.anisotropy] = [
        THREE.RepeatWrapping,
        THREE.RepeatWrapping,
        8,
      ];
  if (map) map.colorSpace = THREE.SRGBColorSpace;
  if (row.plain) map?.dispose();
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color(...row.tint),
    map: row.plain ? null : map,
    normalMap,
    normalScale: new THREE.Vector2(row.bump ?? 1, row.bump ?? 1),
    roughness: row.rough,
    metalness: row.metal ?? 0,
  });
  // (the scans' packed occlusion, roughness and metal: their roughness and occlusion read, their metal left to the row)
  if (arm)
    [m.roughnessMap, m.aoMap, m.aoMapIntensity] = [
      row.matte ? null : arm,
      arm,
      0.6,
    ];
  m.name = `rv-${row.at.split("/").pop()}`;
  return m;
}

export async function buildInside({ tier = "high" } = {}) {
  const cheap = tier === "low" || tier === "mid";
  const loader = new THREE.TextureLoader();
  const names = Object.keys(MATERIALS);
  const made = await Promise.all(
    names.map((n) => loadFinish(loader, MATERIALS[n], cheap)),
  );
  const M = Object.fromEntries(names.map((n, i) => [n, made[i]]));
  const root = new THREE.Scene();
  root.name = "rv-inside";
  const parts = new Map(); // material → geometries, laid in metres and merged to one mesh a finish

  const add = (mat, g, [x, y, z], turn = 0) => {
    g = g.toNonIndexed?.() ?? g;
    if (turn) g.rotateY(turn);
    g.translate(x, y, z);
    boxUV(g, MATERIALS[names.find((n) => M[n] === mat)]?.tile ?? 1);
    g.setAttribute("uv1", g.attributes.uv);
    if (!parts.has(mat)) parts.set(mat, []);
    parts.get(mat).push(g);
  };
  const box = (mat, [w, h, d], at, turn) =>
    add(mat, new THREE.BoxGeometry(w, h, d), at, turn);
  const soft = (mat, [w, h, d], at, r = 0.03, turn) =>
    add(
      mat,
      new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2)),
      at,
      turn,
    );
  // a wall from z0 to z1 at x, with openings [z0, z1, y0, y1] cut out
  const sideWall = (x, z0, z1, holes) => {
    const t = 0.04;
    const cuts = [...holes].sort((a, b) => a[0] - b[0]);
    let from = z0;
    for (const [a, b, y0, y1] of cuts) {
      if (a > from) box(M.panel, [t, H, a - from], [x, H / 2, (from + a) / 2]);
      if (y0 > 0) box(M.panel, [t, y0, b - a], [x, y0 / 2, (a + b) / 2]);
      if (y1 < H)
        box(M.panel, [t, H - y1, b - a], [x, (y1 + H) / 2, (a + b) / 2]);
      from = b;
    }
    if (z1 > from) box(M.panel, [t, H, z1 - from], [x, H / 2, (from + z1) / 2]);
  };
  // a partition across the coach at z, from x0 to x1, with door gaps [x0, x1]
  const across = (z, x0, x1, gaps, mat = M.panel) => {
    let from = x0;
    for (const [a, b] of gaps) {
      if (a > from) box(mat, [a - from, H, 0.05], [(from + a) / 2, H / 2, z]);
      box(mat, [b - a, H - 1.88, 0.05], [(a + b) / 2, (1.88 + H) / 2, z]); // (the header over the door)
      from = b;
    }
    if (x1 > from) box(mat, [x1 - from, H, 0.05], [(from + x1) / 2, H / 2, z]);
  };
  const glass = [];
  const pane = (w, h, at, turn) => {
    const g = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshPhysicalMaterial({
        color: 0x9fb2b8,
        roughness: 0.05,
        transmission: 0.92,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      }),
    );
    g.position.set(...at);
    g.rotation.y = turn;
    glass.push(g);
    root.add(g);
  };

  // ── the shell: floors, ceiling, walls with their windows and the door ──
  box(M.carpet, [2 * W, 0.02, 3.4], [0, -0.01, 1.7]);
  box(M.lino, [2 * W, 0.02, 1.1], [0, -0.01, 3.95]);
  box(M.carpet, [2 * W, 0.02, L - 4.5], [0, -0.01, (4.5 + L) / 2]);
  box(M.rubber, [2 * W, 0.02, 1.7], [0, -0.01, -0.85]);
  box(M.ceiling, [2 * W, 0.03, L + 1.7], [0, H + 0.015, (L - 1.7) / 2]);
  // (roof ribs: the coach's frame showing as shallow soffits every 0.6 m, as an aluminium-framed body has them)
  for (let z = 0.3; z < L; z += 0.6)
    box(M.ceiling, [2 * W, 0.025, 0.05], [0, H - 0.0125, z]);
  const win = { lo: 0.95, hi: 1.52 };
  sideWall(-W - 0.02, -1.7, L, [
    [0.25, 1.85, win.lo, win.hi],
    [5.0, 6.1, win.lo, win.hi],
  ]);
  sideWall(W + 0.02, -1.7, L, [
    [0.35, 1.15, 0, 1.9],
    [1.4, 2.6, win.lo + 0.08, win.hi],
    [5.0, 6.1, win.lo, win.hi],
  ]);
  box(M.panel, [2 * W, H, 0.05], [0, H / 2, L + 0.025]);
  across(3.4, -W, W, [[-0.76, -0.14]]);
  across(4.5, -W, W, [[-0.76, -0.14]]);
  box(M.panel, [0.05, H, 1.1], [0.2 + 0.025, H / 2, 3.95]); // (the shower room's side, its door gap below)
  for (const [z0, z1, side] of [
    [0.25, 1.85, -1],
    [1.4, 2.6, 1],
    [5.0, 6.1, -1],
    [5.0, 6.1, 1],
  ]) {
    const x = side * (W + 0.005);
    pane(
      z1 - z0,
      win.hi - win.lo,
      [x, (win.lo + win.hi) / 2, (z0 + z1) / 2],
      (side * -Math.PI) / 2,
    );
    // a wood frame round each window and a woven shade half down
    for (const y of [win.lo, win.hi])
      soft(
        M.wood,
        [0.05, 0.04, z1 - z0 + 0.08],
        [x - side * 0.02, y, (z0 + z1) / 2],
        0.01,
      );
    soft(
      M.wood,
      [0.03, (win.hi - win.lo) * 0.42, z1 - z0],
      [x - side * 0.04, win.hi - (win.hi - win.lo) * 0.21, (z0 + z1) / 2],
      0.008,
    );
  }
  // the entry door: its panel, a small window, the grab handle
  soft(M.almond, [0.05, 1.86, 0.78], [W + 0.03, 0.95, 0.75], 0.015);
  pane(0.34, 0.42, [W + 0.0, 1.45, 0.75], -Math.PI / 2);
  add(M.steel, new THREE.CylinderGeometry(0.015, 0.015, 0.5, 10), [
    W - 0.06,
    1.15,
    0.32,
  ]);

  // ── the cab's back: the dash, the two seats (the wheel and the instruments are the cockpit lane's) ──
  soft(M.rubber, [2 * W, 0.95, 0.65], [0, 0.475, -1.375], 0.06);
  for (const x of [-0.55, 0.55]) {
    soft(M.fabric, [0.55, 0.12, 0.55], [x, 0.5, -0.85], 0.05);
    soft(M.fabric, [0.55, 0.7, 0.14], [x, 0.9, -0.55], 0.05);
    add(M.steel, new THREE.CylinderGeometry(0.06, 0.09, 0.42, 14), [
      x,
      0.22,
      -0.85,
    ]);
  }

  // the dinette, the galley, the refrigerator, the sofa, the vanity and the bed: Sketchfab models (FITTINGS), each placed by its
  // row; the shapes below stand in only for one that will not load
  const got = Object.fromEntries(FITTINGS.map((f, i) => [f.id, i]));
  const loaded = await Promise.all(FITTINGS.map((f) => loadFitting(f)));
  const model = (id) => loaded[got[id]];
  for (const o of loaded) if (o) root.add(o);
  // ── the saloon: the dinette to the road side, the galley and the refrigerator to the kerb side, the sofa aft ──
  if (!model("dinette")) {
    for (const [z, back] of [
      [0.43, 0.22],
      [1.67, 1.88],
    ]) {
      soft(M.wood, [0.65, 0.4, 0.42], [-W + 0.33, 0.2, z], 0.02);
      soft(M.fabric, [0.62, 0.1, 0.42], [-W + 0.33, 0.45, z], 0.04);
      soft(M.fabric, [0.62, 0.48, 0.1], [-W + 0.33, 0.74, back], 0.04);
    }
    soft(M.wood, [0.7, 0.035, 0.7], [-W + 0.37, 0.72, 1.05], 0.012);
    add(M.steel, new THREE.CylinderGeometry(0.03, 0.03, 0.7, 12), [
      -W + 0.5,
      0.35,
      1.05,
    ]);
  }
  if (!model("galley")) {
    soft(M.wood, [0.6, 0.86, 1.6], [W - 0.3, 0.43, 2.1], 0.015);
    soft(M.almond, [0.62, 0.035, 1.62], [W - 0.31, 0.88, 2.1], 0.01);
    soft(M.steel, [0.42, 0.02, 0.36], [W - 0.33, 0.895, 1.75], 0.02);
    soft(M.rubber, [0.5, 0.02, 0.5], [W - 0.33, 0.9, 2.45], 0.01);
  }
  const fridge = model("fridge");
  if (fridge)
    soft(
      M.wood,
      [0.6, H - fridge.userData.height - 0.02, 0.6],
      [W - 0.3, (H + fridge.userData.height) / 2, FITTINGS[got.fridge].at[2]],
      0.02,
    ); // (the cabinet over it)
  else soft(M.almond, [0.6, 1.82, 0.5], [W - 0.3, 0.91, 3.15], 0.02);
  if (!model("sofa")) {
    soft(M.wood, [0.5, 0.3, 1.3], [-W + 0.25, 0.15, 2.75], 0.02);
    soft(M.fabric, [0.5, 0.14, 1.3], [-W + 0.25, 0.37, 2.75], 0.05);
  }
  // overhead cabinets the length of the saloon (not over the door), rounded, with their doors
  for (const [x, z0, z1] of [
    [-W + 0.18, 0, 3.35],
    [W - 0.18, 1.2, 2.85],
  ]) {
    soft(M.wood, [0.36, 0.38, z1 - z0], [x, H - 0.21, (z0 + z1) / 2], 0.04);
    for (let z = z0 + 0.05; z < z1 - 0.3; z += 0.42)
      soft(M.wood, [0.36 + 0.02, 0.32, 0.38], [x, H - 0.21, z + 0.19], 0.03);
  }

  // ── the wet bay: the vanity in the passage, the shower room's tray and walls ──
  if (!model("vanity"))
    soft(M.wood, [0.45, 0.8, 1.0], [-W + 0.225, 0.4, 3.95], 0.015);
  box(M.almond, [0.02, 0.6, 0.8], [-W + 0.01, 1.3, 3.95]); // (the mirror's backing)
  soft(M.almond, [0.88, 0.12, 1.0], [0.68, 0.06, 3.95], 0.03); // (the moulded tray)
  for (const z of [3.42, 4.48])
    box(M.almond, [0.9, 1.7, 0.02], [0.68, 0.97, z]);

  // ── the bedroom: the bed with its mattress and blanket, wardrobes either side of its head ──
  if (!model("bed")) soft(M.fabric, [1.4, 0.55, 1.6], [0, 0.275, 5.8], 0.07);
  for (const x of [-0.85, 0.85])
    soft(M.wood, [0.6, H - 0.02, 0.5], [x * 1.05, H / 2, L - 0.25], 0.03);
  for (const x of [-W + 0.18, W - 0.18])
    soft(M.wood, [0.36, 0.36, 1.4], [x, H - 0.2, 5.6], 0.04);

  // ── merged: one mesh a finish, each with its contact shading baked in ──
  const shaded = [];
  for (const [mat, list] of parts) {
    const mesh = new THREE.Mesh(withAO(mergeGeometries(list, false)), mat);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    root.add(mesh);
    shaded.push(mesh);
    for (const g of list) g.dispose();
  }

  // ── the fittings: each lamp a lit face and its light ──
  const lamps = [];
  const faces = new Set();
  for (const f of LAMPS) {
    const face = new THREE.MeshStandardMaterial({
      color: 0xfff1de,
      emissive: f.colour,
      emissiveIntensity: 2.4,
      roughness: 0.6,
    });
    faces.add(face);
    const shape = f.strip
      ? new THREE.BoxGeometry(f.strip[0], 0.02, f.strip[1])
      : new THREE.SphereGeometry(
          f.dome,
          20,
          10,
          0,
          Math.PI * 2,
          0,
          Math.PI / 2,
        ).rotateX(Math.PI);
    const lit = new THREE.Mesh(shape, face);
    lit.position.set(...f.at);
    root.add(lit);
    const light = new THREE.PointLight(
      f.colour,
      cheap ? f.power * 1.3 : f.power,
      f.reach,
      LAMP_DECAY,
    );
    light.position.set(
      f.at[0],
      f.at[1] - (f.strip ? 0.03 : f.dome * 0.6),
      f.at[2],
    );
    light.name = f.id;
    root.add(light);
    lamps.push(light);
    if (f.bounce) {
      const c = new THREE.Color(f.colour);
      const b = bounceOf(
        { at: f.at, colour: [c.r, c.g, c.b], power: f.power, reach: f.reach },
        { floor: 0, albedo: FLOORS[f.bounce] },
      );
      const back = new THREE.PointLight(
        new THREE.Color(...b.colour),
        b.power,
        b.reach,
        b.decay,
      );
      back.position.set(...b.at);
      back.name = `${f.id}-bounce`;
      back.userData.bounce = true;
      root.add(back);
      lamps.push(back);
    }
  }

  // ── outside the glass: the stars and the system's star, where the key comes from ──
  const n = cheap ? 1500 : 4000;
  const pos = new Float32Array(n * 3);
  let seed = 11;
  const rnd = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < n; i++) {
    const u = rnd() * 2 - 1;
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(1 - u * u);
    pos.set([Math.cos(a) * r * 300, u * 300, Math.sin(a) * r * 300], i * 3);
  }
  const starG = new THREE.BufferGeometry().setAttribute(
    "position",
    new THREE.BufferAttribute(pos, 3),
  );
  const stars = new THREE.Points(
    starG,
    new THREE.PointsMaterial({
      size: 1.5,
      sizeAttenuation: false,
      color: 0xdfe6ff,
      depthWrite: false,
    }),
  );
  stars.frustumCulled = false;
  root.add(stars);
  const star = new THREE.Mesh(
    new THREE.CircleGeometry(3, 32),
    new THREE.MeshBasicMaterial({ color: 0xfff3e0 }),
  );
  star.material.color.multiplyScalar(40);
  root.add(star);
  const sun = new THREE.DirectionalLight(0xfff4e6, 1);
  sun.position.set(20, 10, 2);
  sun.target.position.set(0, 1, 2);
  root.add(sun, sun.target);

  let probe = null;
  // (taught before the bake, so the coach's programs are made once: falconBuild.js's way)
  for (const o of shaded)
    teachFinish(o.material, {
      ao: true,
      lift: liftFor(o.geometry.userData.aoMean ?? 1),
    });
  const ao = bakeStationAO(root, { reach: 0.5 });

  return {
    root,
    lamps,
    sun,
    glass,
    ao,
    air: airOf({ lamps }, { exposure: RV_EXPOSURE, motes: RV_MOTES }),
    // (the coach as its own reflection, from the aisle at the galley: worn black as it is built, taken as it is first
    // drawn, the star's disc left out of it; falconWalk.js calls both. RV_PROBE: the panelling's light carried by
    // the lamps, the bounces and the cube at once, so the cube carries only its share)
    reflect(renderer) {
      if (probe) return true;
      probe = roomProbe(renderer, {
        tier,
        skip: new Set([...faces, star.material]),
        intensity: RV_PROBE,
        under: root,
      });
      return Boolean(probe);
    },
    mirror: () => Boolean(probe?.take(root, [0, 1.3, 2.4], { hide: [star] })),
    solids: [],
    aim(dir) {
      star.position.set(dir.x * 280, dir.y * 280, 2 + dir.z * 280);
      star.lookAt(0, 1, 2);
      sun.position.set(dir.x * 20, dir.y * 20, 2 + dir.z * 20);
    },
    dispose() {
      probe?.dispose();
      root.traverse((o) => {
        o.geometry?.dispose?.();
        for (const m of [].concat(o.material ?? [])) {
          for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
          m.dispose?.();
        }
      });
    },
  };
}
