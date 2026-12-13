// The towel area: a roadside stall on a terrace under the island's rim, a
// Telugu signboard over it (టవల్ సెంటర్, its bulbs chasing round) and a street
// lamp's sodium light on its cement. Three lines of towels dry in a wind
// that isn't there (woven, fringed at both ends, a price pegged by each), a
// bench of them folded under a tarpaulin and a basket of them rolled
// (./stall.js builds the stall), and on a brass stand in a gilt frame, under
// its own light, the one a hero wears on one shoulder and never drops: red,
// with a gold border.
//
// build({ kit }) → { group, pickables, pose(), update(dt, t), ready, dispose }
// (kit: the island's own stone, gold and marble, and an exhibit's beam of
// light, from ./universe.js)

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { budget } from '../../lib/device';
import { bench, box, cyl, tube } from './craft';
import { WORDS, catenary, paintSign } from './signs';
import { buildStall } from './stall';
import { SCANS, scanned } from './scans';
import { STALL, stallSolids } from './stations';
import { surfaces, weaveNormal } from './surfaces';
import { buildTerrace, bulbFrame, contactShade, edgeRail, solidShade, worldPose } from './terrace';
import { plaqueTexture, rng } from './textures';

const RADIUS = 8.6;
const THREADS = 30; // the weave's repeats across a towel
const DESIGNS = 8; // across the sheet below
const HERO = 7; // the last of them: the hero's
const BULBS = 30;
const everyThird = (n) => n % 3 === 0; // (the sign's bulbs: kept, not made a frame)

// the towels' cloth, eight side by side: the bath towels and shoulder cloths
// of a South Indian washing line (white with a woven border, the red check,
// stripes), and the hero's crimson with gold
function towelSheet() {
  const c = document.createElement('canvas');
  c.width = DESIGNS * 128;
  c.height = 256;
  const g = c.getContext('2d');
  const r = rng(41);
  const band = (i, y, h, colour) => {
    g.fillStyle = colour;
    g.fillRect(i * 128, y, 128, h);
  };
  const borders = (i, colours) => {
    colours.forEach((colour, k) => {
      band(i, 10 + k * 9, 6, colour);
      band(i, 240 - k * 9, 6, colour);
    });
  };
  const ground = (i, colour) => band(i, 0, 256, colour);
  // 0: white, a red and gold border
  ground(0, '#f3efe6');
  borders(0, ['#b3122e', '#d9a441', '#b3122e']);
  // 1: the red check
  ground(1, '#f1e9e2');
  g.fillStyle = 'rgba(190,24,40,0.55)';
  for (let k = 0; k < 8; k++) {
    g.fillRect(128 + k * 16, 0, 8, 256);
    g.fillRect(128, k * 32, 128, 16);
  }
  // 2: blue stripes
  ground(2, '#e9eef5');
  for (let y = 6; y < 256; y += 22) band(2, y, 9, '#2a5fb0');
  // 3: saffron, a gold border
  ground(3, '#f08a1c');
  borders(3, ['#ffd24a', '#7a2a08']);
  // 4: green, white stripes
  ground(4, '#1f7a4a');
  for (let y = 18; y < 256; y += 40) band(4, y, 6, '#eef3e6');
  borders(4, ['#eef3e6']);
  // 5: pink, white bands
  ground(5, '#e2578c');
  band(5, 28, 22, '#fbe9f0');
  band(5, 206, 22, '#fbe9f0');
  // 6: white, a green and red border
  ground(6, '#f5f1e8');
  borders(6, ['#1f7a4a', '#b3122e']);
  // 7: the hero's, crimson and gold
  ground(HERO, '#a30f22');
  borders(HERO, ['#f2c562', '#f2c562', '#7a0814', '#f2c562']);
  g.fillStyle = '#f2c562';
  for (let k = 0; k < 9; k++) {
    g.beginPath();
    g.arc(HERO * 128 + 10 + k * 13.5, 128, 3, 0, Math.PI * 2);
    g.fill();
  }
  // the weave: a grain over all of it, so no towel is a flat colour
  for (let k = 0; k < 5200; k++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.03 + r() * 0.05})`;
    g.fillRect(r() * c.width, r() * 256, 2, 1);
  }
  // the fringe at each end: the warp left loose, a gap between each tuft
  // (the cloth's alpha cuts the gaps out)
  for (let x = 0; x < c.width; x += 6) {
    g.clearRect(x + 3.5, 0, 2.5, 9 + r() * 3);
    g.clearRect(x + 3.5, 256 - 9 - r() * 3, 2.5, 12);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// what a folded towel shows: its folds' edges along one side, a band woven near its end
function foldSheet() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(0,0,0,0.16)';
  for (const y of [20, 42]) g.fillRect(0, y, 64, 2);
  g.fillStyle = 'rgba(0,0,0,0.3)';
  g.fillRect(6, 0, 3, 64);
  g.fillRect(12, 0, 1.5, 64);
  const r = rng(19);
  for (let k = 0; k < 500; k++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.04 + r() * 0.06})`;
    g.fillRect(r() * 64, r() * 64, 2, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// one towel over a line: the long half this side, the short half down the
// back. `hang` runs from nought at the line to one at the long half's hem
// (how far the wind may move each corner), `across` from -1 at one edge to 1
// at the other (where its folds fall); `phase` sets it apart from its
// neighbours.
function towel({ w, h, design, phase, at, yaw = 0, over = 0.3 }) {
  const part = (len, back) => {
    const geo = new THREE.PlaneGeometry(w, len, 8, back ? 6 : 14);
    geo.translate(0, -len / 2, back ? -0.035 : 0.035);
    const uv = geo.attributes.uv;
    const hang = new Float32Array(uv.count);
    const across = new Float32Array(uv.count);
    const ph = new Float32Array(uv.count).fill(phase);
    for (let i = 0; i < uv.count; i++) {
      const down = 1 - uv.getY(i); // nought at the line
      hang[i] = down * (len / h);
      across[i] = uv.getX(i) * 2 - 1;
      // (the cloth runs from this side's hem, up over the line, to the back's)
      uv.setXY(i, (design + 0.02 + uv.getX(i) * 0.96) / DESIGNS, back ? 1 - (len / h) * (1 - down) : (len / h) * (1 - down));
    }
    geo.setAttribute('aHang', new THREE.BufferAttribute(hang, 1));
    geo.setAttribute('aAcross', new THREE.BufferAttribute(across, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    return geo;
  };
  const parts = [part(h * (1 - over), false), part(h * over, true)];
  const geo = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  geo.rotateY(yaw);
  geo.translate(at.x, at.y, at.z);
  return geo;
}

// the cement's years: damp under each line where the washing drips, paler
// where the customers stand, oil by the tailor's treadle
function wornCement() {
  const lane = (d, wide) => Math.exp(-((d / wide) ** 2));
  return (x, z) => {
    let k = 0.92 + 0.07 * Math.sin(x * 1.7 + z * 0.9) * Math.sin(z * 1.3 - x * 0.4);
    for (const [half, lz] of STALL.lines) if (Math.abs(x) < half) k -= 0.2 * lane(z - lz, 0.45) * (0.6 + 0.4 * Math.sin(x * 3.3 + lz));
    k += 0.1 * lane(z - 6.3, 0.9) * (Math.abs(x) < 6 ? 1 : 0);
    k -= 0.22 * lane(Math.hypot(x - STALL.machine.x, z - STALL.machine.z - 0.2), 0.45);
    k -= 0.14 * (Math.hypot(x, z) / RADIUS) ** 6;
    return [k * 0.15, k * 0.142, k * 0.13];
  };
}

export function build({ kit, doors = [] }) {
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);
  const r = rng(77);
  const mats = surfaces({ keep });
  const b = bench(mats.sizes);
  const weave = budget().tier === 'low' ? null : keep(weaveNormal());
  // a cement floor, as a stall by the road stands on: a scan of one, stained
  // and worn (./scans.js), where it was the house's concrete wall (its
  // half-size copy on the low tier)
  const cement = scanned('cement', { keep, roughness: 1 });
  const group = buildTerrace({ radius: RADIUS, kit, keep, floor: { material: cement, metres: SCANS.cement.metres, shade: wornCement() } });
  // (the stall, the basket, the stand and the posts, each darkening the cement under it)
  group.add(contactShade(solidShade(stallSolids(), 0.5), keep));
  const time = { value: 0 };
  // the stall: its bamboo, the bench under its tarpaulin, the tailor's corner, the lamp (./stall.js)
  const stall = buildStall({ b, weave, keep });
  group.add(stall.group);

  // the lines: three, the back one highest so every row shows from the front
  const LINES = STALL.lines.map(([x, z, y]) => ({ x, z, y }));
  const cloth = [];
  let k = 0;
  for (const L of LINES) {
    const rope = catenary(new THREE.Vector3(-L.x, L.y, L.z), new THREE.Vector3(L.x, L.y, L.z), 0.32, 24);
    b.add('paint', 0xd8cdb4, tube(rope, 0.022, 5, 3));
    const n = 5;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      const at = rope[Math.round(u * 24)].clone();
      at.x += (r() - 0.5) * 0.25;
      const w = 1.25 + r() * 0.35;
      cloth.push(towel({ w, h: 2.5 + r() * 0.5, design: (k * 3 + i * 5 + Math.floor(r() * 2)) % (DESIGNS - 1), phase: r() * 6.28, at, over: 0.22 + r() * 0.2 }));
      // (its two pegs, and its price on a string beside it)
      for (const s of [-1, 1]) b.add('wood', 0xc9a26a, box(0.05, 0.17, 0.09, at.x + s * w * 0.3, at.y + 0.01, at.z));
      stall.tagAt(at.x + w * 0.5 + 0.1, at.y - 0.02, at.z, k + i);
      k += 1;
    }
  }

  // the hero's towel, on a brass stand in a gilt frame (no glass: it moves
  // in the wind like the rest, and behind an exhibit's glass its red went pink)
  const CASE = { x: 4.3, z: 5.1, ped: 0.9 };
  const gilt = [];
  const CASE_GLOW = 0.2;
  const marble = cyl(0.78, 0.86, CASE.ped, CASE.x, 0, CASE.z, 40);
  gilt.push(cyl(0.035, 0.05, 1.55, CASE.x, CASE.ped, CASE.z, 10), new THREE.CylinderGeometry(0.04, 0.04, 1.05, 10).rotateZ(Math.PI / 2).translate(CASE.x, CASE.ped + 1.55, CASE.z), cyl(0.26, 0.3, 0.05, CASE.x, CASE.ped, CASE.z, 24));
  cloth.push(towel({ w: 0.86, h: 2.05, design: HERO, phase: 1.3, at: new THREE.Vector3(CASE.x, CASE.ped + 1.59, CASE.z), over: 0.38 }));
  const cw = 1.5;
  const ch = 1.95;
  const e = 0.035;
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) gilt.push(box(e, ch, e, CASE.x + (x * cw) / 2, CASE.ped + ch / 2, CASE.z + (z * cw) / 2));
  for (const y of [CASE.ped, CASE.ped + ch]) {
    for (const z of [-1, 1]) gilt.push(box(cw, e, e, CASE.x, y, CASE.z + (z * cw) / 2));
    for (const x of [-1, 1]) gilt.push(box(e, e, cw, CASE.x + (x * cw) / 2, y, CASE.z));
  }
  for (const y of [0.05, CASE.ped - 0.04]) gilt.push(new THREE.TorusGeometry(0.82, 0.045, 8, 48).rotateX(Math.PI / 2).translate(CASE.x, y, CASE.z));
  const beam = kit.beam(CASE_GLOW);
  beam.position.set(CASE.x, CASE.ped + 3.5, CASE.z);
  group.add(beam);
  const ped = new THREE.Mesh(keep(marble), kit.marble);
  group.add(ped);
  // its plaque, on a lectern in front
  const stand = new THREE.Group();
  const lectern = new THREE.Mesh(keep(new RoundedBoxGeometry(1.9, 1.0, 0.08, 2, 0.03)), kit.gold);
  const plaqueMat = keep(new THREE.MeshStandardMaterial({ color: 0x120806, roughness: 0.4, metalness: 0.3 }));
  const plaque = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.7, 0.85)), plaqueMat);
  plaque.position.z = 0.045;
  const post = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.05, 0.08, 0.95, 12)), kit.gold);
  post.position.set(0, -0.6, -0.1);
  stand.add(lectern, plaque, post);
  stand.position.set(CASE.x, 1.05, CASE.z + 1.75);
  stand.rotation.x = -0.55;
  group.add(stand);

  // the bench's folded ones and the basket's rolled ones
  const BENCH = STALL.bench;
  const SHADES = [0xf3efe6, 0xb3122e, 0x2a5fb0, 0xf08a1c, 0x1f7a4a, 0xe2578c, 0xf2c562, 0xf5f1e8];
  const stacks = [7, 5, 8, 4];
  const folded = new THREE.InstancedMesh(keep(new RoundedBoxGeometry(0.66, 0.12, 0.92, 1, 0.05)), keep(new THREE.MeshStandardMaterial({ roughness: 0.95, map: keep(foldSheet()), normalMap: weave, normalScale: new THREE.Vector2(0.5, 0.5) })), stacks.reduce((a, c) => a + c, 0));
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const col = new THREE.Color();
  const one = new THREE.Vector3(1, 1, 1);
  let f = 0;
  stacks.forEach((n, s) => {
    for (let i = 0; i < n; i++) {
      q.setFromEuler(new THREE.Euler(0, (r() - 0.5) * 0.16, 0));
      folded.setMatrixAt(f, m4.compose(new THREE.Vector3(BENCH.x - 1.2 + s * 0.8 + (r() - 0.5) * 0.04, BENCH.top + 0.06 + i * 0.125, BENCH.z + (r() - 0.5) * 0.04), q, one));
      folded.setColorAt(f, col.set(SHADES[(s * 3 + i * 5) % SHADES.length]));
      f += 1;
    }
  });
  group.add(folded);
  const BASKET = STALL.basket;
  const rolls = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(0.15, 0.15, 0.72, 14)), folded.material, 9);
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rad = i === 8 ? 0 : 0.3;
    q.setFromEuler(new THREE.Euler((r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3));
    rolls.setMatrixAt(i, m4.compose(new THREE.Vector3(BASKET.x + Math.cos(a) * rad, 0.5 + r() * 0.08, BASKET.z + Math.sin(a) * rad), q, one));
    rolls.setColorAt(i, col.set(SHADES[(i * 3 + 1) % SHADES.length]));
  }
  group.add(rolls);

  // the signboard over the back, on two posts, its bulbs chasing round it
  const SIGN = { w: 8.4, h: 2.1, y: 6.2, z: -5.6 };
  for (const s of [-1, 1]) b.add('wood', 0x5a2a12, cyl(0.11, 0.13, SIGN.y - SIGN.h / 2 + 0.2, s * (SIGN.w / 2 - 0.5), 0, SIGN.z - 0.12));
  b.add('wood', 0x4a2210, box(SIGN.w - 1, 0.1, 0.08, 0, SIGN.y - SIGN.h / 2 - 0.4, SIGN.z - 0.12));
  b.add('paint', 0x3a0a0e, box(SIGN.w + 0.3, SIGN.h + 0.3, 0.12, 0, SIGN.y, SIGN.z - 0.07));
  const signMat = keep(new THREE.MeshStandardMaterial({ color: 0x8f0f1a, roughness: 0.7, emissive: 0xffffff, emissiveIntensity: 0 }));
  const sign = new THREE.Mesh(keep(new THREE.PlaneGeometry(SIGN.w, SIGN.h)), signMat);
  sign.position.set(0, SIGN.y, SIGN.z);
  group.add(sign);
  const bulbs = bulbFrame({ w: SIGN.w + 0.3, h: SIGN.h + 0.3, y: SIGN.y, z: SIGN.z + 0.04, count: BULBS, radius: 0.085, keep });
  group.add(bulbs.mesh);

  // the rail round the floor's edge, open at the door to the stair (./routes.js)
  gilt.push(...edgeRail({ radius: RADIUS - 0.5, doors, posts: 22 }));
  b.add('brass', 0xffffff, gilt);
  stall.finish();
  for (const surface of b.surfaces()) group.add(b.mesh(surface, surface === 'brass' ? kit.gold : mats[surface], keep));

  // the cloth: one mesh, moved in the vertex shader by a wind along each towel's own facing
  const sheet = keep(towelSheet());
  // (the weave: the same tile across every towel, each a design's width of the sheet)
  let woven = null;
  if (weave) {
    woven = keep(weave.clone());
    woven.repeat.set(THREADS * DESIGNS, THREADS * 2);
  }
  const clothMat = keep(new THREE.MeshStandardMaterial({ map: sheet, roughness: 0.95, side: THREE.DoubleSide, alphaTest: 0.5, normalMap: woven, normalScale: new THREE.Vector2(0.6, 0.6) }));
  clothMat.onBeforeCompile = (shader) => {
    shader.uniforms.time = time;
    shader.vertexShader = `uniform float time;\nattribute float aHang;\nattribute float aAcross;\nattribute float aPhase;\nvarying float vShade;\n${shader.vertexShader}`
      .replace(
        '#include <beginnormal_vertex>',
        // the folds a hung cloth falls into, deeper toward the hem, the light
        // on them and the dark in them (every line runs along the terrace's
        // x, so a fold's slope is along x)
        `#include <beginnormal_vertex>
      float foldAt = aAcross * 4.2 + aPhase * 3.0 + sin(time * 0.9 + aPhase) * 0.5;
      float fold = sin(foldAt) * 0.11 * aHang;
      objectNormal = normalize(vec3(-cos(foldAt) * 0.7 * aHang, 0.0, 1.0));
      vShade = mix(1.0, 0.6 + 0.4 * (0.5 + 0.5 * sin(foldAt)), min(1.0, aHang * 1.6));`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      float gust = sin(time * 1.6 + aPhase + aHang * 2.4) * 0.6 + sin(time * 2.7 + aPhase * 1.7 + position.x * 1.1) * 0.25 + 0.3;
      transformed.z += fold + gust * aHang * aHang * 0.5;`,
      );
    shader.fragmentShader = `varying float vShade;\n${shader.fragmentShader}`.replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb *= vShade;');
  };
  const towels = new THREE.Mesh(keep(mergeGeometries(cloth)), clothMat);
  cloth.forEach((g) => g.dispose());
  group.add(towels);

  // the street lamp's light: sodium, from where its lantern hangs
  const lamp = new THREE.PointLight(0xff8a26, 14, 17, 1.5);
  lamp.position.set(stall.lampAt[0], stall.lampAt[1] - 0.25, stall.lampAt[2]);
  group.add(lamp);

  group.traverse((o) => {
    if (o.isMesh) o.userData.stop = 'towels';
  });

  const ready = Promise.all([
    mats.ready,
    stall.ready,
    cement.userData.ready,
    paintSign({
      w: 1024,
      h: 256,
      lines: [
        { ...WORDS.towels, y: 108, size: 132, stroke: '#3a0408' },
        { en: 'TOWEL CENTRE  ·  EST. 2024', y: 206, size: 40, color: '#fff1c4', weight: 600 },
      ],
    }).then((tex) => {
      keep(tex);
      signMat.color.set(0xffffff);
      signMat.map = tex;
      signMat.emissiveMap = tex;
      signMat.emissiveIntensity = 0.5;
      signMat.needsUpdate = true;
    }),
    plaqueTexture({ wing: 'Worn on one shoulder. Never dropped.', title: 'The Hero’s Towel', number: 'The towel area' }).then((tex) => {
      keep(tex);
      plaqueMat.color.set(0xffffff);
      plaqueMat.map = tex;
      plaqueMat.emissive.set(0xffffff);
      plaqueMat.emissiveMap = tex;
      plaqueMat.emissiveIntensity = 0.18;
      plaqueMat.needsUpdate = true;
    }),
  ]).catch(() => {});

  return {
    group,
    pickables: [group],
    ready,
    // from its front, a little to one side and above, the whole of it in frame
    pose: () => worldPose(group, [0, 2.9, 0], [3.2, 5.6, 19]),
    update(dt, t) {
      time.value = t;
      // the bulbs: a run of light going round, every third one lit
      bulbs.chase(t, 6, everyThird);
    },
    dispose() {
      for (const d of disposables) d.dispose?.();
    },
  };
}
