// The gate home (homeGate.js), drawn: the hyperspace gate you came in by,
// seen from inside the galaxy. It is the universe map's own gate (gateway.js's
// buildMouth: the Imperial ring, gateRing.js, its grey hull, pylons, emitters
// and running lights, turned to whoever's looking, and the field in it, a
// window on hyperspace's tunnel of streaking light running away to a light
// at its far end, crackling between the emitters round its edge), its field
// in Home's gold where the way in is blue: the colour of the way back on the
// universe map (HOME_GATE.accent), so the two read as a pair. Its tunnel
// opens toward where you came out (`place`'s `face`), so seen from off to one
// side its far end stands off the middle and the mouth has depth.
//
// Over it a glint, a small star that keeps its size on the screen, so it's
// found from across the system; it fades as you come up to the gate. And a
// gold light from its middle on whatever flies up to it (`light`, kept beside
// the group and not in it: a light that came and went with the group would
// change the count of lights and build every lit material again).
//
// Its gold is set against the galaxy's lens (look.js): the tunnel's body is
// kept under the lens's shoulder (it rounds anything over 0.8 off toward
// white, and the first gate went cream there), and only its emitters, the
// crackle between them and the light at the far end are over the bloom's 1.4.
//
// As you come out by it (arrive()), it opens from small and flares, the way
// you came in burst open behind you; its clock runs only while you can see
// it (`seen`), from ARRIVE.lead on, so it plays as the cover lifts: the
// galaxy's first frames are drawn under its loading veil and the jump's
// overlay, and a flare begun there was over before either had gone.
//
// createHomeGate({ small, canvasOf }) → { group, light, uniforms, place(at, face), update(t, dt, camera, shown, seen), arrive(), flash(), dispose() }
//   face: the way its tunnel opens ([x, y, z]: toward where you came out, or the planet)
//   shown: false hides it and puts its light out (in a jump's tunnel, inside a level's own area)
//   seen: false while the view is covered (the loading veil, the jump's overlay): an arrival waits
//   canvasOf(size): a canvas to paint the glint on (the document's; a test hands its own)

import * as THREE from 'three';
import { HOME_GATE } from './homeGate';
import { buildMouth } from './gateway';

// Hyperspace in Home's gold, in linear light (gatewayGlsl.js's HYPERSPACE
// names each): amber cloud and pale gold light over a plum dark, violet in
// the cloud's hollows (gold on brown was mud: the dark is what gives the
// blue its depth), a warm white at the far end, and the emitters and the
// crackle between them pale gold over the bloom
export const GOLD_HYPERSPACE = Object.freeze({
  DEEP: [0.035, 0.006, 0.03],
  MID: [0.74, 0.33, 0.045],
  HOT: [0.95, 0.72, 0.36],
  CREST: [1.0, 0.62, 0.2],
  HOLLOW: [0.45, 0.08, 0.62],
  END: [1.0, 0.92, 0.76],
  END_GLOW: [1.0, 0.5, 0.12],
  STREAK: [1.0, 0.66, 0.28],
  EDGE_GLOW: [1.2, 0.66, 0.2],
  ARC: [1.6, 1.15, 0.6],
  NODE: [2.8, 2.0, 1.0],
});

const GOLD = new THREE.Color(HOME_GATE.accent);
const AMBER = new THREE.Color('#ff9a3d');
const HOT = new THREE.Color('#fff0cf');
// its light on a ship: this much at one unit off, falling with the distance (not its square: felt from further), gone by `reach`.
// A warm kiss and no more: a hull in the sun is already near the bloom's threshold, and more would set the whole ship glowing
const LIGHT = { power: 15, reach: 190 };
// the glint: full from this far, gone by this near (the mouth itself is seen by then)
const GLINT = { far: 520, near: 160 };
// coming out by it, in seconds of it seen: `lead` for the cover's last moment (the jump's
// overlay clearing), then open from `from` of its size over `open`, its flare gone by `glow`
export const ARRIVE = Object.freeze({ lead: 0.5, open: 0.9, glow: 2.6, from: 0.12, flare: 1.4 });
// (out a little past its size and back, as a door bursts open)
const burst = (k) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;

const glowDot = (ctx, x, y, r, colour, core = '#ffffff', heart = 0.28) => {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, core);
  g.addColorStop(heart, colour);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
};

// the glint: a soft heart, a long streak across and a shorter one up, as a lens draws a far light
export function paintGlint(ctx, size) {
  const c = size / 2;
  ctx.clearRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'lighter';
  glowDot(ctx, c, c, c * 0.42, 'rgba(255, 255, 255, 0.4)', 'rgba(255, 255, 255, 1)', 0.22);
  for (const [sx, sy, a] of [
    [1, 0.035, 0.85],
    [0.03, 0.62, 0.7],
  ]) {
    ctx.save();
    ctx.translate(c, c);
    ctx.scale(sx, sy);
    glowDot(ctx, 0, 0, c, `rgba(255, 255, 255, ${a * 0.4})`, `rgba(255, 255, 255, ${a})`, 0.3);
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'source-over';
}

const documentCanvas = (size) => Object.assign(document.createElement('canvas'), { width: size, height: size });
const smooth = (a, b, x) => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

export function createHomeGate({ small = false, canvasOf = documentCanvas } = {}) {
  const group = new THREE.Group();
  group.name = HOME_GATE.id;
  group.visible = false; // (till it's placed)

  // the gate, its field the size the rules fly through
  const mouth = buildMouth(HOME_GATE.r, { small, colours: GOLD_HYPERSPACE });
  group.add(mouth.face);
  const { uT, uPulse } = mouth.uniforms;

  // found from far off: the glint, the same size on the screen wherever you are
  const canvas = canvasOf(128);
  paintGlint(canvas.getContext('2d'), 128);
  const glintTex = new THREE.CanvasTexture(canvas);
  const glintMat = new THREE.SpriteMaterial({ map: glintTex, toneMapped: false, sizeAttenuation: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const glint = new THREE.Sprite(glintMat);
  glint.name = 'glint';
  glint.renderOrder = 3; // (over the gate's crackle)
  glint.scale.setScalar(0.08);
  group.add(glint);

  // and its light on whoever comes up to it (beside the group: see the top of the file)
  const lamp = new THREE.PointLight(GOLD.clone().lerp(AMBER, 0.5), 0, LIGHT.reach, 1);
  lamp.name = `${HOME_GATE.id}-light`;

  const front = new THREE.Vector3(0, 0, 1);
  let lit = 0; // (a flash as you go through, or come out by it: flash())
  let coming = null; // (seconds seen since arrive(), or null: not arriving)
  let placed = false;
  return {
    group,
    light: lamp,
    uniforms: mouth.uniforms,
    place(at, face = [-at[0], -at[1], -at[2]]) {
      group.position.set(at[0], at[1], at[2]);
      lamp.position.copy(group.position);
      front.set(face[0], face[1], face[2]);
      if (front.lengthSq() < 1e-9) front.set(0, 0, 1);
      front.normalize();
      placed = true;
      lit = 0;
      coming = null;
      mouth.face.scale.setScalar(1);
    },
    update(t, dt, camera, shown = true, seen = true) {
      group.visible = placed && shown;
      if (!group.visible) {
        lamp.intensity = 0;
        return;
      }
      lit = Math.max(0, lit - dt * 1.2);
      // coming out by it: shut down small under the cover, then open and flaring once it's seen
      let arriving = 0;
      if (coming !== null) {
        if (seen) coming += dt;
        const k = Math.max(0, coming - ARRIVE.lead);
        const open = Math.min(1, k / ARRIVE.open);
        mouth.face.scale.setScalar(ARRIVE.from + (1 - ARRIVE.from) * (open < 1 ? burst(open) : 1));
        arriving = k > 0 ? ARRIVE.flare * (1 - Math.min(1, k / ARRIVE.glow)) ** 2 : ARRIVE.flare;
        if (k >= ARRIVE.glow) {
          coming = null;
          mouth.face.scale.setScalar(1);
          arriving = 0;
        }
      }
      // a slow breath with a quicker flutter on it, as the way in has, and a flare as you go through
      const pulse = 0.5 + 0.35 * Math.sin(t * 1.6) + 0.15 * Math.sin(t * 5.3);
      const flare = Math.max(lit, arriving);
      uT.value = t;
      uPulse.value = pulse + flare * 1.6;
      lamp.intensity = LIGHT.power * (0.85 + pulse * 0.15 + flare * 3);
      if (!camera) return;
      const off = mouth.aim(camera, group.position, front);
      const far = smooth(GLINT.near, GLINT.far, off);
      glintMat.color.copy(GOLD).lerp(HOT, 0.4).multiplyScalar((1.3 + pulse * 0.4) * far);
      glint.visible = far > 0.01;
    },
    flash() {
      lit = 1;
    },
    // come out by it: it opens and flares as soon as it's seen (update's `seen`)
    arrive() {
      coming = 0;
      mouth.face.scale.setScalar(ARRIVE.from);
    },
    dispose() {
      group.removeFromParent();
      lamp.removeFromParent();
      group.clear();
      mouth.dispose();
      glintTex.dispose();
      glintMat.dispose();
    },
  };
}
