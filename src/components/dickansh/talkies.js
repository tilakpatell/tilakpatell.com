// The picture hall: a single-screen Telugu talkies on a terrace under the
// island's rim, on the first day of Pushpa 2. A screen between red curtains
// runs the film's stills one into the next, a projector throws its beam over
// three rows of red seats, paper rains in front of the screen as it does when
// the hero walks on, and the marquee over it all says so in Telugu (పుష్ప 2 ·
// ది రూల్, నేడే విడుదల), its bulbs chasing. Beside it: the fans' cut-out with
// its marigold garland, the HOUSE FULL board, and a stack of red sandalwood.
//
// build({ kit, stills, poster }) → { group, pickables, pose(), update(dt, t), ready, dispose }
// (the hall is walked too: ./hallwalk.js, on ./hall.js's floor plan of what's built here)
// (kit: the island's own stone and gold and the logs' bark, from
// ./universe.js; stills: the film's stills, already loaded for the ring)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sharpen } from '../../lib/three/textures';
import { WORDS, catenary, paintSign, say } from './signs';
import { buildTerrace, bulbFrame, edgeRail, tint, worldPose } from './terrace';
import { RADIUS, RAIL, SEATS, reelAt } from './hall';
import { rng } from './textures';

const SCREEN = { w: 11, h: 11 * (9 / 16), y: 4.7, z: -6.4 };
const MARQUEE = { w: 12.6, h: 2.5, y: 10.1, z: -6.25 };
const LENS = new THREE.Vector3(0, 2.45, 6.9);
const BULBS = 44;
const PAPER = 340;
// (the title card first, then the crowd)
const ORDER = [14, 2, 9, 5, 3, 11, 0, 7, 12, 4, 10, 1, 6, 8, 13];

// the dust in the projector's light: streaks down its length, as a strip of
// greys the beam's colour is multiplied by
function streaks() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 2;
  const g = c.getContext('2d');
  for (let x = 0; x < 256; x++) {
    const u = x / 256;
    const k = Math.round(255 * (0.6 + 0.4 * Math.sin(u * 46) * Math.sin(u * 17)));
    g.fillStyle = `rgb(${k},${k},${k})`;
    g.fillRect(x, 0, 1, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = THREE.MirroredRepeatWrapping;
  return t;
}

const cyl = (r0, r1, h, x, y, z, seg = 10) => new THREE.CylinderGeometry(r0, r1, h, seg).translate(x, y + h / 2, z);
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

export function build({ kit, stills = [], poster, doors = [] }) {
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);
  const r = rng(131);
  // (a floor you walk on, the camera low over it: a little less polish than
  // the island's, or each light above is a glare at your feet)
  const boards = keep(kit.floor.clone());
  boards.roughness = 0.46;
  const group = buildTerrace({ radius: RADIUS, kit: { ...kit, floor: boards }, keep });
  let beamMat = null;
  const matte = []; // painted wood, cloth and iron: one mesh, many colours
  const gilt = [];

  // the screen, on a low stage, in its frame
  const order = ORDER.filter((i) => stills[i]);
  // (two plain sheets, the next still fading in over the one that's up)
  const first = stills[order[0]] ?? null;
  const screenMat = keep(new THREE.MeshBasicMaterial({ map: first, color: first ? 0xffffff : 0x000000 }));
  const nextMat = keep(new THREE.MeshBasicMaterial({ map: stills[order[1 % Math.max(1, order.length)]] ?? null, transparent: true, opacity: 0, depthWrite: false }));
  const screenGeo = keep(new THREE.PlaneGeometry(SCREEN.w, SCREEN.h));
  const screen = new THREE.Mesh(screenGeo, screenMat);
  screen.position.set(0, SCREEN.y, SCREEN.z);
  group.add(screen);
  const fading = new THREE.Mesh(screenGeo, nextMat);
  fading.position.set(0, SCREEN.y, SCREEN.z + 0.004);
  fading.renderOrder = 1;
  group.add(fading);
  let dark = 0;
  // a video's on: the screen is cut out of the picture (nothing written, and
  // no see-through blend to write it with), and the page's player shows
  // through the canvas there, behind whoever stands in front of it
  const holeMat = keep(new THREE.MeshBasicMaterial({ color: 0x000000, opacity: 0, blending: THREE.NoBlending, toneMapped: false, fog: false }));
  matte.push(tint(box(SCREEN.w + 0.5, SCREEN.h + 0.5, 0.2, 0, SCREEN.y, SCREEN.z - 0.14), 0x120806), tint(box(15.6, 0.5, 2.4, 0, 0.25, SCREEN.z + 0.2), 0x3a1a10));
  // the curtains, drawn back in pleats, and the pelmet over them
  for (const s of [-1, 1]) {
    const cur = new THREE.PlaneGeometry(2.1, 7.3, 28, 1);
    const p = cur.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 13) * 0.13);
    cur.computeVertexNormals();
    matte.push(tint(cur.translate(s * 6.75, 4.15, SCREEN.z + 0.12), 0xa3101f));
  }
  matte.push(tint(box(15.8, 0.95, 0.55, 0, 8.25, SCREEN.z + 0.1), 0x7a0a14));
  gilt.push(box(15.8, 0.09, 0.57, 0, 7.8, SCREEN.z + 0.1));

  // the marquee, on the pelmet, and its bulbs
  matte.push(tint(box(MARQUEE.w + 0.36, MARQUEE.h + 0.36, 0.16, 0, MARQUEE.y, MARQUEE.z - 0.1), 0x2a0608));
  const marqueeMat = keep(new THREE.MeshStandardMaterial({ color: 0x8f0f1a, roughness: 0.7, emissive: 0xffffff, emissiveIntensity: 0 }));
  const marquee = new THREE.Mesh(keep(new THREE.PlaneGeometry(MARQUEE.w, MARQUEE.h)), marqueeMat);
  marquee.position.set(0, MARQUEE.y, MARQUEE.z);
  group.add(marquee);
  const bulbs = bulbFrame({ w: MARQUEE.w + 0.36, h: MARQUEE.h + 0.36, y: MARQUEE.y, z: MARQUEE.z + 0.03, count: BULBS, radius: 0.095, keep });
  group.add(bulbs.mesh);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const col = new THREE.Color();

  // three rows of red seats, their backs to you
  // (where ./hall.js says they are: a walker sits in what's drawn)
  for (const { x, z } of SEATS) {
    matte.push(tint(box(1.0, 0.16, 0.9, x, 0.52, z), 0xb3122e), tint(box(1.0, 0.8, 0.16, x, 0.92, z + 0.45), 0x9c0f26), tint(box(0.9, 0.44, 0.12, x, 0.22, z + 0.1), 0x1a0c0a));
    for (const s of [-1, 1]) matte.push(tint(box(0.09, 0.3, 0.8, x + s * 0.55, 0.72, z), 0x2a1410));
  }

  // the projector on its stand, two reels on its side, and its beam
  matte.push(tint(cyl(0.07, 0.11, 2.0, 0, 0, LENS.z + 0.55, 10), 0x1c1c1e), tint(box(0.72, 0.56, 1.0, 0, 2.4, LENS.z + 0.6), 0x2b2b30), tint(new THREE.CylinderGeometry(0.13, 0.16, 0.3, 16).rotateX(Math.PI / 2).translate(0, LENS.y, LENS.z + 0.05), 0x0c0c0e));
  for (const dz of [0.32, 0.92]) matte.push(tint(new THREE.CylinderGeometry(0.34, 0.34, 0.07, 22).rotateZ(Math.PI / 2).translate(0.42, 2.92, LENS.z + dz), 0x3a3a40));
  {
    // four sides of the light, from the lens to the screen's corners
    const near = [[-0.1, -0.06], [0.1, -0.06], [0.1, 0.06], [-0.1, 0.06]].map(([x, y]) => [LENS.x + x, LENS.y + y, LENS.z]);
    const far = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [(x * SCREEN.w) / 2, SCREEN.y + (y * SCREEN.h) / 2, SCREEN.z + 0.05]);
    const pos = [];
    const uv = [];
    const ts = [];
    for (let s = 0; s < 4; s++) {
      const n = (s + 1) % 4;
      const corners = [[near[s], 0, 0], [near[n], 1, 0], [far[n], 1, 1], [near[s], 0, 0], [far[n], 1, 1], [far[s], 0, 1]];
      for (const [p, u, t] of corners) {
        pos.push(...p);
        uv.push(u, t);
        ts.push(t);
      }
    }
    const geo = keep(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    // (fainter toward the screen: the light's own colour, less of it along its length)
    geo.setAttribute('color', new THREE.Float32BufferAttribute(ts.flatMap((t) => [1, 0.86, 0.66].map((k) => k * 0.11 * (1 - t * 0.7))), 3));
    // (its light added to what's behind it and nothing else: an additive blend
    // of three's own also writes its cover, which would fill the screen's
    // cut-out back in under the beam while a video's on)
    beamMat = keep(new THREE.MeshBasicMaterial({ map: keep(streaks()), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, side: THREE.DoubleSide, toneMapped: false, fog: false }));
    const beam = new THREE.Mesh(geo, beamMat);
    beam.renderOrder = 3;
    group.add(beam);
  }

  // paper, thrown, falling in front of the screen
  const SCRAPS = [0xff3b4e, 0xffd24a, 0x35c46a, 0x3aa0ff, 0xff7a1e, 0xf6f1e6, 0xe2578c];
  const pp = new Float32Array(PAPER * 3);
  const pc = new Float32Array(PAPER * 3);
  const ps = new Float32Array(PAPER);
  for (let i = 0; i < PAPER; i++) {
    pp.set([(r() - 0.5) * 12.5, r() * 8.6, SCREEN.z + 0.6 + r() * 6.2], i * 3);
    col.set(SCRAPS[Math.floor(r() * SCRAPS.length)]);
    pc.set([col.r, col.g, col.b], i * 3);
    ps[i] = r();
  }
  const paperGeo = keep(new THREE.BufferGeometry());
  paperGeo.setAttribute('position', new THREE.BufferAttribute(pp.slice(), 3));
  // (each scrap's own fall and turn are worked out here a frame, from where and what colour it began)
  paperGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(PAPER * 3), 3));
  const fallen = paperGeo.getAttribute('position');
  const turned = paperGeo.getAttribute('color');
  const paper = new THREE.Points(paperGeo, keep(new THREE.PointsMaterial({ size: 0.34, vertexColors: true, toneMapped: false, fog: false })));
  paper.frustumCulled = false;
  group.add(paper);

  const woodMat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }));

  // the fans' cut-out, on bamboo, a marigold garland round it
  const cut = new THREE.Group();
  const CUT = { w: 3.6, h: 5.4, base: 1.0 };
  if (poster) {
    const tex = keep(new THREE.TextureLoader().load(poster));
    sharpen(tex, { color: true });
    const board = new THREE.Mesh(keep(new THREE.PlaneGeometry(CUT.w, CUT.h)), keep(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.22, side: THREE.DoubleSide })));
    board.position.y = CUT.base + CUT.h / 2;
    cut.add(board);
    const poles = [];
    for (const x of [-CUT.w / 2 + 0.3, 0, CUT.w / 2 - 0.3]) poles.push(tint(cyl(0.06, 0.07, CUT.base + CUT.h + 0.3, x, 0, -0.12, 8), 0xb08a4a));
    for (let y = 1.2; y < CUT.base + CUT.h; y += 1.6) poles.push(tint(new THREE.CylinderGeometry(0.05, 0.05, CUT.w, 8).rotateZ(Math.PI / 2).translate(0, y, -0.2), 0xb08a4a));
    const frame = new THREE.Mesh(keep(mergeGeometries(poles)), woodMat);
    poles.forEach((g) => g.dispose());
    cut.add(frame);
    const top = CUT.base + CUT.h;
    const pts = [
      ...catenary(new THREE.Vector3(-CUT.w / 2, top, 0.08), new THREE.Vector3(CUT.w / 2, top, 0.08), 0.75, 30),
      ...catenary(new THREE.Vector3(-CUT.w / 2, top, 0.08), new THREE.Vector3(-CUT.w / 2, CUT.base + 0.4, 0.08), 0, 34),
      ...catenary(new THREE.Vector3(CUT.w / 2, top, 0.08), new THREE.Vector3(CUT.w / 2, CUT.base + 0.4, 0.08), 0, 34),
    ];
    const garland = new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(0.1, 1)), keep(new THREE.MeshStandardMaterial({ roughness: 0.7, emissive: 0x401000 })), pts.length);
    pts.forEach((p, i) => {
      garland.setMatrixAt(i, m4.makeRotationFromEuler(new THREE.Euler(r() * 3, r() * 3, 0)).setPosition(p));
      garland.setColorAt(i, col.set(i % 3 === 0 ? 0xffc21a : i % 7 === 0 ? 0xd0213a : 0xff8a10));
    });
    cut.add(garland);
  }
  cut.position.set(-8.3, 0, 0.9);
  cut.rotation.y = 0.5;
  group.add(cut);

  // the board nobody minds reading: HOUSE FULL
  const full = new THREE.Group();
  const fullMat = keep(new THREE.MeshStandardMaterial({ color: 0xf6c21c, roughness: 0.7, emissive: 0xffffff, emissiveIntensity: 0 }));
  const fullBoard = new THREE.Mesh(keep(new THREE.PlaneGeometry(2.1, 1.3)), fullMat);
  fullBoard.position.set(0, 1.55, 0.04);
  full.add(fullBoard);
  const legs = [tint(box(2.2, 1.4, 0.05, 0, 1.55, 0), 0x4a2812)];
  for (const s of [-1, 1]) legs.push(tint(cyl(0.04, 0.05, 2.2, s * 0.85, 0, 0.02, 8), 0x6a3a1c), tint(new THREE.CylinderGeometry(0.04, 0.05, 2.0, 8).rotateX(0.5).translate(s * 0.85, 0.9, -0.5), 0x6a3a1c));
  const easel = new THREE.Mesh(keep(mergeGeometries(legs)), woodMat);
  legs.forEach((g) => g.dispose());
  full.add(easel);
  full.position.set(8.4, 0, 3.4);
  full.rotation.y = -0.5;
  group.add(full);

  // and what paid for the tickets: red sandalwood, stacked
  const PILE = [4, 3, 2, 1];
  const pile = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(0.3, 0.32, 2.7, 16, 1)), kit.logs, PILE.reduce((a, b) => a + b, 0));
  let n = 0;
  q.setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
  const one = new THREE.Vector3(1, 1, 1);
  PILE.forEach((count, j) => {
    for (let i = 0; i < count; i++) {
      pile.setMatrixAt(n, m4.compose(new THREE.Vector3(8.5 + (i - (count - 1) / 2) * 0.64, 0.31 + j * 0.54, -2.4 + (r() - 0.5) * 0.25), q, one));
      n += 1;
    }
  });
  group.add(pile);

  // the rail round the floor's edge: brass posts and a rope, where a walker
  // is turned back (./hall.js's RAIL), so the edge is a thing you can see
  // (not where the screen's wall stands; open at the door to the stair: ./routes.js)
  gilt.push(...edgeRail({ radius: RAIL + 0.08, doors, clear: (x, z) => z < -6.2 }));

  const wood = new THREE.Mesh(keep(mergeGeometries(matte)), woodMat);
  matte.forEach((g) => g.dispose());
  group.add(wood);
  const brass = new THREE.Mesh(keep(mergeGeometries(gilt)), kit.gold);
  gilt.forEach((g) => g.dispose());
  group.add(brass);

  // the screen's own light on the seats
  // (near white: whoever walks under it keeps their own colours)
  const glow = new THREE.PointLight(0xffe6d6, 18, 30, 1.5);
  glow.position.set(0, 5.2, -1.5);
  group.add(glow);

  group.traverse((o) => {
    if (o.isMesh || o.isPoints) o.userData.stop = 'talkies';
  });

  const lit = (mat, glowing = 0.55) => (tex) => {
    keep(tex);
    mat.color.set(0xffffff);
    mat.map = tex;
    mat.emissiveMap = tex;
    mat.emissiveIntensity = glowing;
    mat.needsUpdate = true;
  };
  const both = (a, b) => ({ te: `${a.te}  ·  ${b.te}`, en: `${a.en}  ·  ${b.en}` });
  const ready = Promise.all([
    paintSign({
      w: 1280,
      h: 256,
      lines: [
        { en: 'SRI DICKANSH TALKIES', y: 48, size: 34, color: '#fff1c4', weight: 600 },
        { ...WORDS.film, y: 126, size: 100, stroke: '#3a0408' },
        { ...both(WORDS.today, WORDS.shows), y: 212, size: 46, color: '#ffffff', weight: 600 },
      ],
    }).then(lit(marqueeMat)),
    paintSign({
      w: 512,
      h: 320,
      bg: '#f6c21c',
      edge: '#8f0f1a',
      lines: [
        { ...WORDS.full, y: 132, size: 128, color: '#b3122e', stroke: '#8f0f1a' },
        { en: say(WORDS.full).text === WORDS.full.en ? 'TODAY · ALL SHOWS' : 'HOUSE FULL', y: 246, size: 44, color: '#3a0408' },
      ],
    }).then(lit(fullMat, 0.15)),
  ]).catch(() => {});

  let showing = false;
  return {
    group,
    pickables: [group],
    ready,
    // from behind the projector, over the seats, the screen and its marquee in frame
    pose: () => worldPose(group, [0.8, 5.6, -2], [-4.5, 7.2, 21.5]),
    // the screen itself, for the page to lay a video over (the scene's onScreen)
    screen: { mesh: screen, w: SCREEN.w, h: SCREEN.h },
    // a video's on: the reel gives up the screen and the lamp goes steady
    showing(on) {
      showing = Boolean(on);
    },
    update(dt, t) {
      if (beamMat) {
        // a lamp behind film, and the dust drifting through its light
        beamMat.color.setScalar(0.9 + 0.1 * Math.sin(t * 29));
        beamMat.map.offset.x = Math.sin(t * 0.7) * 0.08 + t * 0.012;
      }
      for (let i = 0; i < PAPER; i++) {
        const seed = ps[i];
        fallen.setXYZ(i, pp[i * 3] + Math.sin(t * 1.3 + seed * 40) * 0.35, ((((pp[i * 3 + 1] - t * (0.6 + seed * 0.9)) % 8.6) + 8.6) % 8.6) + 0.1, pp[i * 3 + 2] + Math.cos(t * 1.1 + seed * 31) * 0.25);
        // (a scrap turning over: its bright face, then its edge)
        const k = 0.45 + 0.75 * Math.abs(Math.sin(t * (3 + seed * 5) + seed * 60));
        turned.setXYZ(i, pc[i * 3] * k, pc[i * 3 + 1] * k, pc[i * 3 + 2] * k);
      }
      fallen.needsUpdate = true;
      turned.needsUpdate = true;
      dark += ((showing ? 1 : 0) - dark) * Math.min(1, dt * 4);
      // (once the reel's gone dark, and back before it comes up again)
      const cut = showing && dark > 0.97;
      screen.material = cut ? holeMat : screenMat;
      fading.visible = !cut;
      // a lamp behind film: never quite steady
      const lit = (0.95 + 0.05 * Math.sin(t * 37) * Math.sin(t * 11.3)) * 1.15 * (1 - dark);
      if (screenMat.map) screenMat.color.setScalar(lit);
      nextMat.color.setScalar(lit);
      if (order.length > 1) {
        // (by the wall clock, not the scene's: everyone in the hall sees the same frame)
        const reel = reelAt(Date.now() / 1000, order.length);
        screenMat.map = stills[order[reel.i]];
        nextMat.map = stills[order[reel.next]];
        nextMat.opacity = reel.k;
      }
      glow.intensity = 18 + 4 * Math.sin(t * 1.9) * Math.sin(t * 0.7);
      bulbs.chase(t, 7, (n) => n % 4 < 2);
    },
    dispose() {
      for (const d of disposables) d.dispose?.();
    },
  };
}
