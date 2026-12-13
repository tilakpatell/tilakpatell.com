// The net centre: the internet café of a small town in the 2000s, on its own
// terrace under the island's rim. A row of plywood cabins under a tin
// awning on a mosaic floor, a beige computer in each (./cafe.js builds them
// and the counter, the fan, the cooler and the rest); the middle one's fat
// monitor is lit with a list of Telugu films, a plastic chair pulled up to
// it, and the signboard over it all (ఇంటర్నెట్ సెంటర్, ₹20 an hour). Sit down at
// it (the page's button) and the page opens what's on its screen (./Computer.jsx).
//
// build({ kit }) → { group, pickables, pose(), update(dt, t), ready, dispose }

import * as THREE from 'three';
import { buildCafe } from './cafe';
import { bench, box, cyl } from './craft';
import { FILMS } from './films';
import { WORDS, canTelugu, paintSign } from './signs';
import { NET, netSolids } from './stations';
import { SCANS, scanned } from './scans';
import { surfaces } from './surfaces';
import { buildTerrace, bulbFrame, contactShade, edgeRail, nearOnly, solidShade, worldPose } from './terrace';

const RADIUS = 6.6;
const SIGN = { w: 6.6, h: 1.7, y: 5.3, z: -3.9 };
const DESK = NET.desk.top;
const everyOther = (n) => n % 2 === 0; // (the sign's bulbs: kept, not made a frame)
const LAMP = 7; // the bulb: enough to warm the plywood, not to bleach the plastic under it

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

// the mosaic's years: a film of dust toward the rope and under the desks,
// rubbed bright where the chairs are pulled in and out and along the way round
function wornMosaic() {
  const lane = (d, wide) => Math.exp(-((d / wide) ** 2));
  const front = NET.desk.z + NET.desk.deep / 2;
  return (x, z) => {
    const out = Math.hypot(x, z) / RADIUS;
    let k = 0.8 - 0.24 * out ** 4;
    if (z < front && Math.abs(x) < 4.1) k -= 0.28;
    let rubbed = 0;
    for (const s of [NET.chair, ...NET.stools]) rubbed = Math.max(rubbed, lane(Math.hypot(x - s.x, z - s.z), 0.75));
    rubbed = Math.max(rubbed, 0.7 * lane(z - 2.4, 0.8) * (Math.abs(x) < 4.4 ? 1 : 0), 0.7 * lane(Math.hypot(x, z) - 4.95, 0.5) * (z < 1 ? 1 : 0));
    k += 0.16 * rubbed + 0.04 * Math.sin(x * 2.3 + z) * Math.sin(z * 1.9);
    return [k, k * (0.99 - 0.02 * out), k * (0.97 - 0.05 * out)];
  };
}

export function build({ kit, doors = [] }) {
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);
  // the cabins, the desk and the counter are plywood, its veneer scanned (it
  // was the house's weathered planks, which drew a plank's dark joint every
  // hand across a sheet that has none); the floor and the awning are scans
  // too, where a canvas was painted for the floor (./scans.js)
  const mats = surfaces({ keep });
  mats.wood = scanned('plywood', { keep, roughness: 1, normalScale: 0.6 });
  const b = bench({ ...mats.sizes, wood: SCANS.plywood.metres, tin: SCANS.tin.metres });
  const floorMat = scanned('mosaic', { keep, own: true, color: 0xf2ece4, roughness: 1, normalScale: 0.8 });
  const group = buildTerrace({ radius: RADIUS, kit, keep, floor: { material: floorMat, metres: SCANS.mosaic.metres, shade: wornMosaic(), step: 0.4 } });

  // the cabins and everything in them, the counter, the cooler, the mat
  // (./cafe.js), each darkening the mosaic under it, the most under the desks
  const cafe = buildCafe({ b, keep });
  group.add(cafe.group);
  group.add(contactShade([...solidShade(netSolids(), 0.5), [0, NET.desk.z - 0.1, 8.6, NET.desk.deep + 0.9, 0, 0.45]], keep));
  // the signboard on two posts, braced to each other
  for (const s of [-1, 1]) b.add('wood', 0x5a2a12, cyl(0.1, 0.12, SIGN.y - SIGN.h / 2 + 0.2, s * (SIGN.w / 2 - 0.45), 0, SIGN.z - 0.12));
  b.add('wood', 0x4a2210, box(SIGN.w - 0.9, 0.1, 0.08, 0, SIGN.y - SIGN.h / 2 - 0.35, SIGN.z - 0.12));
  b.add('paint', 0x101c3a, box(SIGN.w + 0.3, SIGN.h + 0.3, 0.12, 0, SIGN.y, SIGN.z - 0.07));
  // the rail round the floor's edge, open at the door to the stair (./routes.js)
  b.add('brass', 0xffffff, edgeRail({ radius: RADIUS - 0.5, doors, posts: 18 }));
  // galvanised sheet, its paint gone in patches to the zinc and the rust (seen
  // from under it as well as from over it); its ribs are the scan's relief
  const tin = scanned('tin', { keep, own: true, metalness: 1, roughness: 1, side: THREE.DoubleSide });
  // (the keys, the cables and the counter's things: from near only)
  const small = nearOnly();
  group.add(small.holder);
  for (const surface of b.surfaces()) {
    const [name, fine] = surface.split(':');
    (fine ? small : group).add(b.mesh(surface, name === 'brass' ? kit.gold : name === 'tin' ? tin : mats[name], keep));
  }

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
  // the one bulb under the awning: tungsten, warm on the plywood and the floor
  const lamp = new THREE.PointLight(0xffb060, LAMP, 15, 1.6);
  lamp.position.set(cafe.bulb[0], cafe.bulb[1] - 0.12, cafe.bulb[2]);
  group.add(lamp);

  group.traverse((o) => {
    if (o.isMesh) o.userData.stop = 'net';
  });

  const painted = paintSign({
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
  const ready = Promise.all([painted, mats.ready, cafe.ready, mats.wood.userData.ready, floorMat.userData.ready, tin.userData.ready]);

  return {
    group,
    pickables: [group],
    ready,
    // from in front of the booth, over the chair's shoulder
    pose: () => worldPose(group, [0, 2.5, -0.6], [2.6, 4.3, 11.5]),
    update(dt, t) {
      bulbs.chase(t, 5, everyOther);
      // an old tube: never quite steady
      const k = 0.74 + Math.sin(t * 47) * 0.025;
      screenMat.color.setRGB(k, k, k * 1.04);
      cafe.glass.color.setRGB(k * 0.9, k * 0.9, k * 0.94);
      glow.intensity = 4 + Math.sin(t * 3.1) * 0.4;
      // (a filament on a small town's mains: it dips now and then)
      lamp.intensity = LAMP * (0.94 + 0.06 * Math.sin(t * 1.3) * Math.sin(t * 9.1));
      cafe.update(dt);
    },
    dispose() {
      for (const d of disposables) d.dispose?.();
    },
  };
}
