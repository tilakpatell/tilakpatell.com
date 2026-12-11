// The fire through a great portal, drawn (crossingFire.js has its numbers):
// the bolts fired at the ship riding the crossing, the deflector round it,
// the bolts it turns back at whoever fired them, the splash of one it lets
// through, and through the Rift the Gromflomites that fire them.
//
// The Gromflomites are the map’s own, built in code (universe/shared/
// foes.js, trafficModels.js’s, taken by import() as a page warms its
// crossing: warmFoes), one built a crossing and copied for each, buzzing
// their wings. One struck by its own bolt turned back tumbles away.
//
// All of it in the crossing’s scene (crossingScene.js), in its ride units,
// over its picture (renderOrder past the traffic’s), light added to what’s
// there as the ride’s engines’ glow is (premultiplied over a clear canvas).
// Every part is in the scene from the start, so its shaders link with the
// rest before the first frame, and unseen till the fire has something to
// show.
//
// warmFoes(look, load) → Promise: the Gromflomites’ builder, here (and kept)
// crossingBolts(look, { make, rand }) → { holder, pictures(), update(s, { target,
//   firing }), press(s), state, shake, dispose() } | null
//   `s` the crossing’s seconds from its pull; `target` where the ship is
//   ({ at: [x, y, z], half: [x, y] }, its half size across and up), null
//   without one; `firing` whether new shots may be fired

import * as THREE from 'three';
import { BACK, FIRE, TUMBLE, boltAt, createGuard, foesOf, promptAt, shooterAt, shootersOf, shotsBy } from './crossingFire';
import { clamp, ease } from './timeline';

let built = null; // universe/shared/foes.js’s buildTraffic, once here

export function warmFoes(look, load = () => import('../universe/shared/foes')) {
  if (!FIRE[look]?.foes || built) return Promise.resolve();
  return Promise.resolve()
    .then(load)
    .then((m) => {
      if (typeof m?.buildTraffic === 'function') built = m.buildTraffic;
    })
    .catch(() => {}); // (none here: the Rift rides with its saucers alone)
}

// light added to what’s there, as much as its alpha (rideShip.js’s)
const added = {
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.SrcAlphaFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
};
const ORDER = 1.45; // (over the traffic, 1.4; the streaks, 1; under the flash, 2)
const BOLTS = 12;
const SPARKS = 72;
// a bolt’s length and thickness (ride units), and how they grow with how far
// off it is, so a turbolaser 200 off still reads; the Gromflomites’ blasters shorter
// (coming nearly straight at the camera a bolt is seen end on, so it reads by its glow: chunky, as the films’ are)
const LOOK = { destroyer: { len: 3.2, core: 0.05, glow: 0.2 }, gromflomite: { len: 1.2, core: 0.03, glow: 0.12 } };
const GROW = 1 / 9;

const SHIELD_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  vP = normalize(position);
  gl_Position = projectionMatrix * mv;
}
`;
// the deflector: a rim of light round the ship as it’s raised, rippling,
// and a bright spot where a bolt meets it
const SHIELD_FRAG = /* glsl */ `
uniform vec3 uColour;
uniform float uUp;
uniform float uHit;
uniform vec3 uAt;
uniform float uTime;
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
void main() {
  float rim = pow(1.0 - abs(dot(vN, vV)), 2.2);
  float ripple = 0.75 + 0.25 * sin(dot(vP, vec3(13.0, 17.0, 11.0)) - uTime * 9.0);
  float spot = pow(max(dot(vP, uAt), 0.0), 10.0);
  float a = rim * ripple * (0.18 + 0.75 * uUp) * step(0.001, uUp + uHit) + spot * (uHit * 1.4 + uUp * 0.25) + rim * uHit * 0.5;
  gl_FragColor = vec4(uColour, clamp(a, 0.0, 1.0));
}
`;

// a soft round dot, for the sparks
function dotPicture() {
  const n = 32;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const r = Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2);
      data.set([255, 255, 255, Math.round(Math.max(0, 1 - r) ** 1.8 * 255)], (y * n + x) * 4);
    }
  }
  const t = new THREE.DataTexture(data, n, n);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const UP = new THREE.Vector3(0, 1, 0);
const v3 = new THREE.Vector3();

export function crossingBolts(look, { make = built, rand = Math.random } = {}) {
  const fire = FIRE[look];
  if (!fire) return null;
  // through the Rift: its Gromflomites, at random, if their builder is here (else no fire: nothing to fire it)
  let model = null;
  if (fire.foes && typeof make === 'function') {
    try {
      model = make('gromflomite');
    } catch (err) {
      if (import.meta.env.DEV) console.warn('[hyperspace] the Gromflomites would not build', err);
    }
  }
  if (fire.foes && !model) return null;
  const foes = model ? foesOf(look, rand) : [];
  const shooters = shootersOf(look, foes, rand);
  if (!shooters.length) {
    model?.dispose();
    return null;
  }
  const kind = fire.foes ? 'gromflomite' : 'destroyer';
  const size = LOOK[kind];
  const colour = new THREE.Color(...fire.colour);
  const white = new THREE.Color(1.6, 1.6, 1.6).lerp(colour, 0.25);

  const holder = new THREE.Object3D();
  const own = [];
  const keep = (x) => (own.push(x), x);

  // the bolts: a white core in a coloured glow, along +y, scaled to each
  const rod = keep(new THREE.CylinderGeometry(1, 1, 1, 8, 1));
  const coreMat = keep(new THREE.MeshBasicMaterial({ color: white, transparent: true, depthWrite: false, toneMapped: false, fog: false, ...added }));
  const glowMat = keep(new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.7, depthWrite: false, toneMapped: false, fog: false, ...added }));
  const bolts = [];
  for (let i = 0; i < BOLTS; i++) {
    const g = new THREE.Object3D();
    const core = new THREE.Mesh(rod, coreMat);
    const glow = new THREE.Mesh(rod, glowMat);
    for (const m of [core, glow]) {
      m.renderOrder = ORDER;
      m.frustumCulled = false;
    }
    g.add(glow, core);
    g.scale.setScalar(1e-4); // (unseen till fired)
    holder.add(g);
    bolts.push({ g, core, glow });
  }
  const placeBolt = (b, at, dir, far, k = 1) => {
    const grow = Math.max(1, far * GROW);
    const len = Math.max(size.len, far * 0.05) * k;
    b.g.position.set(at[0] - (dir[0] * len) / 2, at[1] - (dir[1] * len) / 2, at[2] - (dir[2] * len) / 2);
    b.g.quaternion.setFromUnitVectors(UP, v3.set(...dir));
    b.g.scale.set(1, len, 1);
    b.core.scale.set(size.core * grow, 1, size.core * grow);
    b.glow.scale.set(size.glow * grow, 1, size.glow * grow);
    b.g.visible = true;
  };

  // the deflector
  const shieldU = { uColour: { value: colour.clone() }, uUp: { value: 0 }, uHit: { value: 0 }, uAt: { value: new THREE.Vector3(0, 0, 1) }, uTime: { value: 0 } };
  const shield = new THREE.Mesh(
    keep(new THREE.SphereGeometry(1, 32, 16)),
    keep(new THREE.ShaderMaterial({ vertexShader: SHIELD_VERT, fragmentShader: SHIELD_FRAG, uniforms: shieldU, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, ...added })),
  );
  shield.renderOrder = ORDER + 0.02;
  shield.frustumCulled = false;
  shield.scale.setScalar(1e-4);
  holder.add(shield);

  // the sparks: a splash on the shields, a burst where a bolt turned back lands
  const sparkAt = new Float32Array(SPARKS * 3);
  const sparkLit = new Float32Array(SPARKS * 3);
  const sparkGeo = keep(new THREE.BufferGeometry());
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkAt, 3));
  sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkLit, 3));
  const dot = keep(dotPicture());
  // (a few pixels across wherever they are: a burst on a Star Destroyer 150 off reads as one by the ship)
  const sparkMat = keep(new THREE.PointsMaterial({ map: dot, size: 7, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, fog: false, ...added }));
  const sparks = new THREE.Points(sparkGeo, sparkMat);
  sparks.renderOrder = ORDER + 0.04;
  sparks.frustumCulled = false;
  holder.add(sparks);
  const flying = []; // { p, v, born, life, k }
  const burst = (at, n, speed, s, k = 1) => {
    for (let i = 0; i < n; i++) {
      if (flying.length >= SPARKS) flying.shift();
      const a = rand() * Math.PI * 2;
      const z = rand() * 2 - 1;
      const r = Math.sqrt(1 - z * z);
      const sp = speed * (0.4 + rand() * 0.8);
      flying.push({ p: [...at], v: [Math.cos(a) * r * sp, Math.sin(a) * r * sp, z * sp], born: s, life: 0.35 + rand() * 0.4, k });
    }
  };

  // the Gromflomites: one built, a copy for each, see-through from the start so they draw over the picture
  const foeSets = [];
  if (model) {
    model.group.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of [].concat(o.material)) {
        m.transparent = true;
        if (m.blending === THREE.NormalBlending && m.opacity >= 1) m.depthWrite = true;
        m.fog = false;
      }
      o.renderOrder = 1.42;
      o.frustumCulled = false;
    });
    for (const foe of foes) {
      const turn = new THREE.Object3D();
      turn.add(model.group.clone(true));
      const h = new THREE.Object3D();
      h.rotation.order = 'ZYX';
      h.add(turn);
      h.scale.setScalar(1e-4);
      holder.add(h);
      foeSets.push({ h, turn, foe });
    }
  }

  const guard = createGuard();
  const settled = new Map(); // shot id → { how: 'turned' | 'hit', at, back: { from, to? } }
  const struck = new Map(); // `${foe}:${round}` → when it was struck
  let hitAt = -Infinity; // (the last bolt let through: the shields flare and the view shakes)
  let flashAt = -Infinity; // (the last bolt to meet the shield, turned or not: where, and how bright)
  let flashDir = [0, 0, 1];
  let flashK = 0;
  let stopAt = Infinity;
  let last = { s: -1, target: null };
  let turned = 0;
  let hit = 0;
  let lastHow = null;
  let lastAt = -Infinity;
  let shake = 0;

  const roundOf = (sh, s) => (sh.every > 0 ? Math.floor(Math.max(0, s - sh.ship.at) / sh.every) : 0);

  return {
    holder,
    pictures: () => {
      const out = [dot];
      model?.group.traverse((o) => {
        for (const m of [].concat(o.material ?? [])) for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) if (m?.[k]?.isTexture) out.push(m[k]);
      });
      return out;
    },
    // a press: the deflector raised, while there’s something to raise it for
    press(s = last.s) {
      if (!(s >= 0) || !last.target || !promptAt(look, shooters, s)) return false;
      return guard.press(s);
    },
    // On the rendered clock: finish the first wave even on a warm load, and any
    // repeat the pilot can already see. A shipless crossing has nothing to parry.
    get holding() {
      if (!foes.length || !last.target || stopAt !== Infinity) return false;
      const { every, waveEnd } = shooters[0];
      const phase = last.s % every;
      return phase < waveEnd && (last.s < every || phase >= foes[0].at);
    },
    get state() {
      return { prompt: last.target && last.s < stopAt ? promptAt(look, shooters, last.s) : null, turned, hit, last: lastHow, lastAt, s: last.s };
    },
    get shake() {
      return shake;
    },
    update(s, { target = null, firing = true } = {}) {
      last = { s, target };
      if (!firing && stopAt === Infinity) stopAt = s;
      shieldU.uTime.value = Math.max(0, s);
      model?.update(Math.max(0, s));
      // the Gromflomites on their passes, and one struck tumbling away
      for (const [i, set] of foeSets.entries()) {
        const shooter = shooters[i];
        const round = roundOf(shooter, s);
        const starts = shooter.ship.at + round * shooter.every;
        const p = starts < stopAt ? shooterAt(shooter, s) : null;
        const when = p ? struck.get(`${i}:${round}`) : undefined;
        const tumble = when === undefined ? 0 : (s - when) / TUMBLE;
        if (!p || tumble >= 1) {
          set.h.visible = false;
          continue;
        }
        set.h.visible = true;
        const k = tumble > 0 ? ease(tumble) : 0;
        set.h.position.set(p.x + Math.sign(p.x) * k * 4, p.y - k * 2.5, p.z);
        set.h.rotation.set(k * 9, k * 5, set.foe.roll + 0.25 * Math.sin(s * 3.1 + i));
        set.h.scale.setScalar(set.foe.len * Math.max(1e-4, p.fade * (1 - k * 0.6)));
      }

      // the bolts: on their way, or done and settled (turned back, or splashed)
      let n = 0;
      const shots = s >= 0 && target ? shotsBy(look, shooters, s).filter((sh) => sh.launch <= stopAt) : [];
      for (const sh of shots) {
        if (s >= sh.arrive && !settled.has(sh.id)) {
          // (where it meets the shield: on the side it came from)
          const d = boltAt(sh, sh.arrive - 1e-4, target.at)?.dir ?? [0, 0, 1];
          const r = Math.max(...target.half) * 1.1;
          const at = target.at.map((v, j) => v - d[j] * r);
          if (guard.turns(sh.arrive)) {
            settled.set(sh.id, { how: 'turned', at: sh.arrive, from: at, by: sh.by, round: sh.round });
            turned += 1;
            lastHow = 'turned';
            flashK = 0.7;
            burst(at, 10, 2.2, s, 1.3);
          } else {
            settled.set(sh.id, { how: 'hit', at: sh.arrive });
            hit += 1;
            lastHow = 'hit';
            hitAt = s;
            flashK = 1;
            burst(at, 16, 1.6, s, 1);
          }
          lastAt = s;
          flashAt = s;
          flashDir = d.map((v) => -v);
        }
        const done = settled.get(sh.id);
        if (!done) {
          const b = boltAt(sh, s, target.at);
          if (b && n < BOLTS) placeBolt(bolts[n++], b.at, b.dir, -b.at[2]);
          continue;
        }
        if (done.how !== 'turned') continue;
        // turned back: at whoever fired it, where it is now, and a burst where it lands
        const k = (s - done.at) / BACK;
        if (k >= 1) {
          if (!done.landed) {
            done.landed = true;
            const p = shooterAt(shooters[done.by], s);
            if (p) {
              burst([p.x, p.y, p.z], 14, fire.foes ? 3 : 9, s, 1.5);
              if (fire.foes) struck.set(`${done.by}:${done.round}`, s);
            }
          }
          continue;
        }
        const p = shooterAt(shooters[done.by], s) ?? { x: done.from[0] * 3, y: done.from[1] * 3 + 6, z: -60 };
        const to = [p.x, p.y, p.z];
        const d = to.map((v, j) => v - done.from[j]);
        const len = Math.hypot(...d) || 1;
        const at = done.from.map((v, j) => v + d[j] * k);
        if (n < BOLTS) placeBolt(bolts[n++], at, d.map((v) => v / len), -at[2]);
      }
      for (let i = n; i < BOLTS; i++) bolts[i].g.visible = false;

      // the deflector round the ship, raised or struck
      const up = target ? guard.up(s) : 0;
      const met = flashK * clamp(1 - (s - flashAt) / 0.5);
      shake = clamp(1 - (s - hitAt) / 0.3);
      shieldU.uUp.value = up;
      shieldU.uHit.value = met;
      shieldU.uAt.value.set(...flashDir);
      shield.visible = Boolean(target) && up + met > 0;
      if (target) {
        const [hx, hy] = target.half;
        shield.position.set(...target.at);
        shield.scale.set(hx * 1.25, Math.max(hy, hx * 0.45) * 1.35, hx * 1.25);
      }

      // the sparks, flying out and fading
      let live = 0;
      for (let i = 0; i < flying.length; i++) {
        const f = flying[i];
        const age = s - f.born;
        if (age < 0 || age > f.life) continue;
        const fade = (1 - age / f.life) * f.k;
        sparkAt.set([f.p[0] + f.v[0] * age, f.p[1] + f.v[1] * age, f.p[2] + f.v[2] * age], live * 3);
        sparkLit.set([colour.r * fade + fade * 0.4, colour.g * fade + fade * 0.4, colour.b * fade + fade * 0.4], live * 3);
        live += 1;
      }
      sparkGeo.setDrawRange(0, live);
      sparkGeo.attributes.position.needsUpdate = true;
      sparkGeo.attributes.color.needsUpdate = true;
      sparks.visible = live > 0;
    },
    dispose() {
      holder.removeFromParent();
      for (const x of own) x.dispose();
      model?.dispose();
    },
  };
}
