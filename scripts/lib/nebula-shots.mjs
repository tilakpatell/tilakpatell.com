/* global window, document */
// The nebulae measured in a browser page (lane 1's three measures, scripts/nebula-check.mjs's, and the endless
// check's `nebula` step, ./endless-first.mjs's): that a nebula is a place, not a picture riding the camera.
// The page is the universe's, at 1280 × 720 (`width` × `height`), its ship up and its canvas shown, its scene's
// clock held by reduced motion so two shots minutes apart in software GL catch the gas at the same breath.
//
// 1. Parallax: the Veil seen from ten of its bounding radii, shot with the nebulae on and off (the difference is
//    the cloud), then again with the eye moved three tenths of that distance to its right. The cloud's largest part
//    must move as its middle's projection says (at least 100 px predicted, measured within max(8 px, 10 %)): from
//    ten radii every sheet of a remnant is within a tenth of its middle's distance.
// 2. Roll: the Veil 5.45 of its radii off, centred, the view turned 30° about its own axis. The picture's turn is read from
//    two of the map's points projected before and after; the cloud must turn within 3° of it.
// 3. Inside: at the in-nebula pose, the gas covers at least 60 % of the frame.
// 4. Edge: the Cradle flown into from its bounding radius to 0.3 of it in even steps; no step changes the picture more
//    than one and a half times the middle step does (no jump where the renderer hands over).
// 5. Round: the Veil and the Cradle seen whole from five distances, twelve radii to two; no outline within 0.035 of
//    an ellipse, and the Veil, a remnant, neither a filled figure nor a ring (its bright gas under 0.45 of its own
//    hull, its reaches spread by 0.3 of their mean), with under 2 % of its pixels clipped and its hue spread by 0.6
//    radians or more (its red and its teal apart).
// 6. Heart: the frame at 0.3 of the Cradle's radius keeps a third of the dark pixels it has with the nebulae hidden
//    (nothing lifting the blacks), and 0.6 of the contrast of the frame a quarter deep in its gas.
//
// Each pose is let settle first: the sky's own gas arrives over the frames after a pose is held, and a cloud
// measured against a sky that changed between its two shots is measured wrong.
//
// measureNebulae(page, { width, height, verdict, keep }) → { parallax, roll, inside, edge, round, heart }, each { ok, ...detail }
//   verdict(name, ok, detail): called as each measure is made; keep(png): each shot as it's taken (or none)
// hideAround(page) / showAround(page): the page's bar, panel and HUD hidden round the map's canvas, and back
import sharp from 'sharp';
import { bestRotation, centroid, diffMask, largestBlob } from './nebula-measure.mjs';
import { colourOf, figureOf } from './nebula-colour.mjs';
import { outlineDeviation } from '../../src/components/universe/nebula/outline.js';

// `round`: how far off each cloud is seen whole from (bounding radii, far to near), and the Veil's limits
// `parallax`: how far off the Veil is watched from (its bounding radii), and how far aside the eye moves (of that distance)
export const PARALLAX = Object.freeze({ at: 10, aside: 0.3 });
export const ROUND_AT = Object.freeze([12, 8, 5, 3, 2]);
export const ROUND = Object.freeze({ fill: 0.45, rimSpread: 0.3, white: 0.02, hue: 0.6 });

const HIDDEN = 'nebula-measured';
export const hideAround = (page) =>
  page.evaluate((id) => {
    const canvas = window.__universeDebug.renderer.domElement;
    canvas.setAttribute('data-measured', '');
    const style = document.createElement('style');
    style.id = id;
    style.textContent = 'body * { visibility: hidden !important; } canvas[data-measured] { visibility: visible !important; }';
    document.head.append(style);
  }, HIDDEN);
export const showAround = (page) => page.evaluate((id) => document.getElementById(id)?.remove(), HIDDEN);

export async function measureNebulae(page, { width: W, height: H, verdict = () => {}, keep = null }) {
  // the map's canvas alone, as raw RGBA
  // (kept: a measure's own shot, handed to `keep`; the settle's shots are only looked at)
  const shot = async (kept = true) => {
    const png = await page.screenshot({ type: 'png', timeout: 180000 });
    if (keep && kept) await keep(png);
    const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    if (info.width !== W || info.height !== H) throw new Error(`a shot of ${info.width} × ${info.height}`);
    return data;
  };
  const frames = (n = 2) => page.evaluate((k) => window.__universe().frames(k), n);
  const nebulae = (on) =>
    page.evaluate((v) => {
      const g = window.__universeDebug.scene.getObjectByName('nebulae');
      if (!g) throw new Error('no nebulae group in the scene');
      g.visible = v;
    }, on);
  const both = async () => {
    await nebulae(true);
    await frames();
    const on = await shot();
    await nebulae(false);
    await frames();
    const off = await shot();
    await nebulae(true);
    return { on, off };
  };
  // where a nebula's middle is on screen, in pixels (deep space keeps a group at each wonder's place: deepspace.js's place)
  const project = (id) =>
    page.evaluate((nid) => {
      const { scene, camera, THREE } = window.__universeDebug;
      const g = scene.getObjectByName(`deep-${nid}`);
      if (!g) throw new Error(`no deep-${nid} in the scene`);
      const v = g.getWorldPosition(new THREE.Vector3()).project(camera);
      return [((v.x + 1) / 2) * window.innerWidth, ((1 - v.y) / 2) * window.innerHeight];
    }, id);
  // The sky behind a cloud is not all there the frame a pose is held: its gas is marched into its cube over the
  // frames after (sky/gasPass.js). A measure shoots the cloud and then the same frame without it, so the sky must
  // be the same in both: frames are let by until two shots of the frame without the nebulae are alike (their mean
  // luminance within half a level of 255), SETTLE_MOST tries at most.
  const SETTLE_MOST = 12;
  const settle = async () => {
    await nebulae(false);
    let last = null;
    for (let i = 0; i < SETTLE_MOST; i++) {
      await frames(4);
      const now = await shot(false);
      if (last) {
        let sum = 0;
        for (let p = 0; p < now.length; p += 4) sum += Math.abs(0.2126 * (now[p] - last[p]) + 0.7152 * (now[p + 1] - last[p + 1]) + 0.0722 * (now[p + 2] - last[p + 2]));
        if (sum / (now.length / 4) < 0.5) break;
      }
      last = now;
    }
    await nebulae(true);
    await frames();
  };
  const pose = async (name) => {
    await page.evaluate((n) => window.__universe().pose(n), name);
    await page.evaluate(() => window.__universeDebug.post?.grain?.(0));
    await frames();
    await settle();
  };
  const out = {};
  const said = (name, ok, detail) => {
    out[name] = { ok, ...detail };
    verdict(name, ok, detail);
  };

  // (the eye put `at` of a nebula's bounding radius off its middle, level with it, looking at it: always from the
  // side the veil-side pose sees it from, so a walk is one straight line)
  const toward = async (id, at) => {
    await page.evaluate(
      async ([nid, k]) => {
        const { state, scene, THREE } = window.__universeDebug;
        const g = scene.getObjectByName(`deep-${nid}`);
        if (!g) throw new Error(`no deep-${nid} in the scene`);
        // (its gas's radius from the renderer's own list, nebula/index.js's list(), as the page draws it; the size each
        // had before its true size, nebula/size.js, where a page has no list)
        const cloud = scene.getObjectByName('nebulae')?.userData.list?.().find((c) => c.id === nid)?.r ?? { veil: 5500, cradle: 6000 }[nid];
        const middle = g.position.clone();
        const v = state.held.view;
        window.__nebulaFrom ??= {};
        window.__nebulaCloud ??= {};
        window.__nebulaCloud[nid] = cloud;
        window.__nebulaFrom[nid] ??= v.target.clone().addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat), -v.dist).sub(middle).setY(0).normalize();
        const from = middle.clone().addScaledVector(window.__nebulaFrom[nid], cloud * k);
        v.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(from, middle, new THREE.Vector3(0, 1, 0)));
        v.target.copy(from).addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat), v.dist);
      },
      [id, at],
    );
    await frames();
    await settle();
  };

  // 1. parallax: from PARALLAX.at of the Veil's bounding radii, the eye moved PARALLAX.aside of that distance to
  // its right. From far off because a remnant is not one figure whose middle its centroid is: it is sheets at their
  // own depths, and what is tracked is the largest of them. At the pose's own 8,000, 1.45 radii, the Veil's largest
  // sheet lay 770 nearer than its middle and moved as its own depth says, 163.8 px where the middle's projection
  // moved 148 (2026-12-16): a place, measured as if it were a picture. From ten radii no part of its gas is more
  // than a tenth nearer or further than its middle, which is the tolerance.
  await pose('veil-side');
  await toward('veil', PARALLAX.at);
  const a = await both();
  const pa = await project('veil');
  await page.evaluate((aside) => {
    const { state, scene, THREE } = window.__universeDebug;
    const v = state.held.view;
    const eye = v.target.clone().addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat), -v.dist);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(v.quat);
    v.target.addScaledVector(right, aside * eye.distanceTo(scene.getObjectByName('deep-veil').position));
  }, PARALLAX.aside);
  await frames();
  await settle();
  const b = await both();
  const pb = await project('veil');
  // (the cloud is the difference's biggest part: a star that twinkled between the shots isn't)
  const ca = centroid(largestBlob(diffMask({ ...a, width: W, height: H }), W, H), W);
  const cb = centroid(largestBlob(diffMask({ ...b, width: W, height: H }), W, H), W);
  const predicted = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
  const measured = Math.hypot(cb.x - ca.x, cb.y - ca.y);
  said('parallax', ca.n > 50 && cb.n > 50 && predicted >= 100 && Math.abs(measured - predicted) <= Math.max(8, 0.1 * predicted), { predicted: +predicted.toFixed(1), measured: +measured.toFixed(1), pixels: [ca.n, cb.n] });

  // 2. roll: the Veil brought to 5.45 radii off and centred, its whole outline in the
  // frame's middle; the view turned 30° about its own axis. What the turn
  // should do to the picture is read from two of the map's points (the
  // Veil's middle and a point above it) projected before and after; the
  // cloud must turn by that, within 3°.
  await pose('veil-side');
  await page.evaluate(() => {
    const { state, scene, THREE } = window.__universeDebug;
    const veil = scene.getObjectByName('deep-veil').position.clone();
    // (its gas's radius from the renderer's own list, nebula/index.js's list(); 5,500, the Veil's before its true
    // size, where a page has none)
    const cloud = scene.getObjectByName('nebulae')?.userData.list?.().find((c) => c.id === 'veil')?.r ?? 5500;
    const v = state.held.view;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat);
    const eye = v.target.clone().addScaledVector(fwd, -v.dist);
    // (5.45 of its gas's radii, well outside it: its whole outline in the frame, something to turn; 30,000 when the Veil
    // was 5,500, before its true size, nebula/size.js)
    const at = veil.clone().add(eye.sub(veil).setLength(cloud * 5.45));
    v.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(at, veil, new THREE.Vector3(0, 1, 0)));
    const dir = veil.clone().sub(at).normalize();
    v.target.copy(at).addScaledVector(dir, v.dist);
  });
  await frames();
  await settle();
  // where the Veil's middle and a point above it are on screen
  const marks = () =>
    page.evaluate(() => {
      const { scene, camera, THREE } = window.__universeDebug;
      const g = scene.getObjectByName('deep-veil');
      const px = (v) => {
        v.project(camera);
        return [((v.x + 1) / 2) * window.innerWidth, ((1 - v.y) / 2) * window.innerHeight];
      };
      const mid = g.getWorldPosition(new THREE.Vector3());
      const above = g.localToWorld(new THREE.Vector3(0, 300, 0));
      return [px(mid), px(above)];
    });
  const r0 = await both();
  const m0 = await marks();
  await page.evaluate(() => {
    const { state, THREE } = window.__universeDebug;
    state.held.view.quat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (30 * Math.PI) / 180));
  });
  await frames();
  const r1 = await both();
  const m1 = await marks();
  const angleOf = ([p, q]) => Math.atan2(q[1] - p[1], q[0] - p[0]);
  let turn = ((angleOf(m1) - angleOf(m0)) * 180) / Math.PI;
  turn = ((turn + 540) % 360) - 180;
  const cloudOnly = (sh) => {
    const m = diffMask({ ...sh, width: W, height: H });
    const d = Buffer.alloc(W * H * 4);
    for (let q = 0; q < W * H; q++) if (m[q]) for (let c = 0; c < 3; c++) d[q * 4 + c] = Math.max(0, sh.on[q * 4 + c] - sh.off[q * 4 + c]);
    return d;
  };
  // (the picture's turn about the Veil's middle: its centre on screen moves too, so
  // the image before is moved onto it first, by turning about the middle of the two)
  const before = cloudOnly(r0);
  const after = cloudOnly(r1);
  const shiftTo = (img, dx, dy) => {
    const d = Buffer.alloc(W * H * 4);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const sx = Math.round(x - dx);
        const sy = Math.round(y - dy);
        if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue;
        img.copy(d, (y * W + x) * 4, (sy * W + sx) * 4, (sy * W + sx) * 4 + 4);
      }
    return d;
  };
  const moved = shiftTo(before, m1[0][0] - m0[0][0], m1[0][1] - m0[0][1]);
  const cloud = bestRotation(moved, after, { width: W, height: H, about: m1[0], radius: 320, range: 45, step: 1 });
  const seen = centroid(diffMask({ ...r0, width: W, height: H }), W).n / (W * H);
  said('roll', Math.abs(Math.abs(turn) - 30) <= 1 && Math.abs(cloud - turn) <= 3 && seen * W * H > 2000, { turn: +turn.toFixed(1), cloud, cloudShare: +seen.toFixed(3) });

  // 3. inside
  await pose('in-nebula');
  const i = await both();
  const share = centroid(diffMask({ ...i, width: W, height: H }, 6), W).n / (W * H);
  said('inside', share >= 0.6, { share: +share.toFixed(3) });

  // 4. edge: the Cradle flown into, level with its middle, from its bounding radius to 0.3 of it in even steps,
  // across its gas's own edge (wherever on the line its outline puts it). Each step moves the eye the same, so the
  // picture changes by about the same each step; where the renderer hands over (the march's start, a layer of fog,
  // the square to the whole screen) it jumps. The largest change between two shots must be within one and a half
  // times the middle one's: with the fog round the ship (2026-12-14, a walk from 1.04 to 0.76, the gas then reaching
  // the whole radius) it was 1.72 times it, flying in on Low; marched from the eye, 1.18.
  await pose('veil-side');
  const EDGE = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3];
  const walk = [];
  for (const k of EDGE) {
    await toward('cradle', k);
    walk.push(await shot());
  }
  const lum = (img, p) => 0.2126 * img[p] + 0.7152 * img[p + 1] + 0.0722 * img[p + 2];
  const steps = walk.slice(1).map((now, s) => {
    let sum = 0;
    for (let p = 0; p < now.length; p += 4) sum += Math.abs(lum(now, p) - lum(walk[s], p));
    return sum / (now.length / 4);
  });
  const middleStep = [...steps].sort((x, y) => x - y)[Math.floor(steps.length / 2)];
  const most = Math.max(...steps);
  said('edge', most <= 1.5 * middleStep, { radii: EDGE, steps: steps.map((s) => +s.toFixed(2)), most: +most.toFixed(2), middle: +middleStep.toFixed(2) });

  // 5. round: the Veil and the Cradle each seen whole from five distances, far to near (ROUND_AT, in bounding radii),
  // the cloud the difference between the frame with the nebulae and without (past 6 levels of 255, its faint edge).
  // Every outline that can be judged must be off an ellipse by at least 0.035 (src/components/universe/nebula/
  // outline.js's outlineDeviation: a disc or an ellipse reads under 0.03, the owner's "circle in the sky"), and the
  // Cradle's must be judged at five radii. That passed a remnant that still read as a ring: a closed, frayed loop
  // filled by its own two faces. So the Veil, a remnant, is also read as a figure (./nebula-colour.mjs's figureOf,
  // over its light: the frame less the frame without it): its bright gas covers no more than ROUND.fill of its own
  // hull and its reaches spread by at least ROUND.rimSpread of their mean, at every distance it can be judged from,
  // which must include five radii and nearer. And its colour (colourOf, over the same mask, of its own light): no more than ROUND.white
  // of its pixels with a channel at 250 or over, and its hue spread by ROUND.hue radians or more. The limits are from
  // photographs (docs/superpowers/evidence/deep-space/2026-12-16-the-veil.md): NASA's whole Cygnus Loop (PIA15415)
  // fills 0.23 of its hull with a rim spread of 0.48 to 0.68; ESA/Hubble's Veil (heic1520a) has 1.0 % of its pixels
  // clipped and a hue spread of 1.27. Main to 2026-12-15, on Low: fill 0.55 to 0.71, rim spread 0.17 to 0.24, hue
  // spread 0.60 to 0.69 with seven tenths of the cloud grey.
  const rounds = { veil: [], cradle: [] };
  for (const id of ['veil', 'cradle']) {
    await pose('veil-side');
    for (const at of ROUND_AT) {
      await toward(id, at);
      const sh = await both();
      const mask = diffMask({ ...sh, width: W, height: H }, 6);
      const row = { at, outline: outlineDeviation(mask, W) };
      if (id === 'veil') {
        const light = new Float64Array(W * H);
        for (let p = 0; p < W * H; p++) light[p] = Math.max(0, lum(sh.on, p * 4) - lum(sh.off, p * 4) - 3);
        const figure = figureOf(light, W);
        // (clipping is the frame's own; the hue is the cloud's own light's, a channel at a time, so the sky behind,
        // which shows through thin gas, is not read as the gas's colour)
        const own = new Uint8Array(W * H * 4);
        for (let q = 0; q < own.length; q++) own[q] = Math.max(0, sh.on[q] - sh.off[q]);
        Object.assign(row, { fill: figure?.fill ?? null, rimSpread: figure?.rimSpread ?? null, white: colourOf(sh.on, mask).white, hue: colourOf(own, mask).hue });
      }
      rounds[id].push(row);
    }
  }
  const outlined = [...rounds.veil, ...rounds.cradle].every((r) => r.outline === null || r.outline >= 0.035) && rounds.cradle.some((r) => r.at === 5 && r.outline !== null);
  const judged = rounds.veil.filter((r) => r.fill !== null);
  const figured = judged.some((r) => r.at <= 5) && judged.every((r) => r.fill <= ROUND.fill && r.rimSpread >= ROUND.rimSpread);
  const coloured = rounds.veil.every((r) => r.white <= ROUND.white && r.hue !== null && r.hue >= ROUND.hue);
  const put = (v) => (v === null ? null : +v.toFixed(3));
  said('round', outlined && figured && coloured, {
    at: ROUND_AT,
    veil: { outline: rounds.veil.map((r) => put(r.outline)), fill: rounds.veil.map((r) => put(r.fill)), rimSpread: rounds.veil.map((r) => put(r.rimSpread)), white: rounds.veil.map((r) => put(r.white)), hue: rounds.veil.map((r) => put(r.hue)) },
    cradle: { outline: rounds.cradle.map((r) => put(r.outline)) },
  });

  // 6. heart: inside a nebula you see its structure, not a veil. Its gas is so thin that what is near the eye is
  // next to nothing: a dim glow with dark lanes, the threads and the lit star standing out, the stars sharp through
  // it, nothing lifting the blacks. At 0.3 of the Cradle's radius the frame must keep a third of the dark pixels (under
  // 40 of 255) the same frame has with the nebulae hidden, and 0.6 of the contrast (the luminance's spread over its
  // mean) of the rim, the frame where the eye is first a quarter deep in the gas on the same line. On Low, with the
  // eye adapting by half at the heart (main at 05e61316, 2026-12-15), the heart was an even veil: 2 % of the frame
  // dark against the bare frame's 97 %, and it fails; by Weber's law, a quarter there, 38 % dark (39 % of the bare
  // frame's) and 0.89 of the rim's contrast.
  const stats = (img) => {
    let sum = 0, sq = 0, dark = 0;
    const n = img.length / 4;
    for (let p = 0; p < img.length; p += 4) {
      const l = lum(img, p);
      sum += l;
      sq += l * l;
      if (l < 40) dark++;
    }
    const mean = sum / n;
    return { contrast: Math.sqrt(Math.max(0, sq / n - mean * mean)) / Math.max(mean, 1e-6), dark: dark / n };
  };
  // (the rim: on the same line in, the first twentieth of the radius where the eye is a quarter deep in the gas, as
  // the renderer's own insideOf says: a cloud's outline is its own, so where its gas begins differs line by line)
  await pose('veil-side');
  await toward('cradle', 1);
  const rimAt = await page.evaluate(() => {
    const { scene } = window.__universeDebug;
    const g = scene.getObjectByName('deep-cradle');
    const nebulae = scene.getObjectByName('nebulae');
    const from = window.__nebulaFrom.cradle;
    const cloud = window.__nebulaCloud.cradle;
    for (let k = 0.95; k > 0.34; k -= 0.05) {
      // (the walk is in the map's own frame, deep space's, which the renderer's group shares with the Cradle's)
      const at = g.position.clone().addScaledVector(from, cloud * k);
      const hit = nebulae.userData.inside?.([at.x, at.y, at.z]);
      if (hit && hit.id === 'cradle' && hit.depth >= 0.25) return +k.toFixed(2);
    }
    return null;
  });
  await toward('cradle', rimAt ?? 0.85);
  const near = stats(await shot());
  await toward('cradle', 0.3);
  const hearts = await both();
  const [deepIn, bare] = [stats(hearts.on), stats(hearts.off)];
  said('heart', rimAt !== null && deepIn.contrast >= 0.6 * near.contrast && deepIn.dark >= bare.dark / 3, { rim: rimAt, contrast: [+near.contrast.toFixed(3), +deepIn.contrast.toFixed(3)], dark: [+deepIn.dark.toFixed(3), +bare.dark.toFixed(3)] });
  return out;
}
