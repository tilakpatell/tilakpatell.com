// The Star Destroyer's lift car, ridden between her decks (an addition beside
// the owner's rooms: he made no car, his passage and his hangar each end in a
// lift's door). A 2.4 m car of the decks' own kit (./deckKit.js): a roof bank,
// a rail at a hand's height, a wall panel with a row a deck, an indicator over
// the door that prints where the car is, and a slit in each door leaf through
// which the shaft's lamps pass as she runs. Where the car is, and what its
// panel offers, are ./liftCar.js's; the tour steps the car and this draws it.
//
//   LIFT_FIXTURES, LIFT_AIR: the car's lamps and its air (./deckLamps.js)
//   lift(texture, { car, ride }) → Promise<room>   as the tour's other rooms, with
//     at(): the car's floor middle in the hull's frame, now
//     nearby(): 'ride:<deck>' while a row of the panel for another deck is looked at
//     enter(): rides there (ride(deck), the tour's), and takes the prompt itself

import * as T from 'three';
import { DECK_EXPOSURE } from './rules';
import { createKit, FACE, LAMP, RAIL } from './deckKit';
import { beamsOf, createLamps, lampEnv } from './deckLamps';
import { lampOf, readout, shipNow } from './shipState';
import { CAR, DECKS, pick } from './liftCar';

const { half, height, panel } = CAR;
const AMBER = Object.freeze([1, 0.55, 0.16]);
export const LIFT_FIXTURES = Object.freeze([
  { id: 'bank', kind: 'bank', at: [0, height - 0.04, 0.1], size: [1.1, 0.46], colour: LAMP, power: 11 },
  // a lit column let into each corner, floor to roof: what a lift of hers is known by
  ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz], i) => ({ id: 'column-' + i, kind: 'glow', at: [sx * (half - 0.22), 1.5, sz * (half - 0.22)], size: [0.07, 2.3], colour: LAMP, power: 0.6, reach: 3.2 })),
  { id: 'panel', kind: 'glow', at: [panel.x + 0.35, panel.mid, panel.z], size: [0.42, panel.tall], colour: AMBER, power: 0.3, reach: 2 },
  { id: 'indicator', kind: 'glow', at: [0, 2.32, -half + 0.16], size: [0.9, 0.16], colour: [0.62, 0.9, 1], power: 0.8, reach: 2.4 },
  { id: 'battle', kind: 'battle', at: [0, height - 0.06, 0.85], size: [0.6, 0.1], power: 9, reach: 4 },
]);
export const LIFT_AIR = Object.freeze({
  beams: beamsOf(LIFT_FIXTURES, { drop: height, spread: 0.7, strength: 0.35 }),
  haze: [0.011, 0.014, 0.018], sigma: 0.045, reach: 6, exposure: DECK_EXPOSURE * 1.35,
});
const SHAFT = 4; // metres between the shaft's lamps

function board(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return { c: canvas.getContext('2d'), map, material: new T.MeshBasicMaterial({ map, color: new T.Color(1.7, 1.7, 1.7) }), w, h, key: '' };
}

export async function lift(texture, { car, ride }) {
  const scene = new T.Scene();
  scene.background = new T.Color(0x010204);
  const camera = new T.PerspectiveCamera(68, 1, 0.04, 40);
  const scan = texture('bridge-metal');
  scan.wrapS = scan.wrapT = T.RepeatWrapping;
  const shade = `{
    vec3 p = deckWorld;
    float ao = .4 + .6 * smoothstep(0., .35, p.y);
    ao *= .45 + .55 * smoothstep(0., .4, ${height.toFixed(2)} - p.y);
    ao *= .5 + .5 * smoothstep(0., .35, ${half.toFixed(2)} - max(abs(p.x), abs(p.z)));
    outgoingLight *= ao;
  }`;
  const kit = createKit({ scan, floors: [0], shade });
  const { m, box, frame, tells } = kit;
  scene.environment = lampEnv(LAMP);
  scene.environmentIntensity = 0.6;
  const lamps = createLamps(scene, LIFT_FIXTURES, { face: FACE });
  const deckBoard = board(512, 96), rows = board(256, 480);

  // ── the shell: a ribbed plate deck, a dark roof, panelled walls ──
  box(m.deck, 0, -0.05, 0, half * 2, 0.1, half * 2);
  for (let x = -half + 0.4; x < half; x += 0.4) box(m.black, x, 0.003, 0, 0.014, 0.006, half * 2);
  box(m.trim, 0, 0.004, 0, 1.5, 0.008, half * 2 - 0.3);
  box(m.black, 0, height + 0.15, 0, half * 2 + 0.4, 0.3, half * 2 + 0.4);
  for (const z of [-0.8, 0.8]) box(m.dark, 0, height - 0.07, z, half * 2, 0.14, 0.16);
  for (const [sx, sz] of [[-1, 0], [1, 0], [0, 1]]) {
    frame(sx * half, 0, sz * half, sx ? -sx * Math.PI / 2 : Math.PI, () => {
      // (in this frame the wall is at z 0 and the car is toward +z)
      box(m.dark, 0, height / 2, -0.15, half * 2 + 0.3, height, 0.3);
      box(m.black, 0, 0.14, 0.03, half * 2, 0.28, 0.06); // the kick band
      for (const x of [-0.8, 0, 0.8]) box(m.paint, x, height / 2 + 0.14, 0.035, 0.72, height - 0.5, 0.07, { shape: 'soft' });
      for (const x of [-0.4, 0.4]) box(m.gun, x, height / 2, 0.05, 0.05, height, 0.1);
      box(m.gun, 0, height - 0.3, 0.05, half * 2, 0.08, 0.1);
      // a rail at a hand's height, on its standoffs (not across the panel)
      if (sx >= 0) {
        box(m.trim, 0, RAIL, 0.11, 0.045, half * 2 - 0.5, 0.045, { shape: 'round', rz: Math.PI / 2 });
        for (const x of [-0.8, 0, 0.8]) box(m.gun, x, RAIL, 0.06, 0.03, 0.03, 0.1);
      }
    });
  }
  // ── the door: its frame, two leaves shut on a seam, a slit of armoured glass in each ──
  const dz = -half;
  box(m.dark, 0, (height + 2.2) / 2, dz - 0.15, half * 2 + 0.3, height - 2.2, 0.3);
  for (const s of [-1, 1]) {
    box(m.dark, s * (half + CAR.door) / 2, 1.1, dz - 0.15, half - CAR.door, 2.2, 0.3);
    box(m.gun, s * (CAR.door + 0.06), 1.1, dz + 0.02, 0.12, 2.2, 0.14, { shape: 'soft' });
    // (a leaf in four plates round its slit: x 0.39 … 0.51, y 1.0 … 1.9)
    box(m.light, s * 0.198, 1.1, dz - 0.04, 0.384, 2.2, 0.08);
    box(m.light, s * 0.705, 1.1, dz - 0.04, 0.39, 2.2, 0.08);
    box(m.light, s * 0.45, 0.5, dz - 0.04, 0.12, 1.0, 0.08);
    box(m.light, s * 0.45, 2.05, dz - 0.04, 0.12, 0.3, 0.08);
    for (const y of [0.99, 1.91]) box(m.gun, s * 0.45, y, dz + 0.004, 0.17, 0.03, 0.02);
    box(m.gun, s * CAR.door / 2, 0.42, dz + 0.005, CAR.door - 0.16, 0.5, 0.03, { shape: 'soft' });
    box(m.gun, s * 0.02, 1.1, dz + 0.01, 0.03, 2.2, 0.03);
  }
  box(m.gun, 0, 2.23, dz + 0.02, CAR.door * 2 + 0.24, 0.1, 0.14, { shape: 'soft' });
  // the indicator over the door, and the deck panel on the port wall
  box(m.black, 0, 2.42, dz + 0.05, 1.06, 0.26, 0.08, { shape: 'soft' });
  box(deckBoard.material, 0, 2.42, dz + 0.095, 0.96, 0.18, 1, { shape: 'flat' });
  // (its housing stands proud of the wall's cladding: the face is at panel.x)
  box(m.black, (panel.x - half) / 2 - 0.01, panel.mid, panel.z, half + panel.x - 0.02, panel.tall + 0.1, 0.5, { shape: 'soft' });
  box(rows.material, panel.x, panel.mid, panel.z, 0.42, panel.tall, 1, { shape: 'flat', ry: Math.PI / 2 });
  frame(panel.x - 0.03, 0.82, panel.z, Math.PI / 2, () => kit.panel(0, 0, 0, 0.42, 0.3));

  // ── the lamps' own fittings ──
  for (const f of LIFT_FIXTURES) {
    if (f.kind === 'bank') {
      box(m.dark, f.at[0], f.at[1] + 0.05, f.at[2], f.size[0] + 0.2, 0.1, f.size[1] + 0.16);
      for (const o of [-0.33, 0, 0.33]) box(lamps.faces.white, f.at[0] + o * f.size[0], f.at[1] - 0.005, f.at[2], f.size[0] / 3 - 0.07, 0.03, f.size[1], { shape: 'soft' });
    }
    if (f.id.startsWith('column')) {
      const [x, y, z] = f.at;
      const sx = Math.sign(x), sz = Math.sign(z);
      // (a chamfer across the corner: its housing, and the lit face turned to the car's middle)
      box(m.dark, sx * (half - 0.1), height / 2, sz * (half - 0.1), 0.3, height, 0.3, { ry: Math.PI / 4 });
      box(lamps.faces.white, x, y, z, f.size[0], f.size[1], 0.02, { ry: Math.atan2(-sx, -sz) });
      for (const dy of [-1, 1]) box(m.gun, x, y + dy * (f.size[1] / 2 + 0.04), z, 0.13, 0.05, 0.04, { ry: Math.atan2(-sx, -sz) });
    }
    if (f.kind === 'battle') {
      box(m.black, f.at[0], f.at[1] + 0.03, f.at[2], f.size[0] + 0.12, 0.07, f.size[1] + 0.1);
      box(lamps.faces.red, f.at[0], f.at[1], f.at[2], f.size[0], 0.04, f.size[1], { shape: 'soft' });
    }
  }
  const furniture = kit.count();
  kit.build(scene);

  // The shaft beyond the slits: its lamps, a row every four metres, pass as the car runs
  // (rungs for the run down the tower, posts for the run across; the run along the spine
  // has them dead ahead, where the door is).
  const shaft = new T.Group();
  shaft.name = 'lift-shaft';
  shaft.userData.outside = true;
  const lampGeo = new T.BoxGeometry(1, 1, 1);
  const rungs = [], posts = [];
  for (let i = 0; i < 3; i++) {
    const rung = new T.Mesh(lampGeo, tells.white);
    rung.scale.set(1.6, 0.07, 0.04);
    const post = new T.Mesh(lampGeo, tells.white);
    post.scale.set(0.07, 1.4, 0.04);
    rungs.push(rung);
    posts.push(post);
    shaft.add(rung, post);
  }
  shaft.position.set(0, 0, dz - 0.34);
  // (the slits' armoured glass: dark, and a little of the car's lamps in it)
  const glass = new T.MeshStandardMaterial({ color: 0x0a1016, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.42 });
  const panes = [-1, 1].map((s) => {
    const pane = new T.Mesh(lampGeo, glass);
    pane.scale.set(0.12, 0.9, 0.012);
    pane.position.set(s * 0.45, 1.45, dz - 0.04);
    return pane;
  });
  // (the shaft's own dark behind the leaves, so a slit never opens on the room's far plane)
  const back = new T.Mesh(lampGeo, new T.MeshBasicMaterial({ color: 0x020304 }));
  back.scale.set(2.4, 2.4, 0.02);
  back.position.set(0, 1.2, -0.3);
  shaft.add(back);
  scene.add(shaft, ...panes);
  const wrap = (v, span) => ((((v + span / 2) % span) + span) % span) - span / 2;

  const tone = (alarm) => (alarm === 'red' ? '#ff5a4a' : '#8fe6ff');
  function paint(alarm, looked) {
    const riding = car.phase !== 'docked';
    const name = DECKS.find((d) => d.deck === car.deck).name.toUpperCase();
    const ticks = Math.round(car.share() * 16);
    const top = `${riding}|${name}|${ticks}|${alarm}`;
    if (top !== deckBoard.key) {
      deckBoard.key = top;
      const { c, w, h } = deckBoard;
      c.fillStyle = '#04090d';
      c.fillRect(0, 0, w, h);
      c.fillStyle = c.strokeStyle = tone(alarm);
      c.lineWidth = 3;
      c.strokeRect(5, 5, w - 10, h - 10);
      c.font = 'bold 40px monospace';
      c.textBaseline = 'middle';
      c.fillText(name, 22, riding ? 36 : h / 2);
      if (riding) for (let i = 0; i < 16; i++) c.fillRect(22 + i * 29, 66, 22, i < ticks ? 14 : 3);
      deckBoard.map.needsUpdate = true;
    }
    const side = `${car.deck}|${riding}|${looked}|${alarm}`;
    if (side !== rows.key) {
      rows.key = side;
      const { c, w, h } = rows;
      c.fillStyle = '#04090d';
      c.fillRect(0, 0, w, h);
      c.textBaseline = 'middle';
      DECKS.forEach((d, i) => {
        // (the canvas spans the panel's height: a row's middle by its height on the wall)
        const y = ((panel.mid + panel.tall / 2 - panel.rows[i]) / panel.tall) * h, here = d.deck === car.deck;
        c.fillStyle = c.strokeStyle = here ? tone(alarm) : looked === d.deck && !riding ? '#ffd28a' : '#c07a2a';
        c.lineWidth = looked === d.deck && !riding ? 6 : 3;
        c.strokeRect(14, y - 38, w - 28, 76);
        if (here) c.fillRect(22, y - 30, 14, 60);
        c.font = 'bold 30px monospace';
        c.fillText(d.deck.toUpperCase(), 50, y - 8);
        c.font = '18px monospace';
        c.fillText(here ? (riding ? 'UNDER WAY' : 'THIS DECK') : d.name.toUpperCase(), 50, y + 22);
      });
      rows.map.needsUpdate = true;
    }
  }
  const looked = () => (car.phase === 'docked' ? pick(camera.position.toArray(), camera.rotation.y, camera.rotation.x) : null);

  const spots = [{ name: 'Lift', position: [0.2, 1.62, 0.45], target: [-1.2, panel.mid, 0.25] }];
  camera.position.fromArray(spots[0].position);
  camera.lookAt(...spots[0].target);
  paint('none', null);
  let clock = 0;
  return {
    scene, camera, spots, bounds: [-CAR.reach, CAR.reach, -CAR.reach, CAR.reach],
    air: LIFT_AIR, fixtures: LIFT_FIXTURES, lamps, furniture, live: true,
    at: () => car.at(),
    nearby() {
      const deck = looked();
      return deck && deck !== car.deck ? 'ride:' + deck : null;
    },
    enter() {
      const deck = looked();
      if (deck && deck !== car.deck) ride(deck);
      return false;
    },
    update(dt) {
      clock += dt;
      const { alarm } = readout(shipNow());
      lamps.set(lampOf(alarm, clock));
      paint(alarm, looked());
      const [x, y] = car.at();
      const [vx, vy] = car.velocity();
      rungs.forEach((rung, i) => {
        rung.visible = Math.abs(vy) > 0.2;
        rung.position.y = 1.45 + wrap(-y + i * SHAFT, SHAFT * 3);
      });
      posts.forEach((post, i) => {
        post.visible = Math.abs(vx) > 0.2;
        post.position.set(wrap(-x + i * SHAFT, SHAFT * 3), 1.45, 0);
      });
    },
    dispose() {
      lamps.dispose();
      lampGeo.dispose();
      glass.dispose();
      back.material.dispose();
      kit.dispose();
      for (const b of [deckBoard, rows]) {
        b.map.dispose();
        b.material.dispose();
      }
    },
  };
}
