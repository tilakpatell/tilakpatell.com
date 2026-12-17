// The plasma of a way into a planet's air, drawn round the ship's own hull, not a cone or a card: the
// shock layer stands off the hull's leading faces and is swept back off its flanks into a wake, layer
// over layer, each a shell made of the hull's own meshes, sharing their geometry (nothing copied,
// nothing sent to the chip again), so every ship, a fighter or a freighter, burns in its own shape.
//
// A layer of hot gas is thin, so what is seen through it is its glow times how far the eye looks
// through it: at its edge, seen side on, it is brightest (`path`, the inverse of the cosine). Its heat
// is the stagnation point's at the faces turned into the air, cooling down the flanks and outward; its
// colour is Planck's at that heat (three wavelengths of the law, `PLANCK_GLSL`), white-yellow at the
// nose and red-orange in the wake, the air's own glow (descentAir's composition) in its cooler parts,
// and its brightness Planck's too, compressed (`GLOW_POWER`) so the bloom catches the nose and not the
// whole sheath. It moves: the cloud's baked grain (./cloudNoise.js), carried back along the flow.
//
// The hull lit by its plasma: a skin on the hull's own faces, drawn over them, the light the layer in
// front of each leading face gives a hull of an everyday albedo, and the hull's own incandescence where
// it heats most. Not a three.js light: the map's lights are counted into every shader, a level at a time
// (Low has no point light), and one added as the burn starts would compile every shader again, a stall
// the owner forbids; nor would the burn's light carry further than the hull it wraps.
//
// Cheaper levels draw the same shell with fewer layers and fewer of the hull's parts (the largest
// first: a part smaller than a fifth of the largest is lost in the glow of the rest).
//
//   SHELL → { stand: [layer's stand-off, ship lengths], sweep: ship lengths, most: parts, layers }
//   hullParts(root, most) → the meshes of a model the shell wraps, largest first
//   createEntryShell({ small, grain }) → { group, warm, wear(model), update({ ship, dir, size, burn, glow, t, to }), hide(), dispose() }
//   spanAlong(boxes, flow) → { size, mid } | null: the hull's reach down the flow and its middle (world space)
//     ship, dir: the ship's middle and its way, in the group's frame (dir unit); size: its length, used only
//     when no hull is worn (the shell is laid out on the worn hull's own reach and middle: spanAlong);
//     burn: 0 … 1; glow: the air's glow colour; to: the group's world matrix (the draw is in world space)

import * as THREE from 'three';

export const SHELL = Object.freeze({
  // each layer's stand-off from the hull's leading faces, in ship lengths, innermost first
  stand: Object.freeze([0.02, 0.055, 0.11]),
  sweep: 1.1, // ship lengths the outermost layer's lee is swept back at the tail
  most: Object.freeze({ small: 10, full: 24 }), // hull parts wrapped at most
  layers: Object.freeze({ small: 2, full: 3 }),
  // a part this much smaller than the largest (by its bounding sphere) is left to the rest's glow
  least: 0.2,
  // K: the stagnation point's heat at the burn's most, and the coolest the wake glows
  hot: 6200,
  cool: 1150,
  // the shell's glow a layer: the nose's, seen side on, a little over the bloom's line, the flanks under it
  gain: 0.16,
});

// Planck's law at three wavelengths (610, 550 and 465 nm, red, green and blue), as ratios to green's
// at 6,000 K: the colour of a heat, and how much brighter or dimmer than the sun's surface it is.
// (proofs/Proofs/EntryShow.lean: hotter is brighter at every wavelength, and bluer)
export const PLANCK_GLSL = `
vec3 planckRGB(float T) {
  vec3 lam = vec3(1.1090909, 1.0, 0.8454545); // the wavelengths over green's
  vec3 x = vec3(26.159, 26.159, 26.159) / (lam * T * 0.001); // c2 / (λ T), c2 = 1.4388e-2 m K
  return 1.0 / (pow(lam, vec3(5.0)) * (exp(min(x, vec3(80.0))) - 1.0)) * 77.31;
}`;
// how a heat's brightness is shown: Planck's ratio to the sun's, to this power (its range is six orders
// from a dull red to white; a glow shown at it whole would be a dot at the nose and black elsewhere)
export const GLOW_POWER = 0.24;

// The hull as the flow sees it: how far its parts reach down the flow, nose to tail, and its middle (half
// way down the flow, and the middle of the parts across it). The shell is laid out in this length and
// about this point: a ship told one length but mounted bigger, or moved by a point off its middle, had
// its wake end inside its own hull (the Falcon's streaks came out through its saucer: the left-note
// docs/superpowers/left/universe-flight/falcon-reentry-scale.md). boxes: world-space Box3s; flow: unit.
// Null for none.
const corner = new THREE.Vector3();
export function spanAlong(boxes, flow) {
  let lo = Infinity;
  let hi = -Infinity;
  const whole = new THREE.Box3();
  for (const b of boxes) {
    if (b.isEmpty()) continue;
    whole.union(b);
    for (let i = 0; i < 8; i++) {
      const d = corner.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).dot(flow);
      lo = Math.min(lo, d);
      hi = Math.max(hi, d);
    }
  }
  if (!(hi > lo)) return null;
  const mid = whole.getCenter(new THREE.Vector3());
  mid.addScaledVector(flow, (lo + hi) / 2 - mid.dot(flow));
  return { size: hi - lo, mid };
}

// the hull's meshes, largest first, as many as `most`, none much smaller than the largest
export function hullParts(root, most = SHELL.most.full) {
  if (!root) return [];
  root.updateWorldMatrix?.(true, true);
  const found = [];
  const sphere = new THREE.Sphere();
  root.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh) return;
    const g = o.geometry;
    if (!g?.attributes?.position || !g.attributes.normal) return;
    if (o.material && (Array.isArray(o.material) ? o.material : [o.material]).every((m) => m.transparent && m.depthWrite === false)) return; // (a glow of the model's own, its exhaust)
    if (!g.boundingSphere) g.computeBoundingSphere();
    sphere.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
    found.push({ mesh: o, r: sphere.radius });
  });
  found.sort((a, b) => b.r - a.r);
  const top = found[0]?.r ?? 0;
  return found
    .filter((f) => f.r >= top * SHELL.least)
    .slice(0, most)
    .map((f) => f.mesh);
}

const SHARED_VERT = `
uniform vec3 uFlow;
uniform vec3 uMid;
uniform float uSize;
uniform float uBurn;
varying vec3 vW;
varying vec3 vN;
varying float vLead;
varying float vAft;
`;

// the shell: a layer a copy (gl_InstanceID), stood off and swept back by its own share
const SHELL_VERT = `
${SHARED_VERT}
uniform vec3 uStand;
uniform float uSweep;
uniform float uLayers;
varying float vK;
void main() {
  float layer = float(gl_InstanceID);
  float k = (layer + 1.0) / uLayers;
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vec3 n = normalize(mat3(modelMatrix) * normal);
  float lead = dot(n, uFlow);
  float front = max(lead, 0.0);
  float lee = 1.0 - front;
  float along = dot(wp - uMid, uFlow) / uSize; // +0.5 at the nose, −0.5 at the tail
  float aft = clamp(0.5 - along, 0.0, 1.5);
  float stand = layer < 0.5 ? uStand.x : layer < 1.5 ? uStand.y : uStand.z;
  // the shock stands off the faces turned into the air most, a little off the rest
  vec3 p = wp + n * uSize * stand * (0.3 + 0.7 * front) * (0.55 + 0.45 * uBurn);
  // the lee swept back along the flow, an outer layer further, more toward the tail
  p -= uFlow * uSize * uSweep * k * lee * lee * (0.2 + aft) * uBurn;
  // and drawn in behind, as a wake closes
  vec3 off = p - uMid;
  vec3 radial = off - uFlow * dot(off, uFlow);
  p -= radial * 0.4 * k * lee * clamp(aft - 0.35, 0.0, 1.0) * uBurn;
  vW = p;
  vN = normalize(n - uFlow * lee * k * 0.6);
  vLead = lead;
  vAft = aft + lee * k * 0.6;
  vK = k;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

// the skin: on the hull's own faces, pulled a hair toward the eye (polygon offset)
const SKIN_VERT = `
${SHARED_VERT}
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vec3 n = normalize(mat3(modelMatrix) * normal);
  vW = wp;
  vN = n;
  vLead = dot(n, uFlow);
  vAft = clamp(0.5 - dot(wp - uMid, uFlow) / uSize, 0.0, 1.5);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const SHARED_FRAG = `
precision highp sampler3D;
uniform sampler3D uGrain;
uniform vec3 uFlow;
uniform vec3 uMid;
uniform float uSize;
uniform float uBurn;
uniform float uTime;
uniform float uHot;
uniform vec3 uGlow;
varying vec3 vW;
varying vec3 vN;
varying float vLead;
varying float vAft;
${PLANCK_GLSL}
// a heat shown: Planck's colour at its own brightness, compressed
vec3 glowOf(float T) {
  vec3 b = planckRGB(T);
  float m = max(b.r, max(b.g, b.b));
  return b / m * pow(max(b.g, 1e-12), ${GLOW_POWER.toFixed(3)});
}
// the grain carried back along the flow: tongues of flame
float flicker(vec3 w, float scale) {
  // (drawn out along the flow, three times as long as wide, and carried back along it)
  vec3 o = (w - uMid) / uSize;
  vec3 q = (o - uFlow * dot(o, uFlow) * 0.67) * scale - uFlow * uTime * 2.6;
  float n = texture(uGrain, q).r * 0.62 + texture(uGrain, q * 2.7 + 0.31).r * 0.38;
  return 0.35 + 1.45 * n * n;
}
`;

const SHELL_FRAG = `
${SHARED_FRAG}
varying float vK;
void main() {
  vec3 V = normalize(cameraPosition - vW);
  float mu = abs(dot(normalize(vN), V));
  float path = 1.0 / max(mu, 0.3);
  // the heat: the stagnation point's at the faces into the air, the gas streaming hot along the faces the
  // flow runs past, cooling round onto the lee, outward and aft
  float heat = pow(smoothstep(-0.35, 1.0, vLead), 1.7) * (1.0 - 0.3 * vK) * (1.0 - 0.45 * clamp(vAft, 0.0, 1.0));
  float T = mix(${SHELL.cool.toFixed(1)}, uHot, heat);
  vec3 col = glowOf(T);
  // (the cooler gas glows in the air's own colour, its composition's: descentAir's glow)
  col = mix(col, uGlow * length(col), 0.45 * (1.0 - heat));
  // the wake thins out behind, raggedly
  float n = flicker(vW, 1.6);
  float tail = 1.0 - smoothstep(0.55 + 0.35 * n, 1.55, vAft);
  // gone before it reaches the lens
  float near = smoothstep(0.3, 0.9, distance(vW, cameraPosition) / uSize);
  float layer = mix(1.0, 0.55, vK);
  gl_FragColor = vec4(col * path * n * tail * near * layer * uBurn * ${SHELL.gain.toFixed(3)}, 1.0);
}`;

const SKIN_FRAG = `
${SHARED_FRAG}
void main() {
  vec3 N = normalize(vN);
  float front = max(vLead, 0.0);
  // the layer in front of a leading face lights it: an albedo of a third (a painted hull's), the
  // cosine of the flow on the face; and where it heats most the hull glows itself, a dull red
  float heat = pow(front, 1.4) * (1.0 - 0.45 * clamp(vAft, 0.0, 1.0));
  vec3 lit = glowOf(mix(${SHELL.cool.toFixed(1)}, uHot, heat)) * front * 0.33;
  vec3 own = glowOf(mix(900.0, 1700.0, heat)) * pow(front, 3.0) * 0.6;
  float n = flicker(vW, 2.2);
  float near = smoothstep(0.3, 0.9, distance(vW, cameraPosition) / uSize);
  gl_FragColor = vec4((lit * (0.7 + 0.3 * n) + own) * near * uBurn, 1.0);
}`;

export function createEntryShell({ small = false, grain = null } = {}) {
  const layers = small ? SHELL.layers.small : SHELL.layers.full;
  const most = small ? SHELL.most.small : SHELL.most.full;
  const group = new THREE.Group();
  group.name = 'entry:shell';
  group.visible = false;
  const uniforms = {
    uFlow: { value: new THREE.Vector3(0, 0, -1) },
    uMid: { value: new THREE.Vector3() },
    uSize: { value: 1 },
    uBurn: { value: 0 },
    uTime: { value: 0 },
    uHot: { value: SHELL.hot },
    uGlow: { value: new THREE.Color('#ff8a3c') },
    uGrain: { value: grain },
    uStand: { value: new THREE.Vector3(...SHELL.stand) },
    uSweep: { value: SHELL.sweep },
    uLayers: { value: layers },
  };
  const blend = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, forceSinglePass: true };
  const shellMat = new THREE.ShaderMaterial({ vertexShader: SHELL_VERT, fragmentShader: SHELL_FRAG, uniforms, side: THREE.DoubleSide, ...blend });
  const skinMat = new THREE.ShaderMaterial({ vertexShader: SKIN_VERT, fragmentShader: SKIN_FRAG, uniforms, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, depthFunc: THREE.LessEqualDepth, ...blend });

  // (one of each kind, hidden, on a scrap of geometry: the scene's warm-up, which compiles every kind
  // of thing under a root, makes both programs before the first dive, not on its first frame)
  const scrap = new THREE.BufferGeometry();
  scrap.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
  scrap.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  const warmShell = new THREE.InstancedMesh(scrap, shellMat, layers);
  const warmSkin = new THREE.Mesh(scrap, skinMat);
  const warm = new THREE.Group();
  warm.name = 'entry:shell:warm';
  warm.visible = false;
  warm.add(warmShell, warmSkin);
  group.add(warm);

  let worn = null; // the model wrapped
  let parts = []; // [{ source, shell, skin }]
  const follow = (o, source) => {
    o.matrixAutoUpdate = false;
    o.matrixWorldAutoUpdate = false;
    o.frustumCulled = false;
    o.castShadow = o.receiveShadow = false;
    // (placed on the hull's part as it's drawn: after the scene has posed the ship this frame)
    o.onBeforeRender = () => o.matrixWorld.copy(source.matrixWorld);
  };
  const unwrap = () => {
    for (const p of parts) {
      p.shell.removeFromParent();
      p.skin.removeFromParent();
      p.shell.dispose();
    }
    parts = [];
    worn = null;
  };

  const flow = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const rot = new THREE.Matrix3();

  return {
    group,
    warm,
    // wrap a model's hull (again only if it's another model)
    wear(model) {
      const root = model?.group ?? model ?? null;
      if (root === worn) return parts.length;
      unwrap();
      worn = root;
      for (const source of hullParts(root, most)) {
        const shell = new THREE.InstancedMesh(source.geometry, shellMat, layers);
        const skin = new THREE.Mesh(source.geometry, skinMat);
        follow(shell, source);
        follow(skin, source);
        shell.renderOrder = 6;
        skin.renderOrder = 6;
        group.add(shell, skin);
        parts.push({ source, shell, skin, box: new THREE.Box3() });
      }
      return parts.length;
    },
    update({ ship, dir, size, burn, glow = null, t = 0, to = null }) {
      const on = burn > 0.001 && parts.length > 0;
      group.visible = on;
      if (!on) return;
      // (in world space, as the hull's parts are drawn)
      flow.copy(dir);
      mid.copy(ship);
      if (to) {
        flow.applyMatrix3(rot.setFromMatrix4(to)).normalize();
        mid.applyMatrix4(to);
      }
      const scale = to ? Math.cbrt(Math.abs(to.determinant())) : 1;
      // (the hull's own reach down the flow and its middle, as the scene has posed it this frame: the
      // length the ship is told is only for a hull with nothing to measure)
      worn.updateWorldMatrix?.(true, true);
      for (const p of parts) {
        if (!p.source.geometry.boundingBox) p.source.geometry.computeBoundingBox();
        p.box.copy(p.source.geometry.boundingBox).applyMatrix4(p.source.matrixWorld);
      }
      const span = spanAlong(
        parts.map((p) => p.box),
        flow,
      );
      if (span) mid.copy(span.mid);
      uniforms.uFlow.value.copy(flow);
      uniforms.uMid.value.copy(mid);
      uniforms.uSize.value = span ? span.size : size * scale;
      uniforms.uBurn.value = burn;
      uniforms.uTime.value = t;
      uniforms.uHot.value = SHELL.cool + (SHELL.hot - SHELL.cool) * (0.55 + 0.45 * burn);
      if (glow) uniforms.uGlow.value.set(glow);
    },
    hide() {
      group.visible = false;
    },
    parts: () => parts.map((p) => p.source),
    dispose() {
      unwrap();
      group.removeFromParent();
      warmShell.dispose();
      scrap.dispose();
      shellMat.dispose();
      skinMat.dispose();
    },
  };
}
