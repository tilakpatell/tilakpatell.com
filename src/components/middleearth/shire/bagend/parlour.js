// Bag End’s parlour, the night after the party: a round room panelled in
// oak under plaster, its ceiling a shallow dome on curved beams, floorboards
// and a braided rug; the hearth on the north wall with its fire, the
// mantel with Bilbo’s envelope, a clock and candlesticks; an armchair
// buttoned in red leather by the fire, a round table, a bookcase full of
// books, the maps of the Shire and of Wilderland on the wall, a barometer
// by the door, the round green door itself, a round window on the night,
// and the passage arch through to Bilbo’s study. Its surfaces are the
// study’s own canvases (../../redbook/studyArt.js), so the two rooms are one
// house. Gandalf stands by the fire, and the Ring’s steps (../rules.js’s
// RING_STEPS) move the Ring as they always did: out of the envelope, into
// the fire, where the letters show, and out again with the tongs.
//
//   buildParlour({ mats, size, keep, env }) → { group, update(step, t, dt) → { at, look } | null,
//     fire (its light), dispose }  (the camera for the Ring’s steps; null for the others)

import * as THREE from 'three';
import { makePerson } from '../people';
import { castDo } from '../../cast3d';
import { canvasMap } from '../../redbook/mats';
import { doorArt, floorArt, panelArt, plasterArt, rugArt, shelfArt, stoneArt, vaultArt, woodArt } from '../../redbook/studyArt';
import { paintMap } from '../../mapPaint';
import { rounded } from '../../../../lib/three/grain';
import { rng } from '../../../../lib/texture';
import { makeCanvas } from '../../../../lib/paint';
import { canvasTexture, hot } from '../../nodes/stage';

export const R = 4.6; // the parlour’s radius
const H = 2.7; // to where the dome starts

// The fire-letters, round the band: flowing strokes, as they show in the heat.
function lettersArt() {
  const c = makeCanvas(1024, 64);
  const g = c.getContext('2d');
  const rand = rng(7);
  g.strokeStyle = '#ffd27a';
  g.lineCap = 'round';
  g.lineWidth = 3.2;
  g.shadowColor = '#ff6a14';
  g.shadowBlur = 10;
  let x = 10;
  while (x < 1010) {
    const w = 14 + rand() * 18;
    g.beginPath();
    g.moveTo(x, 40);
    g.bezierCurveTo(x + w * 0.2, 14 + rand() * 10, x + w * 0.8, 14 + rand() * 10, x + w, 38);
    if (rand() < 0.5) {
      g.moveTo(x + w * 0.5, 38);
      g.lineTo(x + w * 0.5 + (rand() - 0.5) * 6, 50 + rand() * 8);
    }
    g.stroke();
    if (rand() < 0.55) {
      g.beginPath();
      g.arc(x + w * 0.5, 9 + rand() * 4, 2.2, 0, Math.PI * 2);
      g.fillStyle = '#ffd27a';
      g.fill();
    }
    x += w + 4 + rand() * 6;
  }
  return c;
}

// the barometer’s face: a dial of brass and card, its needle at Fair
function dialArt(px) {
  const c = makeCanvas(px, px);
  const g = c.getContext('2d');
  const r = px / 2;
  g.fillStyle = '#b8893c';
  g.beginPath();
  g.arc(r, r, r, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#efe3c4';
  g.beginPath();
  g.arc(r, r, r * 0.82, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#2b2116';
  g.lineWidth = px / 160;
  for (let i = 0; i <= 30; i++) {
    const a = Math.PI * 0.75 + (i / 30) * Math.PI * 1.5;
    const k = i % 5 ? 0.72 : 0.64;
    g.beginPath();
    g.moveTo(r + Math.cos(a) * r * 0.78, r + Math.sin(a) * r * 0.78);
    g.lineTo(r + Math.cos(a) * r * k, r + Math.sin(a) * r * k);
    g.stroke();
  }
  g.fillStyle = '#2b2116';
  g.font = `600 ${Math.round(px / 11)}px Cinzel, Georgia, serif`;
  g.textAlign = 'center';
  g.fillText('RAIN', r * 0.55, r * 1.35);
  g.fillText('FAIR', r * 1.45, r * 1.35);
  g.lineWidth = px / 60;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(r, r);
  g.lineTo(r + Math.cos(-0.6) * r * 0.62, r + Math.sin(-0.6) * r * 0.62);
  g.stroke();
  return c;
}

export function buildParlour({ mats, size = 1, keep, env = null }) {
  const g = new THREE.Group();
  const px = (n) => Math.max(64, Math.round(n * size));
  const tex = (canvas, repeat = null) => {
    const t = keep(canvasMap(canvas, { repeat: Boolean(repeat), aniso: 8 }));
    if (repeat) t.repeat.set(...repeat);
    return t;
  };
  const put = (geo, material, x = 0, y = 0, z = 0, parent = g) => {
    const m = new THREE.Mesh(keep(geo), material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  // ── the room ──
  const oak = mats.lit({ map: tex(woodArt(px(512), px(256))), roughness: 0.55 });
  const beamMat = mats.lit({ map: tex(woodArt(px(256), px(64), { tone: [64, 40, 22], seed: 9 }), [4, 1]), roughness: 0.8 });
  // the wall: panelling to the dado, plaster over it to the dome
  put(new THREE.CylinderGeometry(R, R, 1.25, 64, 1, true), mats.lit({ map: tex(panelArt(px(1024), px(256)), [6, 1]), roughness: 0.7, side: THREE.BackSide }), 0, 0.625, 0);
  put(new THREE.CylinderGeometry(R, R, H - 1.25, 64, 1, true), mats.lit({ map: tex(plasterArt(px(256)), [10, 2]), roughness: 0.95, side: THREE.BackSide }), 0, 1.25 + (H - 1.25) / 2, 0);
  put(new THREE.TorusGeometry(R - 0.03, 0.035, 8, 96), beamMat, 0, 1.25, 0).rotation.x = Math.PI / 2;
  put(new THREE.TorusGeometry(R - 0.02, 0.05, 8, 96), beamMat, 0, 0.06, 0).rotation.x = Math.PI / 2;
  const dome = put(new THREE.SphereGeometry(R, 64, 16, 0, Math.PI * 2, 0, Math.PI / 2), mats.lit({ map: tex(vaultArt(px(512), px(256)), [4, 1]), roughness: 0.85, side: THREE.BackSide }), 0, H, 0);
  dome.scale.y = 0.42;
  // the beams, from the wall up to the middle of the dome, and the ring they meet at
  const arc = keep(new THREE.TorusGeometry(R * 0.985, 0.08, 8, 28, Math.PI / 2));
  for (let i = 0; i < 10; i++) {
    const b = new THREE.Mesh(arc, beamMat);
    b.position.y = H;
    b.scale.set(1, 0.42, 1);
    b.rotation.y = (i / 10) * Math.PI * 2;
    g.add(b);
  }
  put(new THREE.TorusGeometry(R - 0.06, 0.09, 8, 96), beamMat, 0, H, 0).rotation.x = Math.PI / 2;
  put(new THREE.CylinderGeometry(0.35, 0.35, 0.12, 24), beamMat, 0, H + R * 0.42 - 0.08, 0);
  put(new THREE.CircleGeometry(R, 64).rotateX(-Math.PI / 2), mats.lit({ map: tex(floorArt(px(512), px(512)), [5, 5]), roughness: 0.75 }), 0, 0.001, 0);
  put(new THREE.CircleGeometry(1.6, 48).rotateX(-Math.PI / 2), mats.lit({ map: tex(rugArt(px(512))), roughness: 1 }), 0, 0.01, 0.3);

  // ── the hearth, on the north wall (−z) ──
  const stone = mats.lit({ map: tex(stoneArt(px(512), px(512)), [2, 1]), roughness: 0.95 });
  const fp = new THREE.Group();
  fp.position.set(0, 0, -R + 0.45);
  g.add(fp);
  put(new THREE.BoxGeometry(2.4, 1.7, 0.7), stone, 0, 0.85, -0.12, fp);
  put(new THREE.PlaneGeometry(1.2, 0.95), mats.lit({ color: 0x000000, roughness: 1 }), 0, 0.5, 0.235, fp);
  put(new THREE.TorusGeometry(0.64, 0.12, 12, 24, Math.PI), stone, 0, 0.95, 0.26, fp);
  put(new THREE.BoxGeometry(2.7, 0.16, 1.05), stone, 0, 0.08, 0.36, fp);
  // the mantel, its clock, its candlesticks and the envelope
  put(new THREE.BoxGeometry(2.7, 0.12, 0.44), oak, 0, 1.76, 0.1, fp);
  const brass = mats.lit({ color: 0xc8a050, metalness: 0.7, roughness: 0.35 });
  put(new THREE.CylinderGeometry(0.12, 0.14, 0.32, 24), beamMat, -0.95, 1.98, 0.1, fp);
  put(new THREE.CircleGeometry(0.09, 24), mats.lit({ map: tex(dialArt(px(256))), roughness: 0.6 }), -0.95, 2.0, 0.23, fp);
  const flames = [];
  for (const x of [0.75, 1.05]) {
    put(new THREE.CylinderGeometry(0.03, 0.05, 0.22, 16), brass, x, 1.93, 0.1, fp);
    put(new THREE.CylinderGeometry(0.025, 0.025, 0.14, 16), mats.lit({ color: 0xf2ead8, roughness: 0.8 }), x, 2.1, 0.1, fp);
    const f = new THREE.Sprite(mats.glow('#ffc870', 0.95));
    f.scale.set(0.04, 0.07, 1);
    f.position.set(x, 2.2, 0.1);
    fp.add(f);
    const halo = new THREE.Sprite(mats.glow('#ff9a3a', 0.3));
    halo.scale.setScalar(0.26);
    halo.position.copy(f.position);
    fp.add(halo);
  }
  const envelope = new THREE.Group();
  envelope.position.set(0.05, 1.93, 0.14);
  envelope.rotation.x = -0.25;
  put(new THREE.BoxGeometry(0.42, 0.28, 0.02), mats.lit({ color: 0xf4ecd8, roughness: 0.9 }), 0, 0, 0, envelope);
  put(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 16).rotateX(Math.PI / 2), mats.lit({ color: 0xa01818, roughness: 0.5 }), 0, 0, 0.015, envelope);
  fp.add(envelope);
  // the logs and the fire on them: flames that lick, embers under, sparks
  const logs = mats.lit({ map: tex(woodArt(px(128), px(64), { tone: [46, 30, 18], seed: 4 }), [2, 1]), roughness: 0.9 });
  for (const [x, r] of [[-0.25, 0.3], [0.22, -0.4], [0, 0.1]]) put(new THREE.CylinderGeometry(0.07, 0.08, 0.7, 16).rotateZ(Math.PI / 2), logs, x * 0.4, 0.22, 0.34 + r * 0.05, fp).rotation.y = r;
  for (let i = 0; i < 9; i++) {
    const f = new THREE.Sprite(mats.glow(['#ff7a2a', '#ffb347', '#ffd27a'][i % 3], 1));
    f.position.set((i - 4) * 0.075, 0.42, 0.34 + (i % 2) * 0.05);
    fp.add(f);
    flames.push(f);
  }
  const embers = new THREE.Sprite(mats.glow('#ff5a1a', 0.9));
  embers.scale.set(1.0, 0.3, 1);
  embers.position.set(0, 0.22, 0.42);
  fp.add(embers);
  const blaze = new THREE.Sprite(mats.glow('#ff9a3a', 0.45));
  blaze.scale.set(1.6, 1.1, 1);
  blaze.position.set(0, 0.55, 0.45);
  fp.add(blaze);

  // ── the furniture ──
  const leather = mats.lit({ color: 0x7a2a1c, roughness: 0.55 });
  const chair = new THREE.Group();
  chair.position.set(-1.8, 0, -1.8);
  chair.rotation.y = 0.7;
  put(rounded(new THREE.BoxGeometry(0.9, 0.24, 0.85, 4, 2, 4)), leather, 0, 0.36, 0.02, chair);
  put(rounded(new THREE.BoxGeometry(0.92, 0.95, 0.24, 4, 6, 2)), leather, 0, 0.8, -0.36, chair);
  for (const s of [-1, 1]) {
    put(rounded(new THREE.BoxGeometry(0.17, 0.42, 0.84, 2, 3, 4)), leather, s * 0.46, 0.5, 0, chair);
    put(new THREE.CylinderGeometry(0.09, 0.09, 0.84, 16).rotateX(Math.PI / 2), leather, s * 0.46, 0.72, 0, chair);
    for (const z of [-0.36, 0.36]) put(new THREE.CylinderGeometry(0.03, 0.025, 0.24, 12), beamMat, s * 0.4, 0.12, z, chair);
  }
  g.add(chair);
  const table = new THREE.Group();
  table.position.set(1.9, 0, -1.2);
  put(new THREE.CylinderGeometry(0.62, 0.6, 0.06, 40), oak, 0, 0.72, 0, table);
  put(new THREE.CylinderGeometry(0.07, 0.12, 0.66, 16), oak, 0, 0.36, 0, table);
  put(new THREE.CylinderGeometry(0.32, 0.36, 0.05, 32), oak, 0, 0.03, 0, table);
  put(new THREE.CylinderGeometry(0.03, 0.03, 0.18, 16), mats.lit({ color: 0xf2ead8, roughness: 0.8 }), 0.2, 0.84, -0.1, table);
  const tf = new THREE.Sprite(mats.glow('#ffc870', 0.95));
  tf.scale.set(0.04, 0.07, 1);
  tf.position.set(0.2, 0.96, -0.1);
  table.add(tf);
  // a pipe and a tobacco jar where the book lay; the book is on the study’s desk now
  put(new THREE.CylinderGeometry(0.05, 0.055, 0.12, 20), mats.lit({ color: 0x8a6a3a, roughness: 0.4 }), -0.18, 0.81, 0.12, table);
  put(new THREE.CylinderGeometry(0.018, 0.014, 0.04, 14), beamMat, 0.05, 0.77, 0.22, table);
  g.add(table);
  // the bookcase, full of Bilbo’s books (the study’s painting of them)
  const shelf = new THREE.Group();
  shelf.position.set(R - 0.5, 0, 0.6);
  shelf.rotation.y = -Math.PI / 2 - 0.15;
  put(new THREE.BoxGeometry(1.7, 2.1, 0.38), beamMat, 0, 1.05, -0.02, shelf);
  put(new THREE.PlaneGeometry(1.56, 1.96), mats.lit({ map: tex(shelfArt(px(512), px(1024))), roughness: 0.8 }), 0, 1.05, 0.172, shelf);
  g.add(shelf);
  // the maps: the Shire’s, and Thror’s copy of Wilderland, in frames
  const maps = mats.lit({ map: tex(paintMap(px(1024))), roughness: 0.95 });
  for (const [a, w, h] of [[Math.PI * 0.62, 0.9, 0.63], [Math.PI * 0.82, 0.6, 0.42]]) {
    const frame = new THREE.Group();
    frame.position.set(Math.sin(a) * (R - 0.03), 1.75, Math.cos(a) * (R - 0.03));
    frame.rotation.y = a + Math.PI;
    put(new THREE.BoxGeometry(w + 0.07, h + 0.07, 0.03), beamMat, 0, 0, 0, frame);
    put(new THREE.PlaneGeometry(w, h), maps, 0, 0, 0.017, frame);
    g.add(frame);
  }
  // the barometer by the door
  const baro = new THREE.Group();
  const ba = Math.PI * 0.9;
  baro.position.set(Math.sin(ba) * (R - 0.04), 1.5, Math.cos(ba) * (R - 0.04));
  baro.rotation.y = ba + Math.PI;
  put(new THREE.CylinderGeometry(0.19, 0.19, 0.05, 32).rotateX(Math.PI / 2), beamMat, 0, 0, 0, baro);
  put(new THREE.CircleGeometry(0.15, 32), mats.lit({ map: tex(dialArt(px(256))), roughness: 0.4 }), 0, 0, 0.027, baro);
  g.add(baro);
  // the round green door, its brass knob in the middle, in its frame
  const door = new THREE.Group();
  door.position.set(0, 0, R - 0.06);
  put(new THREE.CircleGeometry(1.05, 48), mats.lit({ map: tex(doorArt(px(512))), roughness: 0.6 }), 0, 1.05, 0, door).rotation.y = Math.PI;
  put(new THREE.TorusGeometry(1.08, 0.08, 10, 48), beamMat, 0, 1.05, -0.02, door);
  put(new THREE.SphereGeometry(0.07, 16, 12), brass, 0, 1.05, -0.05, door);
  g.add(door);
  // the round window, the night over the Hill in it
  const win = new THREE.Group();
  win.position.set(-R + 0.1, 1.55, 1.2);
  win.rotation.y = Math.PI / 2 - 0.25;
  put(new THREE.CircleGeometry(0.55, 40), mats.lit({ color: 0x0a1020, emissive: hot(0x2a3a6a, 0.8), roughness: 0.2 }), 0, 0, 0, win);
  put(new THREE.TorusGeometry(0.57, 0.06, 10, 40), oak, 0, 0, 0, win);
  put(new THREE.BoxGeometry(1.1, 0.05, 0.04), oak, 0, 0, 0, win);
  put(new THREE.BoxGeometry(0.05, 1.1, 0.04), oak, 0, 0, 0, win);
  g.add(win);
  // the passage arch through to the study, east of the hearth
  const arch = new THREE.Group();
  const aa = -Math.PI * 0.3;
  arch.position.set(Math.sin(aa) * (R - 0.05), 0, Math.cos(aa) * (R - 0.05));
  arch.rotation.y = aa + Math.PI;
  put(new THREE.PlaneGeometry(1.2, 1.5), mats.lit({ color: 0x0e0905, roughness: 1 }), 0, 0.75, 0.01, arch);
  put(new THREE.CircleGeometry(0.6, 32, 0, Math.PI), mats.lit({ color: 0x0e0905, roughness: 1 }), 0, 1.5, 0.01, arch);
  put(new THREE.TorusGeometry(0.64, 0.07, 10, 32, Math.PI), beamMat, 0, 1.5, 0.02, arch);
  for (const s of [-1, 1]) put(new THREE.BoxGeometry(0.12, 1.5, 0.1), beamMat, s * 0.64, 0.75, 0.02, arch);
  g.add(arch);

  // ── the light: the fire, and a fill from the candles ──
  const fire = new THREE.PointLight(0xff9a48, 22, 12, 2);
  fire.position.set(0, 0.7, -R + 1.0);
  g.add(fire);
  const fill = new THREE.PointLight(0xffc890, 2.4, 9, 2);
  fill.position.set(1.9, 1.6, -1.2);
  g.add(fill);
  g.add(new THREE.HemisphereLight(0x6a7898, 0x2a1c12, 0.35));

  // ── Gandalf by the fire, and the Ring ──
  const gandalf = makePerson('gandalf');
  gandalf.group.position.set(1.55, 0, -2.6);
  gandalf.group.rotation.y = -Math.PI / 2 - 0.5;
  g.add(gandalf.group);
  // (gold mirrors the room, or it draws black)
  const ringMat = new THREE.MeshStandardMaterial({ color: 0xffcf5a, metalness: 1, roughness: 0.18, emissive: new THREE.Color(0xff6a14), emissiveIntensity: 0, envMap: env });
  const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(0.09, 0.02, 16, 48)), ringMat);
  ring.visible = false;
  g.add(ring);
  const letters = new THREE.Mesh(
    keep(new THREE.CylinderGeometry(0.098, 0.098, 0.034, 48, 1, true)),
    new THREE.MeshBasicMaterial({ map: keep(canvasTexture(lettersArt(), null, { repeat: [1, 1] })), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, color: hot(0xffffff, 2.4) }),
  );
  letters.rotation.x = Math.PI / 2;
  ring.add(letters);

  const HEARTH = new THREE.Vector3(0.06, 0.3, -R + 1.02);
  const PALM = new THREE.Vector3(0, 1.35, 0.9);
  const S = { step: 'envelope', t: 0, from: new THREE.Vector3(), heat: 0 };
  const tmp = new THREE.Vector3();
  const cam = { at: new THREE.Vector3(), look: new THREE.Vector3() };

  const update = (step, t, dt) => {
    if (step !== S.step) {
      S.from.copy(ring.visible ? ring.position : envelope.getWorldPosition(tmp).sub(g.getWorldPosition(new THREE.Vector3())));
      S.step = step;
      S.t = 0;
    }
    S.t += dt;
    const k = Math.min(1, S.t / 1.1);
    const ease = k * k * (3 - 2 * k);
    const ringStep = step === 'fire' || step === 'letters' || step === 'safe';
    envelope.visible = step === 'envelope';
    ring.visible = ringStep;
    gandalf.group.visible = step === 'envelope' || ringStep;
    if (step === 'fire') {
      ring.position.lerpVectors(S.from, PALM, ease);
      ring.rotation.set(t * 0.6, t * 0.9, 0);
      S.heat = Math.max(0, S.heat - dt);
    } else if (step === 'letters') {
      tmp.lerpVectors(S.from, HEARTH, ease);
      tmp.y += Math.sin(k * Math.PI) * 0.5;
      ring.position.copy(tmp);
      ring.rotation.set(Math.PI / 2, 0, t * 0.2);
      S.heat = Math.min(1, S.heat + dt * 0.45);
    } else if (step === 'safe') {
      tmp.lerpVectors(S.from, PALM, ease);
      ring.position.copy(tmp);
      ring.rotation.set(Math.PI / 2 - 0.9 * ease, t * 0.4, 0);
      S.heat = Math.max(0, S.heat - dt * 0.35);
    }
    ringMat.emissiveIntensity = S.heat * 2.6;
    ringMat.color.setRGB(1, 0.81 - S.heat * 0.2, 0.35 - S.heat * 0.2);
    letters.material.opacity = Math.max(0, Math.min(1, (S.heat - 0.55) * 3)) * (step === 'safe' ? Math.max(0, 1 - S.t * 0.4) : 1);
    // the fire, flickering, the flames licking
    fire.intensity = 19 + Math.sin(t * 13) * 2.4 + Math.sin(t * 29) * 1.6 + S.heat * 9.5;
    flames.forEach((f, i) => {
      const lick = 0.5 + 0.5 * Math.sin(t * (7 + i * 1.7) + i * 2.1);
      f.scale.set(0.2 + 0.08 * lick, 0.42 + 0.3 * lick, 1);
      f.position.y = 0.4 + 0.12 * lick;
    });
    gandalf.body.rotation.z = Math.sin(t * 0.8) * 0.03;
    gandalf.head.rotation.y = Math.sin(t * 0.5) * 0.25 - 0.2;
    castDo(gandalf, { look: ring.visible ? ring : null });
    if (!ringStep && step !== 'envelope') return null;
    if (step === 'letters') {
      cam.at.set(0.15, 0.85, -R + 2.05);
      cam.look.set(0.06, 0.3, -R + 1.02);
    } else if (step === 'envelope') {
      cam.at.set(-0.5, 1.75, -0.4);
      cam.look.set(0.1, 1.65, -R);
    } else {
      cam.at.set(0, 1.65, 1.9);
      cam.look.copy(ring.position);
    }
    return cam;
  };

  return { group: g, update, fire };
}
