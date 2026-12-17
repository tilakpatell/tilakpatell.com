// A home station’s inside, furnished (homePlan.js places it, homeWords.js
// says it, homeDraw.js paints it): its Meshy models (scripts/meshy-home.mjs,
// in public/models/universe/home/, already in metres), one instanced mesh a
// part of each model; its panels, every one painted on one sheet and drawn
// in two meshes (the solid ones, and the glass: the holograms, the badges in
// the cases and the marks on the floor); its page’s screen, the page itself
// (a picture of it, scripts/home-screens.mjs) going slowly down it as a page
// is read, framed in the station’s colour; the light along the floor from
// the pad to the lobby; the hologram over Home’s table, turning; Terminal’s
// screens typing; and its racks’ lights. Lit by nothing of its own: the
// solid panels and the screen glow (unlit, past white for the bloom).
//
// A station’s own scene, home/<id>Scene.js where there is one (found by its
// name, fetched with the station, so a station’s set pieces are in no other
// station’s download): what moves or is built in code there beyond the
// models and panels the plan places. It exports
//   createScene({ id, tier, detail (the quality level in force, where tier is the renderer’s), accent, plan, things, words, inRoom(room, object) → object, keep(disposable)
//     → it, load, url(piece), shows(room), doing }) → { ready?, update?(dt, me), use?(spot, me),
//     offers?(spot), flags?(), lit?(), dispose?() } | null
// inRoom: the object drawn only while its room is (as the panels are); keep: disposed with the station;
// url: a home piece’s file at this quality level (homeUrl), for a model the scene moves itself;
// me: who walks, { x, y, z, yaw, room } (dockScene.js’s), or null; doing: what is done here (homeDo.js’s
// homeDo.at(id): seen, done, happen, undo); use: E at one of its use spots (what it returns is
// HomeDo.jsx’s to act on); offers: whether a use spot is on offer now, and as what ({ verb, sign }); flags:
// the Set of flags set now, which open the plan’s doors locked by `flag:<name>` (the rooms library’s doors).
// lit: its clock and what its lamps read, { t, …values } (homeLights.js’s rows that move, pulse or answer a
// flag: the crane where it is, the core up or down), handed to homeLamps.js each frame.
//
//   homeUrl(piece, tier) → a model’s file: its high-detail cut on high and ultra (Meshy’s own 2,048 maps), its
//     full one on mid (1,024) and its light one on low (512, fewer triangles)
//   createHomeDress(id, { tier, detail?, accent, load, forget, scenes, things, stage }) → {
//     root, ready (the models, the pictures and the station’s own scene in hand, or given up), shows(fn),
//     folk (who is in it: homeFolk.js’s, or null for nobody),
//     update(dt, me),
//     screen: { mesh, at: { x, y, z, w, h } }, toTop(), dispose() }
//     toTop(): the page on the screen rolled back up to its top, briskly (as you go through it: the
//     page opens at its top)
//     shows(fn): fn(room) → whether a room is drawn (insideScene.js’s shows), asked each update
//     things: homePlan.js’s homeThingsOf(id), where whoever builds the station holds it too (a scene
//       that adds spots of its own adds them for both); stage: { renderer, scene }, handed to the
//       station’s scene with `add(object)` (drawn whatever room you are in): a scene that takes its own
//       cubes and draws its own mirror (home/projectsScene.js) needs them
//     noAO(): what it keeps out of the contact shade; cube(), view(camera, more): the scene’s own, where it has them (its bay’s cube for what is lent into
//       it to reflect; the frame’s camera once it has its place)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { forgetGLTF, loadGLTF } from '../../../lib/three/gltfCache';
import { byId } from '../universes';
import { homeInteriorOf, homeThingsOf } from './homePlan';
import { HALLS, crtLines, homeCards } from './homeWords';
import { packPanels, paintCrt, paintPanel } from './homeDraw';
import { partsOf } from './insideDress';
import { createHomeFolk } from './homeFolk';
import { screenUrl } from './homeBays';
import { homeDo } from './homeDo';
import { createHomeBoard } from './homeBoard';

const CUTS = Object.freeze({ ultra: 'hq', high: 'hq', mid: '', low: 'lo' });
export const homeUrl = (piece, tier = 'high') => `/models/universe/home/${piece}${CUTS[tier] ?? ''}.glb`;
// each model’s front, turned to face +z (a model whose front Meshy put elsewhere)
const TURN = Object.freeze({});
const GLASS = new Set(['holo', 'badge', 'floor', 'way']);
// each station’s own scene, by its file’s name (none is fetched till its station is docked at)
const SCENES = import.meta.glob('./home/*Scene.js');
const SCROLL = 26; // seconds the screen takes down its page, and back up
const VIEW = 10 / 16; // the screen’s height for its width

const loadImage = (src) =>
  new Promise((resolve) => {
    if (typeof Image === 'undefined') return void resolve(null); // (no page: no picture, and nothing fails for it)
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });

// a panel’s quad, turned to face (sin yaw, cos yaw), its UVs its cell
function quad(p, cell, size) {
  const g = new THREE.PlaneGeometry(p.w, p.h);
  if (p.style === 'floor') g.rotateX(-Math.PI / 2);
  g.rotateY(p.yaw);
  g.translate(p.x, p.style === 'floor' ? p.y : p.y, p.z);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const u = (cell.x + uv.getX(i) * cell.w) / size;
    const v = 1 - (cell.y + (1 - uv.getY(i)) * cell.h) / size;
    uv.setXY(i, u, v);
  }
  return g;
}

export function createHomeDress(id, { tier = 'high', detail = tier, accent = '#cfe8ff', load = loadGLTF, forget = forgetGLTF, scenes = SCENES, things: given = null, stage = null } = {}) {
  const u = byId(id);
  const root = new THREE.Group();
  root.name = 'home-things';
  const own = [];
  const keep = (x) => (own.push(x), x);
  const things = given ?? homeThingsOf(id);
  const words = homeCards(id);
  const rooms = new Map(); // room → [Object3D]
  const inRoom = (room, o) => {
    if (!rooms.has(room)) rooms.set(room, []);
    rooms.get(room).push(o);
    root.add(o);
    return o;
  };
  let showsFn = () => true;
  let gone = false;
  const urls = new Set();

  // ── the panels: one sheet ──
  const size = tier === 'low' ? 1024 : 2048;
  const packed = packPanels(things.panels, { size });
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  let sheet = null;
  let ctx = null;
  const extra = { accent, u };
  const wordsOf = (p) => {
    if (p.style === 'sign') return { title: u.sign[0], sub: u.sign[1] };
    if (p.style === 'way') return { title: HALLS[id].way };
    if (p.slot === 'timeline') return { ...words.timeline.panel, timeline: true };
    if (p.style === 'floor') return { title: `Open the ${u.label} page` };
    return words[p.slot]?.panel ?? { title: '' };
  };
  const crts = []; // [{ ctx, cell, lines, title, texture }]: Terminal's screens, each its own small canvas (typed on as you watch)
  if (canvas && packed) {
    canvas.width = canvas.height = size;
    ctx = canvas.getContext('2d');
    sheet = keep(new THREE.CanvasTexture(canvas));
    sheet.colorSpace = THREE.SRGBColorSpace;
    sheet.anisotropy = 4;
    const paint = () => {
      for (const p of things.panels) {
        const cell = packed.cells.get(p.id);
        if (!cell) continue;
        if (p.style !== 'crt') paintPanel(ctx, cell, p, wordsOf(p), extra);
      }
      sheet.needsUpdate = true;
    };
    paint();
    // (painted again once the site's faces are in: the first paint may be in the fallback face)
    Promise.all(['700 24px "Archivo Variable"', '500 24px "JetBrains Mono"'].map((f) => document.fonts?.load?.(f)))
      .catch(() => null)
      .then(() => {
        if (gone) return;
        paint();
        for (const c of crts) paintCrt(c.ctx, c.cell, c.lines, { title: c.title }), (c.texture.needsUpdate = true);
      });
    const byRoom = new Map(); // `${room}:${glass}` → [geometry]
    for (const p of things.panels) {
      const cell = packed.cells.get(p.id);
      if (p.style === 'crt') {
        // (a screen of its own, 512 wide, typed on)
        const c = document.createElement('canvas');
        c.width = 512;
        c.height = Math.round((512 * p.h) / p.w);
        const t = keep(new THREE.CanvasTexture(c));
        t.colorSpace = THREE.SRGBColorSpace;
        const lines = p.slot === 'crt' ? crtLines() : (words[p.slot]?.panel.lines ?? []);
        const crt = { ctx: c.getContext('2d'), cell: { x: 0, y: 0, w: c.width, h: c.height }, lines, title: words[p.slot]?.panel.title ?? '', texture: t };
        paintCrt(crt.ctx, crt.cell, lines, { title: crt.title });
        crts.push(crt);
        const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(p.w, p.h)), keep(new THREE.MeshBasicMaterial({ map: t, toneMapped: false })));
        m.position.set(p.x, p.y, p.z);
        m.rotation.y = p.yaw;
        m.name = `home-crt-${p.slot}`;
        inRoom(p.room, m);
        continue;
      }
      if (!cell || p.id === 'hall-holo') continue;
      const key = `${p.room}:${GLASS.has(p.style) ? 1 : 0}`;
      if (!byRoom.has(key)) byRoom.set(key, []);
      byRoom.get(key).push(quad(p, cell, size));
    }
    const solid = keep(new THREE.MeshBasicMaterial({ map: sheet, toneMapped: false, color: new THREE.Color(1.05, 1.05, 1.05) }));
    const glass = keep(new THREE.MeshBasicMaterial({ map: sheet, toneMapped: false, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    for (const [key, list] of byRoom) {
      const [room, isGlass] = key.split(':');
      const g = keep(mergeGeometries(list, false));
      for (const x of list) x.dispose();
      const m = new THREE.Mesh(g, isGlass === '1' ? glass : solid);
      m.name = `home-panels-${room}${isGlass === '1' ? '-glass' : ''}`;
      if (isGlass === '1') m.renderOrder = 2;
      inRoom(room, m);
    }
    // the hologram over Home’s table, its own quad so it turns
    const holo = things.panels.find((p) => p.id === 'hall-holo');
    if (holo) {
      const g = keep(quad({ ...holo, x: 0, y: 0, z: 0, yaw: 0 }, packed.cells.get(holo.id), size));
      const m = new THREE.Mesh(g, glass);
      m.position.set(holo.x, holo.y, holo.z);
      m.name = 'home-holo';
      m.renderOrder = 3;
      m.userData.turns = true;
      inRoom(holo.room, m);
    }
  }

  // ── the screen: the page, going slowly down it ──
  const sp = things.panels.find((p) => p.style === 'screen');
  const pageMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.08, 1.08, 1.08), toneMapped: false }));
  const screen = new THREE.Mesh(keep(new THREE.PlaneGeometry(sp.w, sp.h)), pageMat);
  screen.position.set(sp.x, sp.y, sp.z);
  screen.rotation.y = sp.yaw;
  screen.name = 'home-screen';
  inRoom('screen', screen);
  // (till the picture comes, the station’s sign on it)
  if (sheet && packed.cells.get('bay-sign')) {
    const c = packed.cells.get('bay-sign');
    const t = sheet.clone();
    keep(t);
    t.repeat.set(c.w / size, c.h / size);
    t.offset.set(c.x / size, 1 - (c.y + c.h) / size);
    t.needsUpdate = true;
    pageMat.map = t;
  }
  let page = null; // the page’s picture once in: { texture, view } (view: the share of its height the screen shows)
  // its frame, lit in the station’s colour
  const rim = 0.18;
  const frameGeo = keep(
    mergeGeometries(
      [
        [0, sp.h / 2 + rim / 2, sp.w + rim * 2, rim],
        [0, -sp.h / 2 - rim / 2, sp.w + rim * 2, rim],
        [-sp.w / 2 - rim / 2, 0, rim, sp.h],
        [sp.w / 2 + rim / 2, 0, rim, sp.h],
      ].map(([x, y, w, h]) => new THREE.BoxGeometry(w, h, 0.08).translate(x, y, 0)),
      false,
    ),
  );
  const accentGlow = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).multiplyScalar(1.6), toneMapped: false }));
  const frameMesh = new THREE.Mesh(frameGeo, accentGlow);
  frameMesh.position.copy(screen.position);
  frameMesh.rotation.copy(screen.rotation);
  inRoom('screen', frameMesh);

  // ── the light along the floor, from the pad to the lobby and through it ──
  if (things.guide.length) {
    const g = keep(mergeGeometries(things.guide.map((b) => new THREE.BoxGeometry(b.x1 - b.x0, 0.02, b.z1 - b.z0).translate((b.x0 + b.x1) / 2, 0.035, (b.z0 + b.z1) / 2)), false));
    const m = new THREE.Mesh(g, accentGlow);
    m.name = 'home-guide';
    inRoom('bay', m);
  }

  // ── Terminal’s racks’ lights: small squares on each rack’s face, blinking ──
  let leds = null;
  const racks = things.props.filter((p) => p.piece === 'rack');
  if (racks.length) {
    const per = 18;
    const mesh = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(0.05, 0.05)), keep(new THREE.MeshBasicMaterial({ toneMapped: false })), racks.length * per);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);
    let k = 0;
    for (const r of racks) {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r.yaw);
      for (let i = 0; i < per; i++) {
        const along = ((i % 3) - 1) * 0.22;
        const up = 0.35 + Math.floor(i / 3) * 0.28;
        v.set(r.x + Math.sin(r.yaw) * 0.88 + Math.cos(r.yaw) * along, up, r.z + Math.cos(r.yaw) * 0.88 - Math.sin(r.yaw) * along);
        mesh.setMatrixAt(k++, m4.compose(v, q, one));
      }
    }
    mesh.name = 'home-leds';
    leds = { mesh, n: k, t: 0 };
    for (let i = 0; i < k; i++) mesh.setColorAt(i, new THREE.Color(i % 5 ? '#39ff6a' : '#ffb347').multiplyScalar(2));
    inRoom('hall', mesh);
  }

  // ── the models ──
  const byPiece = new Map();
  for (const p of things.props) {
    if (!byPiece.has(p.piece)) byPiece.set(p.piece, []);
    byPiece.get(p.piece).push(p);
  }
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const UP = new THREE.Vector3(0, 1, 0);
  const modelsIn = Promise.all(
    [...byPiece].map(async ([piece, list]) => {
      const url = homeUrl(piece, tier);
      urls.add(url);
      const gltf = await load(url).catch(() => null);
      if (!gltf || gone) return;
      const got = partsOf(gltf.scene);
      if (!got) return;
      // (each room its own instanced meshes, so a room out of sight draws none of them)
      const perRoom = new Map();
      for (const p of list) {
        if (!perRoom.has(p.room)) perRoom.set(p.room, []);
        perRoom.get(p.room).push(p);
      }
      for (const [room, items] of perRoom)
        for (const part of got.parts) {
          const mesh = new THREE.InstancedMesh(part.geometry, part.material, items.length);
          items.forEach((p, i) => {
            q.setFromAxisAngle(UP, p.yaw + (TURN[piece] ?? 0));
            mesh.setMatrixAt(i, m4.compose(pos.set(p.x, p.y, p.z), q, one));
          });
          mesh.name = `home-${piece}`;
          mesh.computeBoundingSphere();
          keep(part.geometry);
          keep(part.material);
          inRoom(room, mesh);
        }
    }),
  );
  const pictures = Promise.all([
    loadImage(screenUrl(id, tier, typeof document === 'undefined' ? 'light' : document.documentElement.dataset.mode)).then((img) => {
      if (!img || gone) return;
      const t = keep(new THREE.Texture(img));
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      // (the screen shows the page’s width, as much of its height as the screen’s shape takes)
      const view = Math.min(1, (img.width * VIEW) / img.height);
      t.repeat.set(1, view);
      t.offset.set(0, 1 - view);
      t.needsUpdate = true;
      page = { texture: t, view };
      pageMat.map = t;
      pageMat.needsUpdate = true;
    }),
    (() => {
      const portrait = things.panels.find((p) => p.style === 'portrait');
      const src = portrait && words[portrait.slot]?.panel.image;
      if (!src || !ctx) return null;
      return loadImage(src).then((img) => {
        if (!img || gone) return;
        const paintIt = () => {
          paintPanel(ctx, packed.cells.get(portrait.id), portrait, words[portrait.slot].panel, { ...extra, image: img });
          sheet.needsUpdate = true;
        };
        paintIt();
        document.fonts?.ready?.then(() => !gone && paintIt());
      });
    })(),
  ]);
  // ── its things to do (homeDo.js): what is done here, and the board of them in the lobby ──
  const doing = homeDo.at(id);
  const board = things.board ? keep(createHomeBoard(things.board, { doing, accent, name: u?.label ?? id })) : null;
  if (board) inRoom(things.board.room, board.mesh);
  // ── the station’s own scene (home/<id>Scene.js), where it has one ──
  let mine = null;
  const sceneIn = Promise.resolve(scenes[`./home/${id}Scene.js`]?.())
    .then((m) => {
      if (gone || !m?.createScene) return null;
      mine = m.createScene({ id, tier, detail, accent, plan: homeInteriorOf(id), things, words, inRoom, add: (o) => (root.add(o), o), stage, keep, load: (url) => (urls.add(url), load(url)), url: (piece) => homeUrl(piece, tier), shows: (room) => showsFn(room), doing }) ?? null;
      return mine?.ready;
    })
    .catch(() => null);
  // ── who is in it (lane F1: homeCast.js says who and where, homeFolk.js draws them) ──
  const folk = createHomeFolk({ id, tier, plan: homeInteriorOf(id), things, load: (url) => (urls.add(url), load(url)), shows: (room) => showsFn(room) });
  if (folk) root.add(folk.root);
  // (and its crowd, once the station's own scene has said where its furniture stands; the landing does not wait for
  // it: each body comes in as it is baked)
  sceneIn.then(() => !gone && folk?.fill()).catch(() => null);
  const ready = Promise.all([modelsIn, pictures, sceneIn, folk?.ready]).then(() => undefined);

  let clock = 0;
  let typedAt = -1;
  let top = false;
  return {
    root,
    ready,
    folk,
    screen: { mesh: screen, at: { x: sp.x, y: sp.y, z: sp.z, w: sp.w, h: sp.h } },
    shows(fn) {
      showsFn = fn ?? (() => true);
    },
    // the share of the page’s height the screen is showing from its top now (0 at the page’s top)
    scrolled: () => (page ? 1 - page.view - page.texture.offset.y : 0),
    toTop() {
      top = true;
    },
    // a thing to use (homePlan.js’s use spots), the station’s own scene’s to answer: offer(spot) → the spot
    // as it is on offer now (its verb and sign as the scene has them), or null for one that is not;
    // use(spot, me) → what the scene says E did there (homeDo.js: { sheet?, say?, did? } or nothing; false
    // for nothing done)
    offer(spot) {
      const o = mine?.offers?.(spot);
      if (o === false) return null;
      return o && typeof o === 'object' ? { ...spot, ...o } : spot;
    },
    use: (spot, me) => mine?.use?.(spot, me),
    // the cube the station’s own scene took of its bay, for what is lent into it (the ship, who walks) to
    // reflect, or null; and the frame’s camera once it has its place, for a scene that draws by it (a mirror)
    cube: () => mine?.cube?.() ?? null,
    view: (camera, more) => mine?.view?.(camera, more),
    // what the scene keeps out of the contact shade (its glass, its dust), or null (dockScene.js’s occlusion())
    noAO: () => mine?.noAO?.() ?? null,
    // the station’s own say on its floor for the walker, or null (dockScene.js’s stepBody ground: home/station/scene.js)
    ground: () => mine?.ground?.() ?? null,
    // the flags the station’s scene has set: its doors locked by `flag:<name>` open to them (dockScene.js’s doors)
    flags: () => mine?.flags?.() ?? null,
    // what the station’s scene says its lamps read: its clock, a flag, a carrier’s place (homeLamps.js)
    lit: () => mine?.lit?.() ?? null,
    update(dt, me = null) {
      clock += dt;
      for (const [room, list] of rooms) {
        const on = showsFn(room);
        for (const o of list) o.visible = on;
      }
      mine?.update?.(dt, me);
      folk?.update(dt, me);
      for (const o of root.children) if (o.userData.turns && o.visible) o.rotation.y = clock * 0.35;
      if (page && top) page.texture.offset.y += (1 - page.view - page.texture.offset.y) * Math.min(1, dt * 5);
      else if (page && showsFn('screen')) {
        // (down the page and back up, eased at each end, as a page is read)
        const k = (1 - Math.cos((clock / SCROLL) * Math.PI)) / 2;
        page.texture.offset.y = (1 - page.view) * (1 - k);
      }
      if (leds && showsFn('hall')) {
        leds.t += dt;
        if (leds.t > 0.25) {
          leds.t = 0;
          const c = new THREE.Color();
          for (let i = 0; i < leds.n; i++) if (Math.random() < 0.18) leds.mesh.setColorAt(i, c.set(Math.random() < 0.8 ? '#39ff6a' : '#ffb347').multiplyScalar(Math.random() < 0.25 ? 0.25 : 2));
          leds.mesh.instanceColor.needsUpdate = true;
        }
      }
      // (Terminal’s screens typed out, a few times a second, while its hall is in sight)
      if (crts.length && showsFn('hall') && Math.floor(clock * 6) !== Math.floor((clock - dt) * 6)) {
        const typed = Math.floor(clock * 34);
        if (typed !== typedAt) {
          typedAt = typed;
          for (const c of crts) {
            const total = c.lines.join('\n').length;
            paintCrt(c.ctx, c.cell, c.lines, { typed: typed % (total + 90), title: c.title });
            c.texture.needsUpdate = true;
          }
        }
      }
    },
    dispose() {
      gone = true;
      mine?.dispose?.();
      folk?.dispose();
      root.removeFromParent();
      for (const x of own) x.dispose?.();
      leds?.mesh.dispose();
      for (const url of urls) forget(url);
    },
  };
}
