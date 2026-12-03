// The gate home (homeGate.js), drawn: the hyperspace gate you came in by,
// seen from inside the galaxy, always facing you. From the outside in:
//
//   - a corona: a halo of amber light round the ring with fine rays going out
//     of it, painted once and turning slowly, so it glows the same with the
//     bloom off (a low tier, the visitor's video settings)
//   - a gear: four arcs with a beacon between each, turning against it
//   - the ring: a body in Home's gold (HOME_GATE.accent, as a colour and not
//     as light: the lens rounds anything over 0.8 off toward white), and a
//     thin core on its face hot enough for the galaxy's bloom (look.js: only
//     light over 1.4 glows), so the halo the lens gives it is gold
//   - the universe you left in its mouth, in two layers that turn against
//     each other so it has depth: far back a sky of violet and teal cloud and
//     stars, lit gold at the rim by the ring; over it the sun, the stations
//     on their ring and every world in its own colour (the universe map's own
//     list), drawn a little hot so the sun and the worlds' hearts glow
//   - motes of light drawn in from the rim to the middle: a way through
//   - a glint, a small star that keeps its size on the screen, so it's found
//     from across the system; it fades as you come up to the gate
//
// and a gold light from its middle on whatever flies up to it (`light`, kept
// beside the group and not in it: a light that came and went with the group
// would change the count of lights and build every lit material again).
//
// Built-in materials only (no shader of its own), so it draws the same on
// the classic renderer and the node one.
//
// paintSky(ctx, size) / paintUniverse(ctx, size, universes): the mouth's two layers, on a 2D context
// createHomeGate({ universes, small, canvasOf }) → { group, light, place(at), update(t, dt, camera, shown), flash(), dispose() }
//   shown: false hides it and puts its light out (in a jump's tunnel, inside a level's own area)
//   universes: [{ kind: 'core' | 'fandom', swatch }] (the universe map's UNIVERSES)
//   canvasOf(size): a canvas to paint on (the document's; a test hands its own)

import * as THREE from 'three';
import { HOME_GATE } from './homeGate';

const TAU = Math.PI * 2;
// Home's gold, the amber its glow goes out to, and the near-white of what's hottest
const GOLD = new THREE.Color(HOME_GATE.accent);
const AMBER = new THREE.Color('#ff9a3d');
const HOT = new THREE.Color('#fff0cf');
const MOTES = 110;
const MOTES_SMALL = 44;
// its light on a ship: this much at one unit off, falling with the distance (not its square: felt from further), gone by `reach`.
// A warm kiss and no more: a hull in the sun is already near the bloom's threshold, and more would set the whole ship glowing
const LIGHT = { power: 15, reach: 170 };
// the corona, full from this far and this much of itself right up at the gate (where it would fill the view: a halo, not a veil)
const CORONA = { far: 220, near: 40, close: 0.5 };
// the glint: full from this far, gone by this near (the mouth's own sun is seen by then)
const GLINT = { far: 420, near: 130 };

// a seeded random sequence (rocks.js's)
const rng = (seed) => {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const glowDot = (ctx, x, y, r, colour, core = '#ffffff', heart = 0.28) => {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, core);
  g.addColorStop(heart, colour);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
};

// the far layer: deep space with cloud in it, its stars, and the ring's light on its rim
const CLOUDS = [
  ['rgba(112, 72, 214, 0.16)', 5],
  ['rgba(36, 132, 156, 0.13)', 4],
  ['rgba(204, 78, 132, 0.1)', 3],
];
export function paintSky(ctx, size) {
  const c = size / 2;
  const R = size / 2;
  ctx.clearRect(0, 0, size, size);
  const sky = ctx.createRadialGradient(c, c, 0, c, c, R);
  sky.addColorStop(0, 'rgb(30, 22, 58)');
  sky.addColorStop(0.5, 'rgb(11, 12, 34)');
  sky.addColorStop(1, 'rgb(3, 4, 12)');
  ctx.fillStyle = sky;
  ctx.beginPath();
  ctx.arc(c, c, R, 0, TAU);
  ctx.fill();
  const rand = rng(2187);
  ctx.globalCompositeOperation = 'lighter';
  for (const [colour, n] of CLOUDS) {
    for (let i = 0; i < n; i++) {
      const r = R * (0.24 + rand() * 0.26);
      const a = rand() * TAU;
      const d = rand() * (R * 0.96 - r); // (all of it inside the mouth)
      glowDot(ctx, c + Math.cos(a) * d, c + Math.sin(a) * d, r, colour, colour, 0.2);
    }
  }
  // its stars: most faint, a few bright, each a soft point of light (up close the mouth fills the view, and a flat dot would show as one)
  for (let i = 0; i < 260; i++) {
    const a = rand() * TAU;
    const d = Math.sqrt(rand()) * R * 0.94;
    const bright = rand() > 0.92;
    const k = bright ? 0.95 : 0.25 + rand() * 0.5;
    glowDot(ctx, c + Math.cos(a) * d, c + Math.sin(a) * d, (size / 440) * (bright ? 5 : 1.6 + rand() * 1.2), `rgba(255, 236, 208, ${(k * 0.4).toFixed(2)})`, `rgba(255, 250, 240, ${k.toFixed(2)})`, 0.3);
  }
  ctx.globalCompositeOperation = 'source-over';
  // the rim: dark under the ring, as a thing with depth is, then the ring's own light on it
  const shade = ctx.createRadialGradient(c, c, R * 0.62, c, c, R);
  shade.addColorStop(0, 'rgba(2, 2, 8, 0)');
  shade.addColorStop(0.8, 'rgba(2, 2, 8, 0.6)');
  shade.addColorStop(1, 'rgba(2, 2, 8, 0.82)');
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.arc(c, c, R, 0, TAU);
  ctx.fill();
  ctx.globalCompositeOperation = 'lighter';
  const lit = ctx.createRadialGradient(c, c, R * 0.84, c, c, R);
  lit.addColorStop(0, 'rgba(255, 170, 70, 0)');
  lit.addColorStop(0.75, 'rgba(255, 176, 78, 0.2)');
  lit.addColorStop(1, 'rgba(255, 208, 130, 0.72)');
  ctx.fillStyle = lit;
  ctx.beginPath();
  ctx.arc(c, c, R, 0, TAU);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
}

// the near layer, on nothing: the sun, the stations on their ring, and the worlds out round them
const ORBITS = [0.3, 0.56, 0.8]; // (of the mouth's radius: the stations' ring, and two more faint ones the worlds lie between)
export function paintUniverse(ctx, size, universes = []) {
  const c = size / 2;
  const R = size / 2;
  ctx.clearRect(0, 0, size, size);
  // the sun in the middle: a wide warm light, and its heart
  glowDot(ctx, c, c, R * 0.46, 'rgba(255, 150, 60, 0.2)', 'rgba(255, 190, 100, 0.5)', 0.3);
  glowDot(ctx, c, c, R * 0.2, 'rgba(255, 196, 104, 0.85)', 'rgba(255, 250, 236, 1)', 0.34);
  ctx.lineWidth = Math.max(1, size / 340);
  ORBITS.forEach((k, i) => {
    ctx.strokeStyle = `rgba(255, 220, 160, ${i ? 0.1 : 0.34})`;
    ctx.beginPath();
    ctx.arc(c, c, R * k, 0, TAU);
    ctx.stroke();
  });
  const core = universes.filter((u) => u.kind === 'core');
  const worlds = universes.filter((u) => u.kind !== 'core');
  core.forEach((u, i) => {
    const a = (i / Math.max(1, core.length)) * TAU - Math.PI / 2;
    glowDot(ctx, c + Math.cos(a) * R * ORBITS[0], c + Math.sin(a) * R * ORBITS[0], R * 0.05, u.swatch, '#ffffff', 0.3);
  });
  // each world in its own colour, on a golden-angle spiral, no two the same size
  worlds.forEach((u, i) => {
    const a = i * 2.39996;
    const d = R * (0.44 + 0.38 * ((i + 0.5) / Math.max(1, worlds.length)));
    glowDot(ctx, c + Math.cos(a) * d, c + Math.sin(a) * d, R * (0.06 + 0.035 * (((i * 7) % 5) / 4)), u.swatch, '#ffffff', 0.24);
  });
}

// the corona: light round the ring (at half the picture's half-width), most of it outside, and fine rays out of it
function paintCorona(ctx, size) {
  const c = size / 2;
  ctx.clearRect(0, 0, size, size);
  const g = ctx.createRadialGradient(c, c, 0, c, c, c);
  g.addColorStop(0.4, 'rgba(255, 255, 255, 0)');
  g.addColorStop(0.47, 'rgba(255, 255, 255, 0.34)');
  g.addColorStop(0.5, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.54, 'rgba(255, 255, 255, 0.46)');
  g.addColorStop(0.62, 'rgba(255, 255, 255, 0.13)');
  g.addColorStop(0.78, 'rgba(255, 255, 255, 0.025)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'lighter';
  const rand = rng(404);
  for (let i = 0; i < 64; i++) {
    const len = c * (0.1 + rand() * rand() * 0.38);
    const w = c * 0.009 * (0.5 + rand());
    const ray = ctx.createLinearGradient(c * 0.5, 0, c * 0.5 + len, 0);
    ray.addColorStop(0, `rgba(255, 255, 255, ${(0.1 + rand() * 0.2).toFixed(2)})`);
    ray.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(rand() * TAU);
    ctx.fillStyle = ray;
    ctx.beginPath();
    ctx.moveTo(c * 0.5, -w);
    ctx.lineTo(c * 0.5 + len, 0);
    ctx.lineTo(c * 0.5, w);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'source-over';
}

// a soft round glow, for the motes
function paintGlow(ctx, size) {
  const c = size / 2;
  ctx.clearRect(0, 0, size, size);
  glowDot(ctx, c, c, c, 'rgba(255, 255, 255, 0.45)', 'rgba(255, 255, 255, 1)', 0.25);
}

// the glint: a soft heart, a long streak across and a shorter one up, as a lens draws a far light
function paintGlint(ctx, size) {
  const c = size / 2;
  ctx.clearRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'lighter';
  glowDot(ctx, c, c, c * 0.42, 'rgba(255, 255, 255, 0.4)', 'rgba(255, 255, 255, 1)', 0.22);
  for (const [sx, sy, a] of [[1, 0.035, 0.85], [0.03, 0.62, 0.7]]) {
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

export function createHomeGate({ universes = [], small = false, canvasOf = documentCanvas } = {}) {
  const r = HOME_GATE.r;
  const group = new THREE.Group();
  group.name = HOME_GATE.id;
  group.visible = false; // (till it's placed)
  const made = [];
  const keep = (x) => (made.push(x), x);
  const painted = (size, paint, colour = false) => {
    const canvas = canvasOf(size);
    paint(canvas.getContext('2d'), size);
    const tex = keep(new THREE.CanvasTexture(canvas));
    if (colour) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  const unlit = (o) => keep(new THREE.MeshBasicMaterial({ toneMapped: false, ...o }));
  const added = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
  const part = (name, o, at = 0, order = 0) => {
    o.name = name;
    o.position.z = r * at;
    o.renderOrder = order;
    group.add(o);
    return o;
  };

  // the corona, behind it all (the picture is four radii wide: its ring of light lies on the ring)
  const coronaMat = unlit({ map: painted(small ? 256 : 512, paintCorona), ...added });
  const corona = part('corona', new THREE.Mesh(keep(new THREE.PlaneGeometry(r * 4, r * 4)), coronaMat), -0.03, 0);

  // the universe in its mouth: the sky far back, the map over it, drawn hot enough that the sun and the worlds' hearts glow
  const skyTex = painted(small ? 512 : 1024, paintSky, true);
  const sky = part('sky', new THREE.Mesh(keep(new THREE.CircleGeometry(r, small ? 48 : 96)), unlit({ map: skyTex })), -0.01, 0);
  const mapTex = painted(small ? 512 : 1024, (ctx, size) => paintUniverse(ctx, size, universes), true);
  const map = part('universe', new THREE.Mesh(keep(new THREE.CircleGeometry(r * 0.96, small ? 48 : 96)), unlit({ map: mapTex, color: new THREE.Color(1.75, 1.75, 1.75), transparent: true, depthWrite: false })), 0.005, 1);

  // the ring: its body, and the hot core on its face
  const turns = small ? 96 : 160;
  const bodyMat = unlit({});
  part('ring', new THREE.Mesh(keep(new THREE.TorusGeometry(r, r * 0.034, 12, turns)), bodyMat));
  const coreMat = unlit({});
  part('core', new THREE.Mesh(keep(new THREE.TorusGeometry(r, r * 0.011, 8, turns)), coreMat), 0.03);

  // the gear: four arcs and a beacon between each, a bead of light (the group faces you, so a flat one is round)
  const glowTex = painted(64, paintGlow);
  const gear = part('gear', new THREE.Group());
  const beacons = keep(new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(r * 0.1, r * 0.1)), unlit({ map: glowTex, color: GOLD.clone().lerp(HOT, 0.5).multiplyScalar(3.2), ...added }), 4));
  const arcs = keep(new THREE.InstancedMesh(keep(new THREE.TorusGeometry(r * 1.12, r * 0.0075, 6, small ? 18 : 30, TAU * 0.19)), unlit({ color: GOLD.clone().multiplyScalar(0.95) }), 4));
  const m = new THREE.Matrix4();
  for (let i = 0; i < 4; i++) {
    arcs.setMatrixAt(i, m.makeRotationZ((i / 4) * TAU));
    // (in the middle of the gap its arc leaves before the next)
    const a = (i / 4) * TAU - TAU * 0.03;
    beacons.setMatrixAt(i, m.makeTranslation(Math.cos(a) * r * 1.12, Math.sin(a) * r * 1.12, 0));
  }
  gear.add(arcs, beacons);

  // the motes drawn in: each on its own bearing, from the rim to the middle and round again
  const n = small ? MOTES_SMALL : MOTES;
  const rand = rng(77);
  const mote = Array.from({ length: n }, () => ({ a: rand() * TAU, k: rand(), v: 0.14 + rand() * 0.3, turn: (rand() - 0.5) * 0.9 }));
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const moteGeo = keep(new THREE.BufferGeometry());
  moteGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  moteGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const motes = part('motes', new THREE.Points(moteGeo, keep(new THREE.PointsMaterial({ size: r * 0.06, map: glowTex, vertexColors: true, toneMapped: false, ...added }))), 0.02, 2);
  motes.frustumCulled = false; // (its points move every frame: no bounds to keep)
  const moveMotes = (dt) => {
    for (let i = 0; i < n; i++) {
      const p = mote[i];
      p.k -= p.v * dt;
      if (p.k <= 0) p.k += 1;
      p.a += p.turn * dt;
      const d = p.k * r * 0.95;
      pos[i * 3] = Math.cos(p.a) * d;
      pos[i * 3 + 1] = Math.sin(p.a) * d;
      // (in at the rim, bright through the middle of the way, gone into the sun)
      const b = Math.sin(Math.min(1, p.k * 1.15) * Math.PI) * 1.5;
      col[i * 3] = GOLD.r * b;
      col[i * 3 + 1] = GOLD.g * b;
      col[i * 3 + 2] = GOLD.b * b;
    }
    moteGeo.attributes.position.needsUpdate = true;
    moteGeo.attributes.color.needsUpdate = true;
  };
  moveMotes(0);

  // found from far off: the glint, the same size on the screen wherever you are
  const glintMat = keep(new THREE.SpriteMaterial({ map: painted(128, paintGlint), toneMapped: false, sizeAttenuation: false, ...added }));
  const glint = part('glint', new THREE.Sprite(glintMat), 0, 3);
  glint.scale.setScalar(0.1);

  // and its light on whoever comes up to it (beside the group: see the top of the file)
  const lamp = new THREE.PointLight(GOLD.clone().lerp(AMBER, 0.5), 0, LIGHT.reach, 1);
  lamp.name = `${HOME_GATE.id}-light`;

  let lit = 0; // (a flash as you go through: flash())
  let placed = false;
  return {
    group,
    light: lamp,
    place(at) {
      group.position.set(at[0], at[1], at[2]);
      lamp.position.copy(group.position);
      placed = true;
      lit = 0;
    },
    update(t, dt, camera, shown = true) {
      group.visible = placed && shown;
      if (!group.visible) {
        lamp.intensity = 0;
        return;
      }
      const pulse = 0.5 + 0.5 * Math.sin(t * 1.6);
      lit = Math.max(0, lit - dt * 1.2);
      bodyMat.color.copy(GOLD).lerp(AMBER, 0.55).multiplyScalar(0.92 + pulse * 0.08 + lit * 2);
      coreMat.color.copy(GOLD).lerp(HOT, 0.3).multiplyScalar(3 + pulse * 0.8 + lit * 7);
      coronaMat.color.copy(AMBER).lerp(GOLD, 0.35).multiplyScalar(0.6 + pulse * 0.15 + lit * 2.4);
      lamp.intensity = LIGHT.power * (0.85 + pulse * 0.15 + lit * 3);
      corona.rotation.z = t * 0.025;
      sky.rotation.z = -t * 0.012;
      map.rotation.z = t * 0.045;
      gear.rotation.z = -t * 0.3;
      moveMotes(dt * (1 + lit * 3));
      if (!camera) return;
      // facing whoever's looking: it's round from wherever you come at it
      group.quaternion.copy(camera.quaternion);
      const off = camera.position.distanceTo(group.position);
      coronaMat.color.multiplyScalar(CORONA.close + (1 - CORONA.close) * smooth(CORONA.near, CORONA.far, off));
      const far = smooth(GLINT.near, GLINT.far, off);
      glintMat.color.copy(GOLD).lerp(HOT, 0.4).multiplyScalar((1.5 + pulse * 0.5) * far);
      glint.visible = far > 0.01;
    },
    flash() {
      lit = 1;
    },
    dispose() {
      group.removeFromParent();
      lamp.removeFromParent();
      group.clear();
      for (const x of made) x.dispose();
    },
  };
}
