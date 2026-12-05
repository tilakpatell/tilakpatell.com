// The net centre: the internet café of a small town, on its own terrace
// under the island's rim. One beige computer in a plywood booth, its fat
// monitor lit with a list of Telugu films, a plastic chair pulled up to it,
// and the signboard over it (ఇంటర్నెట్ సెంటర్, ₹20 an hour). Sit down at it
// (the page's button) and the page opens what's on its screen (./NetCentre.jsx).
//
// build({ kit }) → { group, pickables, pose(), update(dt, t), ready, dispose }

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FILMS } from './films';
import { WORDS, canTelugu, paintSign } from './signs';
import { buildTerrace, bulbFrame, edgeRail, tint, worldPose } from './terrace';

const RADIUS = 6.6;
const SIGN = { w: 6.6, h: 1.7, y: 5.3, z: -3.9 };
const DESK = 1.25; // its top
const BEIGE = 0xd8cfb8;

const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const cyl = (r0, r1, h, x, y, z, seg = 10) => new THREE.CylinderGeometry(r0, r1, h, seg).translate(x, y + h / 2, z);

// what's on the monitor: the program's window, a few films down its list
function screenTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const g = c.getContext('2d');
  g.fillStyle = '#3a6ea5';
  g.fillRect(0, 0, 512, 384);
  g.fillStyle = '#ece9d8';
  g.fillRect(18, 14, 476, 322);
  const bar = g.createLinearGradient(0, 14, 0, 46);
  bar.addColorStop(0, '#2f6fe0');
  bar.addColorStop(1, '#0831a8');
  g.fillStyle = bar;
  g.fillRect(18, 14, 476, 32);
  g.fillStyle = '#fff';
  g.font = '700 19px Tahoma, Verdana, sans-serif';
  g.textBaseline = 'middle';
  g.fillText('Telugu Movies', 28, 31);
  g.fillStyle = '#c8361c';
  g.fillRect(462, 19, 26, 22);
  g.fillStyle = '#fff';
  g.fillRect(26, 56, 460, 272);
  const te = canTelugu();
  FILMS.slice(0, 8).forEach((f, i) => {
    const y = 74 + i * 32;
    if (i === 0) {
      g.fillStyle = '#0a246a';
      g.fillRect(26, y - 16, 460, 32);
    }
    g.fillStyle = i === 0 ? '#fff' : '#1b1b1b';
    g.font = `${te ? 600 : 400} 20px ${te ? "'Noto Sans Telugu', 'Kohinoor Telugu', 'Nirmala UI', Gautami, 'Lohit Telugu', sans-serif" : 'Tahoma, Verdana, sans-serif'}`;
    g.fillText(te ? f.te : f.title, 36, y, 370);
    g.font = '400 17px Tahoma, Verdana, sans-serif';
    g.fillText(String(f.year), 432, y);
  });
  g.fillStyle = '#245edb';
  g.fillRect(0, 348, 512, 36);
  g.fillStyle = '#2c8a30';
  g.fillRect(0, 348, 92, 36);
  g.fillStyle = '#fff';
  g.font = '700 18px Tahoma, Verdana, sans-serif';
  g.fillText('start', 22, 367);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function build({ kit, doors = [] }) {
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);
  const group = buildTerrace({ radius: RADIUS, kit, keep });
  const matte = [];

  // the booth: a desk between two plywood sides, a back to it
  matte.push(tint(box(3.6, 0.1, 1.7, 0, DESK - 0.05, -0.6), 0x9a7446));
  for (const s of [-1, 1]) matte.push(tint(box(0.08, 2.6, 2.3, s * 1.85, 1.3, -0.5), 0x8a6a3c));
  matte.push(tint(box(3.78, 2.6, 0.08, 0, 1.3, -1.6), 0x7a5c32));
  // the computer: the monitor on its foot, the tower beside it, keys and a mouse
  matte.push(tint(box(1.5, 1.2, 1.15, -0.35, DESK + 0.82, -0.85), BEIGE), tint(box(0.9, 0.14, 0.8, -0.35, DESK + 0.12, -0.85), 0xc4bba4), tint(cyl(0.2, 0.3, 0.12, -0.35, DESK, -0.85, 16), 0xc4bba4));
  matte.push(tint(box(0.55, 1.25, 1.15, 1.25, DESK + 0.63, -0.85), BEIGE), tint(box(0.4, 0.07, 0.02, 1.25, DESK + 0.95, -0.265), 0x8f8a78), tint(box(0.07, 0.07, 0.02, 1.38, DESK + 0.5, -0.265), 0x2c8a30));
  matte.push(tint(box(1.25, 0.06, 0.42, -0.35, DESK + 0.03, 0.0), 0xcfc6ae), tint(box(0.17, 0.06, 0.27, 0.62, DESK + 0.03, 0.02), 0xcfc6ae));
  // the chair: red plastic, pulled up
  matte.push(tint(box(0.95, 0.09, 0.9, -0.3, 0.92, 1.25), 0xc81e2c), tint(box(0.95, 1.0, 0.09, -0.3, 1.45, 1.68), 0xc81e2c));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) matte.push(tint(cyl(0.045, 0.055, 0.9, -0.3 + sx * 0.4, 0, 1.25 + sz * 0.38, 8), 0xa81622));
  // the signboard on two posts
  for (const s of [-1, 1]) matte.push(tint(cyl(0.1, 0.12, SIGN.y - SIGN.h / 2 + 0.2, s * (SIGN.w / 2 - 0.45), 0, SIGN.z - 0.12), 0x5a2a12));
  matte.push(tint(box(SIGN.w + 0.3, SIGN.h + 0.3, 0.12, 0, SIGN.y, SIGN.z - 0.07), 0x101c3a));
  const wood = new THREE.Mesh(keep(mergeGeometries(matte)), keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })));
  matte.forEach((g) => g.dispose());
  group.add(wood);
  // the rail round the floor's edge, open at the door to the stair (./routes.js)
  const railG = edgeRail({ radius: RADIUS - 0.5, doors, posts: 18 });
  const rail = new THREE.Mesh(keep(mergeGeometries(railG)), kit.gold);
  railG.forEach((g) => g.dispose());
  group.add(rail);

  const signMat = keep(new THREE.MeshStandardMaterial({ color: 0x143a8f, roughness: 0.7, emissive: 0xffffff, emissiveIntensity: 0 }));
  const sign = new THREE.Mesh(keep(new THREE.PlaneGeometry(SIGN.w, SIGN.h)), signMat);
  sign.position.set(0, SIGN.y, SIGN.z);
  group.add(sign);
  const bulbs = bulbFrame({ w: SIGN.w + 0.3, h: SIGN.h + 0.3, y: SIGN.y, z: SIGN.z + 0.04, count: 26, radius: 0.08, keep });
  group.add(bulbs.mesh);

  // the monitor's face, brighter than the room, and its light on the desk
  const screenMat = keep(new THREE.MeshBasicMaterial({ color: 0x1a2a44, toneMapped: false }));
  const screen = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.2, 0.9)), screenMat);
  screen.position.set(-0.35, DESK + 0.84, -0.268);
  group.add(screen);
  const glow = new THREE.PointLight(0x9ac4ff, 4, 8, 1.6);
  glow.position.set(-0.35, DESK + 0.9, 0.5);
  group.add(glow);
  const lamp = new THREE.PointLight(0xffd2a0, 12, 16, 1.5);
  lamp.position.set(0, 6.4, 3);
  group.add(lamp);

  group.traverse((o) => {
    if (o.isMesh) o.userData.stop = 'net';
  });

  const ready = paintSign({
    w: 1024,
    h: 264,
    bg: '#143a8f',
    edge: '#ffd24a',
    lines: [
      { ...WORDS.net, y: 108, size: 118, stroke: '#061436' },
      { en: 'NET CENTRE  ·  ₹20 AN HOUR', y: 208, size: 42, color: '#fff1c4', weight: 600 },
    ],
  })
    .then((tex) => {
      keep(tex);
      signMat.color.set(0xffffff);
      signMat.map = tex;
      signMat.emissiveMap = tex;
      signMat.emissiveIntensity = 0.5;
      signMat.needsUpdate = true;
      // (after the sign: the faces it waited for are in by now)
      screenMat.map = keep(screenTexture());
      screenMat.color.set(0xffffff);
      screenMat.needsUpdate = true;
    })
    .catch(() => {});

  return {
    group,
    pickables: [group],
    ready,
    // from in front of the booth, over the chair's shoulder
    pose: () => worldPose(group, [0, 2.5, -0.6], [2.6, 4.3, 11.5]),
    update(dt, t) {
      bulbs.chase(t, 5, (n) => n % 2 === 0);
      // an old tube: never quite steady
      const k = 0.74 + Math.sin(t * 47) * 0.025;
      screenMat.color.setRGB(k, k, k * 1.04);
      glow.intensity = 4 + Math.sin(t * 3.1) * 0.4;
    },
    dispose() {
      for (const d of disposables) d.dispose?.();
    },
  };
}
