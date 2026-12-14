// The portals between the map's sectors, drawn (portals.js has the numbers,
// scene.js the transit): each one of Rick's portals, at the size of a moon,
// always turned to the camera. In a photographed space it is light, not a
// cel (docs/decisions/2026-12-14-rick-portals-are-light-in-space.md): its
// face is hot gas going down a throat (lib/three/rickPortal.js's
// RICK_PORTAL_LIGHT, in the show's own green and on the cel's own lip), in
// the map's unit of light, so the lens exposes it, burns its core out and
// throws its glare; round it a very faint haze of its light in the dust, so
// it is found from far off; and clots of the same gas falling into it on a
// tightening spiral, in front of the face and behind, so it has depth as
// you come round it. Each has a show of its own (portalShow.js): it turns
// all the time, and every so often surges, its swirl spinning up, its gas
// falling in faster, lightning over its face, and a ring of light as it
// settles. Space scenery, so it's all shaders: no model.
//
// createSectorPortals(parent, { small }) → { group, update(t, camera), burp(id), onScreen(id, camera), lip(id), dispose() }
// t: the portals' own clock (scene.js: the quality floor never parks it).
// burp(id): something has come out of that portal this moment (portalSpill.js):
// its lip swells and a ring of light runs out of it (as it does by itself
// as each surge ends).
// onScreen(id, camera) → { at, x, y } | null: where that portal's lip shows as
// `camera` sees it, for the crossing through it to open its mouth right
// there (hyperspace3d/crossing.js's frameOf, as curve/portalDraw.js's for
// the way home): its middle, and the screen's pictures of its own x and y out
// to the lip, in half-heights of the view, x right and y up; null where it
// isn't all before the camera. The owner, 2026-12-10: “I don't like how the
// Rick portal shows another portal circle when the ship is flying in”: the
// crossing's mouth opened at a size measured once, two thirds of the view,
// inside the map's own portal filling it.
// lip(id) → that portal's lip's radius, the narrowest it wobbles to (0 for
// none): how near the camera dives into it for it to fill the view
// (portalShot.js's diveStop; the owner: “just use the map one”).

import * as THREE from 'three';
import { RICK_PORTAL_REACH } from '../../lib/three/rickPortal';
import { PORTALS } from './portals';
import { SHOWS, crackleAt, gooAt, sinceSurge, spinAt, surgeAt } from './portalShow';
import { FACE_FRAG, GOB_FRAG, GOB_VERT, HAZE_FRAG, VERT } from './sectorPortalsGlsl';

const LIP = 0.92; // the lip's radius, in the portal's own (the face's lumps and splashes stand out past it)
const GOBS = 46;
const GOBS_SMALL = 18;
const BURP = 0.9; // seconds a burp takes, from the eye out through the glow
// each portal's show (portalShow.js): the Curve Rift's, and the way home's by the Citadel
const SHOW_OF = { rmportal: SHOWS.rift, 'rmportal-back': SHOWS.back };

// a gob's seed: [where in its fall it starts, its angle, how far off the plane, its size (lip radii)]
function gobSeeds(n, seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const out = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) out.set([rand(), rand(), rand(), 0.02 + rand() ** 3 * 0.055], i * 4);
  return out;
}

export function createSectorPortals(parent, { small = false } = {}) {
  const group = new THREE.Group();
  group.name = 'sector-portals';
  parent.add(group);
  const owned = [];
  const own = (x) => (owned.push(x), x);
  const uTime = { value: 0 };
  const OCTAVES = small ? 3 : 5;
  const premultiplied = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };
  const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const shader = (o) => own(new THREE.ShaderMaterial({ vertexShader: VERT, side: THREE.DoubleSide, toneMapped: false, ...o, uniforms: { uTime, ...o.uniforms }, defines: { OCTAVES, ...o.defines } }));
  const plane = own(new THREE.PlaneGeometry(1, 1));
  const ball = own(new THREE.IcosahedronGeometry(1, small ? 1 : 2));
  const faces = [];
  PORTALS.forEach((p, i) => {
    const g = new THREE.Group();
    g.name = `portal-${p.id}`;
    g.position.set(...p.at);
    const uSeed = { value: 2.3 + i * 1.7 };
    const layer = (material, size, order) => {
      const m = new THREE.Mesh(plane, material);
      m.scale.setScalar(size);
      m.renderOrder = order;
      m.frustumCulled = false;
      g.add(m);
      return m;
    };
    const r = p.show ?? p.r; // (the Curve Rift's is drawn far bigger than it takes you: deep.js)
    // (its show, worked out each frame: how far it has turned, how much it is surging, its lightning, its goo's own clock)
    const uSpin = { value: 0 };
    const uSurge = { value: 0 };
    const uArc = { value: 0 };
    const uBolt = { value: 0 };
    const uGoo = { value: 0 };
    layer(shader({ fragmentShader: HAZE_FRAG, uniforms: { uSeed, uSurge }, ...additive }), r * (p.show ? 5 : 8), 1); // (a big one's kept close: it sits in the dark, not lights it)
    const uBurp = { value: 1 }; // (settled)
    layer(shader({ fragmentShader: FACE_FRAG, uniforms: { uSeed, uReach: { value: RICK_PORTAL_REACH }, uBurp, uSpin, uSurge, uArc, uBolt }, defines: { EMBERS: small ? 7 : 12 }, ...premultiplied }), r * 2 * LIP * RICK_PORTAL_REACH, 3);

    // the goo falling in: one ball, drawn once for every gob, each placed by the shader from its seed
    const n = small ? GOBS_SMALL : GOBS;
    const geo = own(new THREE.InstancedBufferGeometry());
    geo.index = ball.index;
    geo.setAttribute('position', ball.getAttribute('position'));
    geo.setAttribute('normal', ball.getAttribute('normal'));
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(gobSeeds(n, i + 1), 4));
    geo.instanceCount = n;
    const gobs = new THREE.Mesh(geo, shader({ vertexShader: GOB_VERT, fragmentShader: GOB_FRAG, uniforms: { uGoo }, side: THREE.FrontSide }));
    gobs.scale.setScalar(r * LIP); // (the shader works in lip radii)
    gobs.frustumCulled = false; // (its instances are placed in the shader: the ball's own bounds say nothing)
    gobs.renderOrder = 2;
    g.add(gobs);

    group.add(g);
    faces.push({ id: p.id, g, at: p.at, lip: r * LIP, lopsided: Boolean(p.show), seed: i * 1.7, uSeed, show: SHOW_OF[p.id] ?? SHOWS.back, uBurp, uSpin, uSurge, uArc, uBolt, uGoo, burpAt: -Infinity });
  });
  const eye = new THREE.Vector3();
  const seenAt = new THREE.Vector3();
  return {
    group,
    update(t, camera) {
      uTime.value = t;
      for (const f of faces) {
        // (a portal that rides with its world goes round with it: its `at` is moved in place, worldsNow.js)
        f.g.position.set(f.at[0], f.at[1], f.at[2]);
        if (f.burpAt === null) f.burpAt = t; // (asked since the last frame: it starts now)
        // (asked for, or its own as a surge ends: whichever is nearer its start)
        f.uBurp.value = Math.min(1, Math.max(0, (t - f.burpAt) / BURP), sinceSurge(f.show, t) / BURP);
        f.uSpin.value = spinAt(f.show, t);
        f.uSurge.value = surgeAt(f.show, t);
        const arc = crackleAt(f.show, t);
        f.uArc.value = arc.k;
        f.uBolt.value = arc.bolt;
        f.uGoo.value = gooAt(f.show, t);
      }
      if (!camera) return;
      camera.getWorldPosition(eye);
      for (const { g, lopsided, seed } of faces) {
        g.lookAt(eye);
        // (a big one lopsided, as the show draws them, and wobbling a little)
        if (lopsided) g.scale.set(1 + 0.04 * Math.sin(t * 1.1 + seed), 1.24 + 0.06 * Math.sin(t * 1.7 + seed), 1);
      }
    },
    burp(id) {
      const f = faces.find((x) => x.id === id);
      // (not over one still on its way out)
      if (f && f.uBurp.value >= 1) f.burpAt = null;
      return Boolean(f);
    },
    lip(id) {
      const f = faces.find((x) => x.id === id);
      return f ? f.lip * (f.lopsided ? 0.96 : 1) : 0;
    },
    // Snapshot the frame and the exact show the ship is leaving together.
    crossing(id, camera) {
      const f = faces.find((x) => x.id === id);
      return f ? { frame: this.onScreen(id, camera), t: uTime.value, seed: f.uSeed.value, burp: f.uBurp.value, spin: f.uSpin.value, surge: f.uSurge.value, arc: f.uArc.value, bolt: f.uBolt.value } : null;
    },
    onScreen(id, camera) {
      const f = faces.find((x) => x.id === id);
      if (!f || !camera) return null;
      f.g.updateMatrixWorld(true);
      camera.updateMatrixWorld();
      // (the face is turned to the camera each frame, lopsided by the group's scale: its lip's x and y are the group's own)
      const seen = (x, y) => {
        seenAt.set(x, y, 0).applyMatrix4(f.g.matrixWorld).project(camera);
        return Math.abs(seenAt.z) <= 1 ? [seenAt.x * camera.aspect, seenAt.y] : null;
      };
      const at = seen(0, 0);
      const x = seen(f.lip, 0);
      const y = seen(0, f.lip);
      if (!at || !x || !y) return null;
      return { at, x: [x[0] - at[0], x[1] - at[1]], y: [y[0] - at[0], y[1] - at[1]] };
    },
    dispose() {
      parent.remove(group);
      for (const x of owned) x.dispose();
    },
  };
}
