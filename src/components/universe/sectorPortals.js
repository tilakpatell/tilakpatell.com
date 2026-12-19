// The portals between the map’s sectors, drawn (portals.js has the numbers,
// scene.js the transit): each Rick’s portal at the size of a moon, always
// turned to the camera. Its face is the one portal every scene draws
// (lib/three/portal/face.js: Houdini’s fluid heaved on its funnel, the
// throat going down away from the camera, drops thrown off round its lip),
// as light: the map is photographed, so the face is handed to its film
// linear and premultiplied, with its own close fall of light round it and
// nothing wide to find it by. Round it, gobs of the same goo fall in on a
// tightening spiral, drawn out as they speed up, in front of the face and
// behind, so it has depth as you come round it. Each has a show of its own
// (portalShow.js): it turns all the time, and every so often surges, its
// swirl spinning up, its goo falling in faster, lightning over its face,
// and spits as it settles.
//
// createSectorPortals(parent, { small }) → { group, update(t, camera), burp(id), onScreen(id, camera), lip(id), crossing(id, camera), dispose() }
// t: the portals’ own clock (scene.js: the quality floor never parks it).
// burp(id): something has come out of that portal this moment (portalSpill.js):
// its lip swells and a ring of light runs out of it (as it does by itself
// as each surge ends).
// onScreen(id, camera) → { at, x, y } | null: where that portal’s lip shows as
// `camera` sees it, for the crossing through it to open its mouth right
// there (hyperspace3d/crossing.js’s frameOf, as curve/portalDraw.js’s for
// the way home): its middle, and the screen’s pictures of its own x and y out
// to the lip, in half-heights of the view, x right and y up; null where it
// isn’t all before the camera. The owner, 2026-12-10: “I don't like how the
// Rick portal shows another portal circle when the ship is flying in”: the
// crossing’s mouth opened at a size measured once, two thirds of the view,
// inside the map’s own portal filling it.
// lip(id) → that portal’s lip’s radius, the narrowest it wobbles to (0 for
// none): how near the camera dives into it for it to fill the view
// (portalShot.js’s diveStop; the owner: “just use the map one”).
// crossing(id, camera) → { frame, t, seed, burp, spin, surge, arc, bolt } | null:
// the show the ship is leaving, for the crossing to carry on from (`spin`
// the show’s whole turn, spinAt’s; the face itself is handed only what a
// surge adds over the show’s own pace, as the fluid turns of itself).

import * as THREE from 'three';
import { PORTAL_HALF } from '../../lib/three/portal/core';
import { createPortalDroplets, createPortalFace } from '../../lib/three/portal/face';
import { PORTALS } from './portals';
import { SHOWS, crackleAt, gooAt, sinceSurge, spinAt, surgeAt } from './portalShow';

const LIP = 0.92; // the lip’s radius, in the portal’s own (the face’s splashes and its drops stand out past it)
const GOBS = 46;
const GOBS_SMALL = 18;
const BURP = 0.9; // seconds a burp takes, from the eye out through the glow
// each portal’s show (portalShow.js): the Curve Rift’s, and the way home’s by the Citadel
const SHOW_OF = { rmportal: SHOWS.rift, 'rmportal-back': SHOWS.back };

// a gob’s seed: [where in its fall it starts, its angle, how far off the plane, its size (lip radii)]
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

const fract = (x) => x - Math.floor(x);
const smooth = (a, b, x) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const place = new THREE.Object3D();
// The goo falling in, `goo` seconds along its own clock (quicker in a surge):
// each gob in from 1.9 lip radii to just inside the lip on a tightening
// spiral, coming up out of nothing and gone at the lip, drawn out along the
// way it goes (round, and in) and thinner the faster it falls: a drop far
// out, a streak at the lip. Its height off the plane shrinks as it nears.
function placeGobs(mesh, seeds, goo, lip) {
  for (let i = 0; i < mesh.count; i++) {
    const s0 = seeds[i * 4];
    const s1 = seeds[i * 4 + 1];
    const s2 = seeds[i * 4 + 2];
    const s3 = seeds[i * 4 + 3];
    const k = fract(s0 + goo * (0.016 + 0.02 * fract(s1 * 7.3)));
    const fall = k ** 1.6;
    const rad = 1.9 + (0.88 - 1.9) * fall;
    const ang = s1 * Math.PI * 2 + fall * 6.5 + goo * 0.03;
    const size = s3 * smooth(0, 0.12, k) * (1 - smooth(0.9, 1, k)) * lip;
    const pull = fall * fall;
    place.position.set(Math.cos(ang) * rad * lip, Math.sin(ang) * rad * lip, (s2 - 0.5) * 1.4 * (1 - fall) * lip);
    place.rotation.set(0, 0, ang + Math.PI / 2 + 0.5 * fall);
    place.scale.set(size * (1.5 + pull * 3), size * (1 - pull * 0.35) * 0.8, size * (1 - pull * 0.35) * 0.8);
    place.updateMatrix();
    mesh.setMatrixAt(i, place.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

export function createSectorPortals(parent, { small = false } = {}) {
  const group = new THREE.Group();
  group.name = 'sector-portals';
  parent.add(group);
  const owned = [];
  const own = (x) => (owned.push(x), x);
  let clock = 0;
  const faces = [];
  PORTALS.forEach((p, i) => {
    const g = new THREE.Group();
    g.name = `portal-${p.id}`;
    g.position.set(...p.at);
    const r = p.show ?? p.r; // (the Curve Rift’s is drawn far bigger than it takes you: deep.js)
    const lip = r * LIP;
    // the face, its lip where the old one’s was, its drops in front of it
    const face = own(createPortalFace({ lip, light: true, seed: 2.3 + i * 1.7, droplets: small ? 10 : 18, ...(small ? { rings: 28, segs: 48 } : {}) }));
    face.mesh.renderOrder = 3;
    face.droplets.mesh.renderOrder = 4;
    g.add(face.mesh);
    // the goo falling in: globules of the face’s own goo, solid (so the face
    // hides the ones behind it and never covers the ones before it), each
    // placed from its seed and the show’s clock
    const n = small ? GOBS_SMALL : GOBS;
    const gobs = own(createPortalDroplets({ count: n, radius: lip * PORTAL_HALF, seed: i + 1, light: true, uniforms: face.uniforms }));
    gobs.material.transparent = false;
    gobs.material.depthWrite = true;
    gobs.mesh.renderOrder = 2;
    const seeds = gobSeeds(n, i + 1);
    placeGobs(gobs.mesh, seeds, 0, lip);
    g.add(gobs.mesh);

    group.add(g);
    faces.push({ id: p.id, g, at: p.at, lip, lopsided: Boolean(p.show), seed: i * 1.7, face, gobs: gobs.mesh, seeds, show: SHOW_OF[p.id] ?? SHOWS.back, spin: 0, burpAt: -Infinity });
  });
  const eye = new THREE.Vector3();
  const seenAt = new THREE.Vector3();
  return {
    group,
    update(t, camera) {
      clock = t;
      for (const f of faces) {
        // (a portal that rides with its world goes round with it: its `at` is moved in place, worldsNow.js)
        f.g.position.set(f.at[0], f.at[1], f.at[2]);
        if (f.burpAt === null) f.burpAt = t; // (asked since the last frame: it starts now)
        // (asked for, or its own as a surge ends: whichever is nearer its start)
        const burp = Math.min(1, Math.max(0, (t - f.burpAt) / BURP), sinceSurge(f.show, t) / BURP);
        f.spin = spinAt(f.show, t);
        const arc = crackleAt(f.show, t);
        // (the fluid turns of itself: the face is handed the turn a surge adds over the show’s own pace)
        f.face.update(t, 1, { burp, spin: f.spin - f.show.turn * t, surge: surgeAt(f.show, t), arc: arc.k, strike: arc.bolt });
        placeGobs(f.gobs, f.seeds, gooAt(f.show, t), f.lip);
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
      if (f && f.face.uniforms.uBurp.value >= 1) f.burpAt = null;
      return Boolean(f);
    },
    lip(id) {
      const f = faces.find((x) => x.id === id);
      return f ? f.lip * (f.lopsided ? 0.96 : 1) : 0;
    },
    // Snapshot the frame and the exact show the ship is leaving together.
    crossing(id, camera) {
      const f = faces.find((x) => x.id === id);
      if (!f) return null;
      const u = f.face.uniforms;
      return { frame: this.onScreen(id, camera), t: clock, seed: u.uSeed.value, burp: u.uBurp.value, spin: f.spin, surge: u.uSurge.value, arc: u.uArc.value, bolt: u.uStrike.value };
    },
    onScreen(id, camera) {
      const f = faces.find((x) => x.id === id);
      if (!f || !camera) return null;
      f.g.updateMatrixWorld(true);
      camera.updateMatrixWorld();
      // (the face is turned to the camera each frame, lopsided by the group’s scale: its lip’s x and y are the group’s own)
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
