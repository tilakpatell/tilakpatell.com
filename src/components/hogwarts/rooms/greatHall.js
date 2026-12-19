// The Great Hall (the design’s §4.4): the hall at the films’ size, its four
// long tables and their benches, the plates and goblets that fill at the
// feast, the high table on its dais with the Headmaster’s gold chair, the
// golden owl lectern, the floating candles, the enchanted ceiling (the
// world’s own sky on the vault: it rains above the tables when it rains),
// the house banners, two great fireplaces, the leaded windows lit by the
// hour, the great doors, the four hourglasses counting the points and, in
// Christmas week, the twelve trees. The room’s plan is ./plan/greatHall.js.
//
// A room for rooms/index.js (./host.js says the shape): { id, name, build(rt, ctx) → room }
//   ctx: { house, tier, renderer, props: { points, christmas, feast, sky, hour, people }, load(url) }
//   room: { id, name, group, spawn, colliders, floors, doors, places, bounds, floorAt,
//     plan, poses, cheer(house), step(dt, ctx), set(props), info(), dispose() }
//   set({ points, settle, christmas, feast, cup, sky, hour }): what changes while you are in it
//   (cup: the house the House Cup went to; the banners all in its colours, the
//   leaving feast’s hall; null to give each table its own again)
//   (sky: ceiling.js’s skyAt() shape, from the grounds’ clock; hour alone works too)

import * as THREE from 'three';
import { registerSpeaker } from '../play/speakers';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { createRoomKit, countOf, instanced } from './kit';
import { HALL, HIGH_TABLE, hallPlan, seatLift } from './plan/greatHall';
import { LEATHERS } from './parts/shelves';
import { createCandles } from './candles';
import { dressHall, urlOf, waxOf } from './hallModels';
import { createCeiling, skyAt } from './ceiling';
import { createHourglasses } from './hourglasses';
import { createBanners } from './banners';
import { createWindows } from './parts/glass';
import { createGodrays } from './parts/godrays';
import { createFlames, createPools, createShades, createWashes } from './parts/light';
import { cresset, hallShell } from './hallShell';
import { createFire } from './parts/fire';
import { roomEnv, wearEnv } from './parts/env';
import { bench, chair, fireplace, lectern, stool, table, throne } from './parts/furniture';
import { createCrowd } from '../cast/crowd';
import { CROWD, figure } from '../cast/figures';
import { createCastBudget } from '../cast/budget';
import { hallPictures } from './hallPictures';
import { hangPictures } from './paintings/hung';

// At night the candles warm the tables and the moon picks out the stone from the side.
const HEMI_NIGHT = 0xffdfc2;
const MOON = 0.21;
const STONE_COOL = [
  ['ashlar', [0.75, 0.84, 1.04]],
  ['freestone', [0.73, 0.84, 1.06]],
  ['flags', [0.84, 0.9, 1.04]],
];

const W = HALL.width / 2;
const L = HALL.length / 2;

// a branched candlestick: a stem on a foot, arms out to cups, a candle in each; → where the flames are
function candelabrum(kit, { at, arms = 5, h = 0.6, spread = 0.26, mat = 'gold' }) {
  const [x, y, z] = at;
  const flames = [];
  kit.cyl(mat, x, y, z, h * 0.16, h * 0.2, h * 0.05, { seg: 12 });
  kit.cyl(mat, x, y + h * 0.05, z, h * 0.035, h * 0.06, h * 0.75, { seg: 8 });
  kit.add(mat, new THREE.SphereGeometry(h * 0.07, 8, 6), { at: [x, y + h * 0.45, z] });
  for (let i = 0; i < arms; i++) {
    const k = arms === 1 ? 0 : i / (arms - 1) - 0.5;
    const ax = x + k * 2 * spread;
    const top = y + h * (0.86 - Math.abs(k) * 0.24);
    if (Math.abs(k) > 1e-3) kit.add(mat, new THREE.TorusGeometry(Math.abs(k) * spread, h * 0.02, 5, 10, Math.PI), { at: [x + k * spread, y + h * 0.62, z], rz: Math.PI });
    if (Math.abs(k) > 1e-3) kit.cyl(mat, ax, y + h * 0.62, z, h * 0.018, h * 0.018, top - 0.03 - (y + h * 0.62), { seg: 6 });
    kit.cyl(mat, ax, top - 0.03, z, h * 0.05, h * 0.03, 0.03, { seg: 8 });
    kit.cyl('wax', ax, top, z, 0.016, 0.018, 0.16, { seg: 6 });
    flames.push([ax, top + 0.16, z]);
  }
  return flames;
}

// the house tables, their benches and the staff’s chairs, in a kit of their
// own: what stands until the models are in (./hallModels.js), then hidden
function standIns(kit, plan) {
  const { table: t, bench: b } = HALL;
  for (const tb of plan.tables) table(kit, { at: [tb.x, 0, (tb.z0 + tb.z1) / 2], len: tb.z1 - tb.z0, w: t.width, top: t.top });
  for (const bn of plan.benches) bench(kit, { at: [bn.x, 0, (bn.z0 + bn.z1) / 2], len: bn.z1 - bn.z0, seat: b.top });
  for (const s of plan.staff) if (!s.gold) chair(kit, { at: [s.at[0], HALL.dais.height, s.at[2]], ry: 0, back: 1.4 });
}

function furnish(kit, plan) {
  // the high table across the dais, its cloth falling in folds to the floor on the hall’s side, a gold hem
  const y = HALL.dais.height;
  table(kit, { at: [0, y, plan.staffZ], ry: Math.PI / 2, len: 17.4, w: 1.2, top: 0.8 });
  const cloth = new THREE.PlaneGeometry(17.5, 0.76, 220, 4);
  const cp = cloth.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    const hang = 0.5 - cp.getY(i) / 0.76; // 0 at the table’s edge … 1 at the hem
    cp.setZ(i, (Math.sin(cp.getX(i) * 9.5) * 0.045 + Math.sin(cp.getX(i) * 23) * 0.012) * (0.25 + hang * 0.75));
  }
  cloth.computeVertexNormals();
  kit.add(kit.cloth('#5a1730', { rough: 0.92, side: THREE.DoubleSide, sheen: 0.45 }), cloth, { at: [0, y + 0.44, plan.staffZ + 0.66] });
  kit.box(kit.cloth('#5a1730', { rough: 0.92, sheen: 0.45 }), 0, y + 0.8, plan.staffZ, 17.5, 0.012, 1.3);
  kit.box(kit.paint('#c9a24a', { rough: 0.45, metal: 0.7 }), 0, y + 0.07, plan.staffZ + 0.7, 17.5, 0.05, 0.02);
  // two branched candlesticks on it, and a tall iron stand of candles at each end of the dais
  const lit = [];
  for (const x of [-4.75, 4.75]) lit.push(...candelabrum(kit, { at: [x, y + 0.812, plan.staffZ + 0.1], arms: 5, h: 0.62, mat: 'gold' }));
  for (const x of [-9, 9]) lit.push(...candelabrum(kit, { at: [x, y, plan.staffZ + 1.9], arms: 7, h: 2.3, spread: 0.42, mat: 'iron' }));
  // (the Headmaster’s gold chair; the others are the stand-ins’ and the models’)
  for (const s of plan.staff) if (s.gold) throne(kit, { at: [s.at[0], y, s.at[2]], ry: 0 });
  lectern(kit, { at: plan.lectern.at, ry: 0 });
  // the fireplaces (their fires are lit by the room)
  return { fires: plan.fire.map((f) => fireplace(kit, { at: f.at, ry: f.yaw, w: 2.6, h: 2.6 })), lit };
}

// the plates and goblets laid at every place; filled at the feast
function tableware(plan, { tier }) {
  const group = new THREE.Group();
  const places = plan.seats.filter((_, i) => tier !== 'low' || i % 2 === 0);
  // (on low the ware turns on fewer sides and the knives and forks are left in the kitchens: nobody on a
  // device that draws low sits close enough to count a goblet’s sides)
  const low = tier === 'low';
  const toTable = (s) => {
    const t = plan.tables.find((x) => x.house === s.house);
    const dir = Math.sign(t.x - s.at[0]);
    return { x: s.at[0] + dir * 0.62, z: s.at[2], dir };
  };
  const top = HALL.table.top;
  // (a dish with a rim and a well, mid and up: a flat disc of mirror gold at a seat's height showed the night
  // through the windows, one dark blue oval at every place)
  const plateGeo = low
    ? new THREE.CylinderGeometry(0.13, 0.1, 0.018, 7)
    : new THREE.LatheGeometry([[0, 0.004], [0.09, 0.0], [0.128, 0.017], [0.132, 0.02], [0.1, 0.01], [0, 0.008]].map(([r, y]) => new THREE.Vector2(r, y)), 12).translate(0, -0.009, 0);
  const gobletGeo = new THREE.LatheGeometry(
    [
      [0.0, 0],
      [0.045, 0],
      [0.045, 0.008],
      [0.008, 0.02],
      [0.008, 0.09],
      [0.042, 0.12],
      [0.05, 0.19],
      [0.046, 0.19],
    ].map(([r, y]) => new THREE.Vector2(r, y)),
    low ? 6 : 9,
  );
  const gold = new MeshStandardNodeMaterial({ color: new THREE.Color('#d2a94c'), roughness: 0.3, metalness: 1 });
  // (the plates a burnished gold, not a mirror: lit by the candles, not by what the window shows)
  const plateGold = low ? gold : new MeshStandardNodeMaterial({ color: new THREE.Color('#c9a04a'), roughness: 0.42, metalness: 0.8 });
  const plates = instanced(plateGeo, plateGold, places.map((s) => ({ at: [toTable(s).x, top + 0.009, toTable(s).z] })));
  const goblets = instanced(gobletGeo, gold, places.map((s) => { const p = toTable(s); return { at: [p.x - p.dir * 0.05, top, p.z + 0.22] }; }));
  // the feast: the plates heaped, the goblets brimming with pumpkin juice, dishes down the tables
  const heapGeo = new THREE.SphereGeometry(0.1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  const food = new MeshStandardNodeMaterial({ color: 0xffffff, roughness: 0.75 });
  const heaps = instanced(heapGeo, food, places.map((s) => ({ at: [toTable(s).x, top + 0.018, toTable(s).z], s: [1, 0.55, 1] })), { colours: ['#b5793a', '#c99a4a', '#8e5a2c', '#d8b070', '#a0603a'] });
  const juiceGeo = new THREE.CircleGeometry(0.044, 12).rotateX(-Math.PI / 2);
  const juice = new MeshStandardNodeMaterial({ color: new THREE.Color('#e07a1c'), roughness: 0.2 });
  const juices = instanced(juiceGeo, juice, places.map((s) => { const p = toTable(s); return { at: [p.x - p.dir * 0.05, top + 0.17, p.z + 0.22] }; }));
  const dishes = [];
  for (const t of plan.tables) for (let z = t.z0 + 1.5; z < t.z1 - 1; z += 2.6) dishes.push({ at: [t.x, top + 0.02, z], s: [1, 0.9, 1.4], ry: z * 0.3 });
  const dishGeo = new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const roast = new MeshStandardNodeMaterial({ color: 0xffffff, roughness: 0.6 });
  const roasts = instanced(dishGeo, roast, dishes, { colours: ['#8a4a22', '#b06a2a', '#c8a050', '#6a3a1a'] });
  // what is always on the tables: a knife and a fork at each place, a bowl at every third, tall jugs down the middle
  const silver = new MeshStandardNodeMaterial({ color: new THREE.Color('#b9bcc2'), roughness: 0.32, metalness: 1 });
  const knife = new THREE.BoxGeometry(0.014, 0.004, 0.2);
  const cutlery = instanced(knife, silver, (low ? [] : places).flatMap((s) => { const p = toTable(s); return [{ at: [p.x + p.dir * 0.02, top + 0.004, p.z - 0.17], ry: 0.08 }, { at: [p.x + p.dir * 0.02, top + 0.004, p.z + 0.36], ry: -0.06 }]; }));
  const bowlGeo = new THREE.LatheGeometry([[0.0, 0.004], [0.06, 0.004], [0.075, 0.012], [0.11, 0.07], [0.115, 0.075], [0.1, 0.07], [0.065, 0.02], [0, 0.016]].map(([r, y]) => new THREE.Vector2(r, y)), low ? 6 : 9);
  const pewter = new MeshStandardNodeMaterial({ color: new THREE.Color('#8f9296'), roughness: 0.42, metalness: 0.9 });
  const bowls = instanced(bowlGeo, pewter, places.filter((_, i) => i % 3 === 0).map((s) => { const p = toTable(s); return { at: [p.x + p.dir * 0.3, top, p.z + 0.05] }; }));
  const jugGeo = new THREE.LatheGeometry([[0, 0], [0.07, 0], [0.085, 0.02], [0.1, 0.12], [0.085, 0.22], [0.055, 0.3], [0.06, 0.36], [0.075, 0.38], [0.065, 0.38], [0.05, 0.36]].map(([r, y]) => new THREE.Vector2(r, y)), low ? 7 : 10);
  const jugs = instanced(jugGeo, gold, plan.tables.flatMap((t) => { const out = []; for (let z = t.z0 + 2.8; z < t.z1 - 1; z += 2.6) out.push({ at: [t.x + (Math.round(z) % 2 ? 0.08 : -0.08), top, z] }); return out; }));
  const always = [cutlery, bowls, jugs];
  const feast = [heaps, juices, roasts];
  for (const m of feast) m.visible = false;
  group.add(plates, goblets, ...always, ...feast);
  return {
    group,
    feast(on) {
      for (const m of feast) m.visible = Boolean(on);
    },
    dispose() {
      for (const m of [plates, goblets, ...always, ...feast]) m.dispose?.();
      for (const g of [plateGeo, gobletGeo, heapGeo, juiceGeo, dishGeo, knife, bowlGeo, jugGeo]) g.dispose();
      for (const m of new Set([gold, plateGold, food, juice, roast, silver, pewter])) m.dispose();
    },
  };
}

// the twelve trees at Christmas: the kit’s pines, dressed in baubles and little lights
function christmas(plan, { load }) {
  const group = new THREE.Group();
  group.visible = false;
  const lights = [];
  const baubleGeo = new THREE.SphereGeometry(0.11, 8, 6);
  const baubleMat = new MeshStandardNodeMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.6 });
  const spots = [];
  let s = 41;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (const t of plan.trees) {
    for (let i = 0; i < 26; i++) {
      const y = 0.8 + rnd() * 5.6;
      const r = (1 - y / 7.2) * 1.9;
      const a = rnd() * Math.PI * 2;
      spots.push({ at: [t.at[0] + Math.cos(a) * r, y, t.at[2] + Math.sin(a) * r] });
    }
  }
  const baubles = instanced(baubleGeo, baubleMat, spots, { colours: ['#c0182a', '#d4ac4f', '#1f6b3e', '#2353d6', '#e8e8f0'] });
  group.add(baubles);
  // (a pine of the kit stood at each spot once it loads; until then the baubles hang on nothing)
  const trees = [];
  // (the MegaKit keeps its five pines in one file, each a node by its name)
  Promise.resolve(load?.('/kit/naturemega/pine.glb'))
    .then((gltf) => {
      const pine = gltf?.scene?.getObjectByName('Pine_3');
      if (!pine) return;
      for (const t of plan.trees) {
        const tree = pine.clone(true);
        tree.position.set(0, 0, 0);
        tree.rotation.set(0, 0, 0);
        const box = new THREE.Box3().setFromObject(tree);
        const k = (7.4 * t.s) / Math.max(0.1, box.max.y - box.min.y);
        tree.scale.setScalar(k);
        tree.position.set(t.at[0], -box.min.y * k, t.at[2]);
        group.add(tree);
        trees.push(tree);
      }
    })
    .catch(() => {});
  return {
    group,
    lights,
    dispose() {
      baubleGeo.dispose();
      baubleMat.dispose();
      baubles.dispose?.();
    },
  };
}

// the school at its tables (a share of the places, by the tier: the crowd is
// the hall’s heaviest thing) and the staff at the high table, sat and talking
const FILL = { low: 0.22, mid: 0.4, high: 0.5, ultra: 0.72 };
function people(rt, plan, { tier }) {
  const fill = FILL[tier] ?? FILL.high;
  const hash = (i) => ((Math.sin(i * 127.1 + 311.7) * 43758.5453) % 1 + 1) % 1;
  const spots = plan.seats.filter((s, i) => hash(i) < fill).map((s) => ({ at: s.at, yaw: s.yaw, tag: s.house }));
  const crowd = createCrowd({ rt, spots, bodies: CROWD, clips: { idle: 'sit.idle', cheer: 'sit.cheer' }, tier });
  let seats = [];
  let open = true;
  crowd.ready.then((ok) => {
    if (!ok || !open) return;
    seats = crowd.places.map((p) => registerSpeaker(rt, crowd.group, {
      id: `hall-seat-${p.at.join('-')}`, name: `${p.tag[0].toUpperCase() + p.tag.slice(1)} student`,
      greet: () => crowd.cheer((seat) => seat === p, 2),
    }, [p.at[0], p.at[1] + 0.6, p.at[2]]));
  });
  const staff = plan.staff.map((s, i) => {
    // (no ink hull up here: it draws each figure twice, and from the hall’s floor the line doesn’t read)
    const f = figure(s.who, { rt, speaker: { id: s.who }, seed: i + 3, ink: false });
    f.group.position.set(s.at[0], HALL.dais.height, s.at[2] + 0.12);
    f.set({ base: i % 3 === 1 ? 'sit.talk' : 'sit.idle' });
    return f;
  });
  // (the staff posed only on screen, and at a half or a quarter from the doors: cast/budget.js)
  const budget = createCastBudget({ tier });
  const group = new THREE.Group();
  group.add(crowd.group, ...staff.map((f) => f.group));
  // (each teacher, once sat, raised until their shoulders clear the table, on a stack of books on the chair: the
  // cast’s bodies are a toy’s, short in the body, and sat at the dais’ floor they were heads on the table’s edge)
  const bookGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const bookMat = new MeshStandardNodeMaterial({ color: 0xffffff, roughness: 0.8 });
  const at = new THREE.Vector3();
  Promise.all(staff.map((f) => f.ready)).then((ok) => {
    const books = [];
    staff.forEach((f, i) => {
      if (!ok[i]) return;
      f.tick(0.5);
      f.group.updateMatrixWorld(true);
      const bone = f.bone('LeftArm') ?? f.bone('LeftShoulder');
      if (!bone) return;
      const base = f.group.getWorldPosition(new THREE.Vector3()).y;
      const lift = seatLift(bone.getWorldPosition(at).y - base);
      if (!lift) return;
      f.group.position.y += lift;
      const s = plan.staff[i];
      let y = HALL.dais.height + HIGH_TABLE.seat;
      for (let k = 0; y < HALL.dais.height + HIGH_TABLE.seat + lift - 0.01 && k < 12; k++) {
        const h = Math.min(0.05 + ((i + k) % 3) * 0.012, HALL.dais.height + HIGH_TABLE.seat + lift - y);
        books.push({ at: [s.at[0] + ((k * 7) % 3) * 0.01 - 0.01, y, s.at[2] + 0.1], ry: ((i * 3 + k * 5) % 7) * 0.08 - 0.24, s: [0.42 - (k % 3) * 0.03, h, 0.5 - (k % 2) * 0.04], colour: LEATHERS[(i + k * 3) % LEATHERS.length] });
        y += h;
      }
    });
    if (books.length) group.add(instanced(bookGeo, bookMat, books, { colours: books.map((b) => b.colour) }));
  });
  return {
    group,
    crowd,
    staff,
    step(dt, ctx) {
      crowd.step(dt, ctx);
      budget.frame(ctx?.camera);
      for (const f of staff) f.tick(dt, budget);
    },
    dispose() {
      open = false;
      seats.forEach((remove) => remove());
      crowd.dispose();
      bookGeo.dispose();
      bookMat.dispose();
      for (const f of staff) f.dispose();
    },
  };
}

function build(rt, ctx = {}) {
  const house = ctx.house ?? null;
  const opts = { ...(ctx.props ?? {}), load: ctx.load };
  const tier = ctx.tier ?? rt?.quality?.tier ?? 'high';
  const renderer = ctx.renderer ?? rt?.gfx?.renderer ?? null;
  const plan = hallPlan({ tier });
  const group = new THREE.Group();
  group.name = 'room:greatHall';
  const kit = createRoomKit({ house, tier, lowColourScans: ['flags'] });
  const shell = hallShell(kit, plan);
  for (const c of shell.cressets) cresset(kit, c);
  const { fires: firesAt, lit: tapers } = furnish(kit, plan);
  const stand = createRoomKit({ house, tier });
  standIns(stand, plan);
  const standGroup = new THREE.Group();
  standGroup.name = 'hall:stand-ins';
  stand.build(standGroup);
  const load = opts.load ?? ((url) => rt?.assets?.gltf?.(url));
  // (on low the kit’s own tables, benches and chairs stay: the models are a hundred thousand triangles the
  // device was put on low not to draw, and a fifth of the hall’s frame there)
  const dressed = tier === 'low' ? { group: new THREE.Group(), ready: Promise.resolve(false), dispose() {} } : dressHall({ plan, load, tier });
  const ware = tableware(plan, { tier });
  const hourglasses = createHourglasses({ spots: plan.hourglasses, kit, tier });
  stool(kit, { at: plan.stool.at });
  // the pictures, the tapestries and the armour (./hallPictures.js), their frames into the kit
  hallPictures(kit, { W, L, tier });
  const pictures = hangPictures(kit, { renderer, tier, rt, seed: 56 });
  if (pictures) group.add(pictures.group);
  const statics = kit.build(group);
  // The hall’s stone keeps its cool grey under the warm candles at every tier.
  for (const [name, c] of STONE_COOL) kit.tune(name, (m) => m.color.multiply(new THREE.Color(...c)));
  const candles = createCandles({ count: plan.candles.count, box: plan.candles.box, tier });
  const ceiling = createCeiling({ width: HALL.width, length: HALL.length, spring: HALL.wall + 0.3, rise: HALL.peak - HALL.wall, tier });
  const hang = (cup) => createBanners(cup ? plan.banners.map((s) => ({ ...s, house: cup })) : plan.banners, { renderer, w: plan.banners[0].w, h: plan.banners[0].h });
  let banners = hang(opts.cup ?? null);
  let cupFor = opts.cup ?? null;
  const windows = createWindows(shell.glass);
  // (and the light hanging in the air between the glass and the flags: feathered shafts, moon-silver by night)
  const rays = tier === 'low' ? null : createGodrays(shell.glass, { lean: 0.62 });
  // what the light does that no shadow is cast to say: light through the east windows lying on the
  // flags, the dark under the tables, the cressets’ fires and their wash up the stone
  const east = plan.windows.filter((w) => w.side < 0);
  const windowLean = 0.62;
  const pools = createPools(east.map((w) => ({ at: [-W + w.y * windowLean, 0.02, w.z], w: w.w, h: w.h, ry: Math.PI / 2, lean: windowLean, lights: 2 })));
  const shades = createShades([
    ...plan.tables.map((t) => ({ at: [t.x, 0, (t.z0 + t.z1) / 2], w: 3.5, d: t.z1 - t.z0 + 1.2 })),
    { at: [0, HALL.dais.height, plan.staffZ - 0.3], w: 19, d: 3.4 },
    ...plan.hourglasses.map((h) => ({ at: h.at, w: 2.4, d: 2.4 })),
    { at: [plan.lectern.at[0], HALL.dais.height, plan.lectern.at[2]], w: 1.5, d: 1.5 },
  ]);
  const flames = createFlames(shell.cressets.map((c) => [c.at[0], c.at[1] - 0.02, c.at[2]]));
  const tapersLit = createFlames(tapers, { w: 0.05, h: 0.11 });
  const washes = createWashes(shell.cressets.map((c) => ({ at: [c.side * (W - 0.16), c.at[1] + 0.7, c.at[2]], ry: c.side > 0 ? -Math.PI / 2 : Math.PI / 2, w: 3.2, h: 4.4 })));
  const fires = firesAt.map((at) => createFire({ at, w: 1.6, h: 1.25, tongues: 5, tier, colour: '#ff9c56' }));
  const trees = christmas(plan, { load: opts.load ?? ((url) => rt?.assets?.gltf?.(url)) });
  // the room’s own light: the candles’ warmth from above, the stone’s cool bounce from below
  // (the candles are the light: warm on what faces up to them, a dimmer warmth up under the roof)
  // (on low, with no lamps hung in the field, the fill is all the light there is: paler, so stone stays stone)
  // (the warmth is the candles' light, not the stone's paint: a paler warm from above and a cool grey bounce off
  // the flags, so stone reads grey, wood brown and the banners their own colours under it)
  const hemi = tier === 'low' ? new THREE.HemisphereLight(0xffe9d2, 0x555960, 0.86) : new THREE.HemisphereLight(HEMI_NIGHT, 0x404852, 0.43);
  // The east key and the pools carry the same slant from the window to the floor.
  const daylight = new THREE.DirectionalLight(0xffebcb, 0);
  daylight.position.set(-30 * windowLean, 30, 0);
  group.add(standGroup, dressed.group, ware.group, hourglasses.group, candles.group, ceiling.group, banners.group, windows.group, ...(rays ? [rays.group] : []), pools.mesh, shades.mesh, flames.mesh, tapersLit.mesh, washes.mesh, trees.group, hemi, daylight, daylight.target);
  let gone = false;
  // (the models in: the stand-ins go, and the house’s look goes on the models)
  dressed.ready.then((ok) => {
    if (!ok || gone) return;
    standGroup.visible = false;
    house?.adopt?.(dressed.group);
  });
  // (and on ultra the candles’ wax a model’s, its drips down every one of them)
  if (urlOf('candle', tier))
    Promise.resolve(load(urlOf('candle', tier)))
      .then((gltf) => !gone && gltf?.scene && candles.wax(waxOf(gltf)))
      .catch(() => {});
  const folk = opts.people === false ? null : people(rt, plan, { tier });
  if (folk) {
    group.add(folk.group);
    // (the figures come in late: the house’s look put on them as they do)
    Promise.all([folk.crowd.ready, ...folk.staff.map((f) => f.ready)]).then(() => !gone && house?.adopt?.(folk.group));
  }
  for (const f of fires) group.add(f.group);
  house?.adopt?.(group);
  // the gold and the brass catch the candles: a little warm room to reflect, made once
  let env = null;
  roomEnv(renderer)
    .then((tex) => {
      if (gone) return tex?.dispose();
      env = tex;
      const mats = new Set();
      group.traverse((o) => o.material && [o.material].flat().forEach((m) => mats.add(m)));
      wearEnv([...mats].filter((m) => m.metalness > 0.3), env, 0.7);
      wearEnv([...mats].filter((m) => m.metalness <= 0.3 && !m.userData.noHouse), env, 0.25);
    })
    .catch(() => {});

  let upNow = 0;
  const DAY_FILL = new THREE.Color(0xe7ebf2);
  const MOON_COLOUR = new THREE.Color(0xb1c6eb);
  const SUN_COLOUR = new THREE.Color(0xffebcb);
  const DUSK_COLOUR = new THREE.Color(0xffbd83);
  let points = opts.points ?? {};
  hourglasses.jump(points);
  const room = {
    id: 'greatHall',
    name: 'The Great Hall',
    // (the exposure the host sees the hall at: the night’s, stopped down as the day comes in at the windows)
    // The hall’s shade stays cool under the candles.
    shade: tier === 'low' ? undefined : 0x1e2129,
    get exposure() {
      return 1.2 - upNow * 0.25;
    },
    group,
    plan,
    // (the registry’s shapes, rooms/index.js: circles the walk goes round, the dais and its steps as floors)
    colliders: plan.colliders.map((c) => ({ kind: 'circle', ...c })),
    floors: [
      { id: 'dais', line: [[-HALL.width / 2, HALL.dais.height, (HALL.dais.z - L) / 2], [HALL.width / 2, HALL.dais.height, (HALL.dais.z - L) / 2]], width: L + HALL.dais.z },
      { id: 'dais-steps', line: [[0, 0, HALL.dais.z + 1.2], [0, HALL.dais.height, HALL.dais.z]], width: HALL.width - 1 },
    ],
    bounds: plan.bounds,
    floorAt: plan.floorAt,
    doors: plan.doors,
    places: plan.places,
    spawn: { at: [plan.start.at[0], 0, plan.start.at[1]], yaw: plan.start.yaw },
    start: plan.start,
    statics,
    // (settled when what comes in late has: the dressing's models and the figures; the door's cover waits for it)
    ready: Promise.all([dressed.ready, folk?.crowd.ready, ...(folk?.staff ?? []).map((f) => f.ready)]).catch(() => null),
    // (the checks’ and the arrival’s named views: where the eye stands, where it looks)
    poses: {
      doors: { at: [0, 1.55, L - 2.5], look: [0, 4.2, -L + 4] },
      aisle: { at: [-4.4, 1.5, 4], look: [0, 3.6, -L + 2] },
      // (between Snape’s chair and the Headmaster’s, over their heads: behind Hagrid there is only Hagrid)
      dais: { at: [-1.9, HALL.dais.height + 2.2, plan.staffZ - 1.4], look: [0, 2.2, L - 6] },
      ceiling: { at: [0, 1.5, 6], look: [0, 18, -8] },
      hourglasses: { at: [0, 1.6, L - 9], look: [-6.4, 2.6, L - 1.6] },
      stool: { at: [0, 1.3, plan.stool.at[2] + 5], look: [0, 1.6, plan.stool.at[2] - 6] },
    },
    folk,
    // the table that cheers as a house is called (the Sorting): every place of `house` at it
    cheer(houseId, seconds = 7) {
      folk?.crowd.cheer((p) => p.tag === houseId, seconds);
    },
    step(dt, ctx = {}) {
      folk?.step(dt, ctx);
      candles.step(dt);
      hourglasses.step(dt);
      for (const f of fires) f.step(dt);
      if (ctx.sky || ctx.hour != null) room.set({ sky: ctx.sky, hour: ctx.hour });
    },
    set(p = {}) {
      if (p.points && p.points !== points) {
        points = p.points;
        // (settle: as they stand when you come in; otherwise the stones run, as they do when a teacher says the words)
        if (p.settle) hourglasses.jump(points);
        else hourglasses.set(points);
      }
      if (p.feast != null) ware.feast(p.feast);
      if (p.cup !== undefined && (p.cup ?? null) !== cupFor) {
        cupFor = p.cup ?? null;
        banners.dispose();
        banners = hang(cupFor);
        group.add(banners.group);
        house?.adopt?.(banners.group);
      }
      if (p.christmas != null) {
        trees.group.visible = Boolean(p.christmas);
        if (trees.group.visible) house?.adopt?.(trees.group);
      }
      const sky = p.sky ?? (p.hour != null ? skyAt(p.hour, { cloud: p.cloud ?? 0.3, rain: p.rain ?? 0 }) : null);
      if (sky) {
        ceiling.set(sky);
        const up = Math.max(0, Math.min(1, (sky.sun.dir[1] + 0.05) / 0.4));
        const dusk = Math.max(0, 1 - Math.abs(sky.sun.dir[1]) / 0.2) * (sky.sun.dir[1] > -0.2 ? 1 : 0);
        const rain = sky.rain ?? 0;
        windows.set({ day: up * (1 - rain * 0.4), dusk: dusk * 0.6 });
        rays?.set({ k: (0.8 + up * 0.5) * (1 - rain * 0.6), colour: daylight.color });
        // (the moon’s light on the flags by night, the sun’s by day, none under rain)
        daylight.color.copy(MOON_COLOUR).lerp(SUN_COLOUR, up).lerp(DUSK_COLOUR, dusk * 0.55);
        pools.set({ k: (0.17 + up * 0.18 + dusk * 0.035) * (1 - rain), colour: daylight.color });
        // (by day the windows are the light: a pale fill, the fires’ wash on the stone gone faint, the eye stopped down)
        daylight.intensity = THREE.MathUtils.lerp(tier === 'low' ? 0.12 : MOON, 0.56, up) * (1 - rain * 0.55);
        washes.set({ k: 1.06 - up * 0.74 });
        for (const f of fires) f.set({ k: 1 - up * 0.25 });
        upNow = up;
        // (by day the candles burn low; at night they are the light)
        candles.set({ dim: 1 - up * 0.48 });
        hemi.color.set(tier === 'low' ? 0xffe9d2 : HEMI_NIGHT).lerp(DAY_FILL, up);
        hemi.intensity = (tier === 'low' ? 0.86 : 0.43) + up * 0.16;
      }
    },
    info: () => ({ ...countOf(group), candles: candles.count, hourglasses: hourglasses.shown(), crowd: folk?.crowd.info() ?? null }),
    dispose() {
      gone = true;
      env?.dispose();
      folk?.dispose();
      candles.dispose();
      ceiling.dispose();
      hourglasses.dispose();
      banners.dispose();
      windows.dispose();
      rays?.dispose();
      for (const x of [pools, shades, flames, tapersLit, washes]) x.dispose();
      for (const f of fires) f.dispose();
      trees.dispose();
      ware.dispose();
      dressed.dispose();
      stand.dispose();
      pictures?.dispose();
      kit.dispose();
      group.removeFromParent();
    },
  };
  room.set({ hour: opts.hour ?? 21, feast: opts.feast ?? false, christmas: opts.christmas ?? false, sky: opts.sky });
  return room;
}

export default { id: 'greatHall', name: 'The Great Hall', build };
