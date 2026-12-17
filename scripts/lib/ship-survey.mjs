/* global window, document */
// shimmer-survey.mjs's `--ships`: every ship flown, by the visitor or by
// others, held on the universe map at three sizes (filling the screen, 300
// pixels long, 40 pixels long) and turned slowly, each frame laid beside the
// same frame drawn at four times the width and height and averaged down
// (./ship-shimmer.mjs). Then the same with one thing taken away at a time,
// each against its own truth, so what a cause costs is what goes when it does.
//
// The ship is drawn alone: the camera sees one layer (7), which the ship
// and the lights are put on, so the stars (point sprites, a pixel at any
// size: a 4x frame draws them a sixteenth as bright) and the traffic stay out
// of both. Bloom, grain and the lens's colour fringe are off in both: they
// are frame-wide, and a tile sees a sixteenth of the frame.
//
// The causes (`--causes`):
//   filter    every map given smaller copies and the chip's most anisotropy: what went was a map read too sharp
//   nonormal  normal and bump maps flat: what went was relief finer than a pixel
//   nospec    rough, unmetalled, no reflection: what went was shine on ribs and edges
//   cutout    cut-out maps (alphaTest) resolved by coverage: what went was their hard edge
//   geometry  the ship in MeshNormalMaterial: what is left is the mesh's own edges and parts under a pixel
// The far model: the ships on the map have none (a ship is one mesh at
// every distance, `farModel` in the report says so where one is found).
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { boxDown, crop, flickerShare, lineFor, stitch, tilesFor, wrongShare } from './ship-shimmer.mjs';

export const SIZES = [['fill', 0.9], ['300', 300], ['40', 40]]; // (fill: a share of the canvas's width; a list, as an object's keys of digits come in their own order)
export const CAUSES = ['filter', 'nonormal', 'nospec', 'cutout', 'geometry'];
export const K = 4;
export const STEPS = 3; // turns, so STEPS + 1 frames

// In the page: the subject, its pose, its turn, a variant, a tile.
function install() {
  const d = window.__universeDebug, T = d.THREE;
  const keep = new Map();
  const S = (window.__ss = { subject: null, spin: null, kind: null });
  const isGlow = (m) => m.blending === T.AdditiveBlending || (m.transparent && m.depthWrite === false);
  const shown = (o) => {
    for (let p = o; p && p !== S.subject.parent; p = p.parent) if (!p.visible) return false;
    return true;
  };
  // the ship's own box: its solid meshes, shown, not its glow (a plume, a halo, a shield's sphere)
  S.solid = () => {
    const b = new T.Box3(), m = new T.Box3();
    S.subject.updateWorldMatrix(true, true);
    S.subject.traverse((o) => {
      if (!o.isMesh || !shown(o) || [].concat(o.material).every(isGlow)) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      if (o.isInstancedMesh) b.union(m.setFromObject(o, true));
      else b.union(m.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
    });
    return b;
  };
  const meshes = () => {
    const out = [];
    S.subject?.traverse((o) => o.isMesh && o.visible && out.push(o));
    return out;
  };
  S.solo = () => {
    d.camera.layers.set(7);
    // (the renderer's canvas alone: the HUD, its own canvases and its panels' backgrounds hidden)
    if (!document.getElementById('ss-solo')) {
      d.renderer.domElement.dataset.ss = 'solo';
      document.head.insertAdjacentHTML('beforeend', '<style id="ss-solo">body *{visibility:hidden!important}canvas[data-ss=solo]{visibility:visible!important}</style>');
    }
    d.scene.traverse((o) => o.isLight && o.layers.enable(7));
    S.subject?.traverse((o) => o.layers.enable(7));
  };
  S.use = async (kind, size) => {
    S.subject?.traverse((o) => o.layers.disable(7));
    if (S.added) S.added.removeFromParent(), (S.added = null);
    const flown = d.state.model;
    flown.group.visible = kind === d.state.kind;
    S.debug = () => ({ near: d.camera.near, far: d.camera.far, cam: d.camera.position.toArray().map((v) => +v.toFixed(2)), ship: flown.group.getWorldPosition(new T.Vector3()).toArray().map((v) => +v.toFixed(2)), scale: flown.group.scale.x, visible: flown.group.visible, held: Boolean(d.state.held), spin: S.spin?.rotation.y, layers: d.camera.layers.mask });
    if (kind === d.state.kind) {
      S.subject = flown.group;
      S.spin = flown.pivot;
    } else {
      d.fleet.want([kind]);
      for (let i = 0; i < 120 && d.fleet.isModel?.(kind) && !d.fleet.loaded(kind); i++) await new Promise((r) => setTimeout(r, 500));
      const m = d.fleet.make(kind);
      const holder = new T.Group();
      holder.add(m.group);
      m.group.scale.setScalar(size * (m.fit ?? 1));
      holder.position.copy(flown.group.position);
      flown.group.parent.add(holder);
      S.added = holder;
      S.subject = holder;
      S.spin = m.group;
    }
    S.kind = kind;
    S.spin.rotation.y = 0;
    S.solo();
    await window.__universe().frames(3);
    // what the ship is made of, for the causes read without drawing
    const tex = new Map(), mats = new Set();
    let tris = 0, alphaTest = 0, lod = 0;
    const parts = [];
    S.subject.updateWorldMatrix(true, true);
    const whole = S.solid();
    const length = whole.getSize(new T.Vector3()).length();
    S.subject.traverse((o) => {
      if (o.isLOD) lod++;
      if (!o.isMesh || !o.visible) return;
      const n = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      tris += n * (o.isInstancedMesh ? o.count : 1);
      for (const m of [].concat(o.material)) {
        if (isGlow(m)) continue;
        mats.add(m);
        if (m.alphaTest > 0 && !m.alphaToCoverage) alphaTest++;
        for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'bumpMap', 'alphaMap']) {
          const t = m[k];
          if (!t || tex.has(t)) continue;
          const img = t.image;
          const mips = t.mipmaps?.length > 1 || (t.generateMipmaps && t.minFilter !== T.LinearFilter && t.minFilter !== T.NearestFilter);
          tex.set(t, { slot: k, w: img?.width ?? 0, h: img?.height ?? 0, mips, aniso: t.anisotropy });
        }
      }
      if (!o.isInstancedMesh && !isGlow([].concat(o.material)[0])) {
        const s = new T.Box3().setFromObject(o).getSize(new T.Vector3());
        parts.push({ thin: Math.min(s.x, s.y, s.z) / length, tris: n });
      }
    });
    const maps = [...tex.values()];
    return { tris: Math.round(tris), meshes: parts.length, materials: mats.size, alphaTest, lod, maps: maps.length, noMips: maps.filter((t) => !t.mips).length, aniso: [...new Set(maps.map((t) => t.aniso))], biggest: Math.max(0, ...maps.map((t) => Math.max(t.w, t.h))), parts };
  };
  // the camera held on the ship, its length `px` pixels across (a share of
  // the width where px ≤ 1), from three-quarters ahead, on the lit side, a little above
  S.pose = async (px, W, H) => {
    const g = S.subject, map = d.state.model.group.parent;
    map.updateWorldMatrix(true, true);
    g.updateWorldMatrix(true, true);
    const loc = (p) => map.worldToLocal(p.clone());
    const mid = loc(S.solid().getCenter(new T.Vector3()));
    let key = null;
    d.scene.traverse((o) => o.isDirectionalLight && o.castShadow && (key ??= o));
    const sun = key ? loc(key.getWorldPosition(new T.Vector3())).sub(loc(key.target.getWorldPosition(new T.Vector3()))).normalize() : new T.Vector3(1, 0.5, 0.3).normalize();
    const up = new T.Vector3(0, 1, 0);
    const nose = new T.Vector3(0, 0, 1).applyQuaternion(S.spin.getWorldQuaternion(new T.Quaternion())).setY(0).normalize();
    const side = new T.Vector3().crossVectors(up, nose).normalize();
    const lit = side.dot(sun) >= 0 ? 1 : -1;
    const way = nose.clone().multiplyScalar(0.7).addScaledVector(side, 0.7 * lit).addScaledVector(up, 0.4).normalize();
    const want = px <= 1 ? px * W : px;
    let dist = (2 * S.solid().getSize(new T.Vector3()).length()) / map.getWorldScale(new T.Vector3()).x; // (in the map's own units, as the held view is)
    const quatAt = (eye) => new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(eye, mid, up));
    for (let i = 0; i < 4; i++) {
      const eye = mid.clone().addScaledVector(way, dist);
      d.state.held = { name: 'ships', view: { target: mid.clone(), quat: quatAt(eye), dist }, t: 0 };
      await window.__universe().frames(2);
      const b = S.box(W, H);
      const across = Math.max(b.x1 - b.x0, 1e-3);
      dist *= across / want;
    }
    const eye = mid.clone().addScaledVector(way, dist);
    d.state.held = { name: 'ships', view: { target: mid.clone(), quat: quatAt(eye), dist }, t: 0 };
    await window.__universe().frames(2);
    return { dist, box: S.box(W, H) };
  };
  // the ship's box on the canvas, in its pixels
  S.box = (W, H) => {
    const c = d.camera;
    c.updateMatrixWorld();
    const b = S.solid(), p = new T.Vector3();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < 8; i++) {
      p.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(c);
      const x = ((p.x + 1) / 2) * W, y = ((1 - p.y) / 2) * H;
      x0 = Math.min(x0, x), x1 = Math.max(x1, x), y0 = Math.min(y0, y), y1 = Math.max(y1, y);
    }
    return { x0, y0, x1, y1 };
  };
  S.turn = (a) => (S.spin.rotation.y = a);
  S.tile = (fw, fh, x, y, w, h) => {
    if (fw) d.camera.setViewOffset(fw, fh, x, y, w, h);
    else d.camera.clearViewOffset();
    d.camera.updateProjectionMatrix();
  };
  S.quiet = () => {
    d.post.glowing?.(false);
    d.post.grain?.(0);
    d.post.aberration?.(0);
  };
  // one thing taken away (or `mask`: the ship in flat green), and put back first
  S.vary = async (name) => {
    for (const [o, was] of keep) {
      if (was.material) o.material = was.material;
      for (const [m, p] of was.props ?? []) Object.assign(m, p), (m.needsUpdate = true);
      for (const [m, s] of was.scales ?? []) m.normalScale.copy(s), (m.needsUpdate = true);
      for (const [t, p] of was.tex ?? []) Object.assign(t, p), (t.needsUpdate = true);
    }
    keep.clear();
    if (name && name !== 'base') {
      const flat = name === 'geometry' ? new T.MeshNormalMaterial() : name === 'mask' ? new T.MeshBasicMaterial({ color: 0x00ff00 }) : null;
      const most = d.renderer.capabilities.getMaxAnisotropy();
      const seen = new Set();
      for (const o of meshes()) {
        const all = [].concat(o.material);
        const was = { props: [], scales: [], tex: [] };
        keep.set(o, was);
        if (flat) {
          if (all.every(isGlow)) continue;
          was.material = o.material;
          o.material = Array.isArray(o.material) ? all.map((m) => (isGlow(m) ? m : flat)) : flat;
          continue;
        }
        for (const m of all) {
          if (isGlow(m) || seen.has(m)) continue;
          seen.add(m);
          if (name === 'nospec') was.props.push([m, { roughness: m.roughness, metalness: m.metalness, envMapIntensity: m.envMapIntensity, roughnessMap: m.roughnessMap, metalnessMap: m.metalnessMap, clearcoat: m.clearcoat ?? 0 }]), Object.assign(m, { roughness: 1, metalness: 0, envMapIntensity: 0, roughnessMap: null, metalnessMap: null, needsUpdate: true }), 'clearcoat' in m && (m.clearcoat = 0);
          if (name === 'nonormal') {
            if (m.normalScale) was.scales.push([m, m.normalScale.clone()]), m.normalScale.set(0, 0);
            if (m.bumpScale) was.props.push([m, { bumpScale: m.bumpScale }]), (m.bumpScale = 0);
          }
          if (name === 'cutout' && m.alphaTest > 0) was.props.push([m, { alphaToCoverage: m.alphaToCoverage }]), (m.alphaToCoverage = true);
          if (name === 'filter')
            for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'bumpMap', 'alphaMap']) {
              const t = m[k];
              if (!t || seen.has(t)) continue;
              seen.add(t);
              was.tex.push([t, { anisotropy: t.anisotropy, minFilter: t.minFilter, generateMipmaps: t.generateMipmaps }]);
              Object.assign(t, { anisotropy: most, needsUpdate: true });
              if (!t.isCompressedTexture && !(t.mipmaps?.length > 1)) Object.assign(t, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
            }
        }
      }
    }
    for (const o of meshes()) for (const m of [].concat(o.material)) m.needsUpdate = true;
    S.solo();
    await d.renderer.compileAsync(d.scene, d.camera);
    await window.__universe().frames(3);
  };
}

const rgb = async (png) => {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data };
};

/**
 * One ship at one size, as it is or with one thing taken away: the frames of
 * a slow turn, each with its truth, and the mask of the ship's pixels.
 */
async function measure(page, { W, H, px, variant, out, tag, hullMask }) {
  const pose = await page.evaluate(([px, W, H]) => window.__ss.pose(px, W, H), [px, W, H]);
  if (process.env.SS_DEBUG) console.log('pose', JSON.stringify(pose), JSON.stringify(await page.evaluate(() => window.__ss.debug())));
  // a slow turn: the ship's far end moves a quarter of a pixel a frame
  const across = Math.max(8, pose.box.x1 - pose.box.x0);
  const step = 0.5 / across;
  const shoot = async () => rgb(await page.screenshot({ type: 'png', timeout: 300000 }));
  // held till the picture holds still: a material changed is compiled behind the frames, and not drawn till it is
  const settle = async () => {
    let last = await shoot();
    for (let i = 0; i < 10; i++) {
      await page.waitForTimeout(1500);
      await page.evaluate(() => window.__universe().frames(3));
      const now = await shoot();
      let same = true;
      for (let j = 0; j < now.data.length && same; j++) same = Math.abs(now.data[j] - last.data[j]) < 3;
      last = now;
      if (same) return;
    }
  };
  await page.evaluate(() => window.__ss.vary('mask'));
  await settle();
  const masks = [];
  for (const t of [0, STEPS]) {
    await page.evaluate(async (a) => (window.__ss.turn(a), await window.__universe().frames(2)), t * step);
    masks.push(hullMask(await shoot(), { rim: 1 }));
  }
  const box = await page.evaluate(([W, H]) => window.__ss.box(W, H), [W, H]);
  const cover = tilesFor({ x0: box.x0 - 3, y0: box.y0 - 3, x1: box.x1 + 3, y1: box.y1 + 3 }, W, H, K);
  const whole = masks[0].map((v, i) => v | masks[1][i]);
  const mask = new Uint8Array(cover.width * cover.height);
  for (let y = 0; y < cover.height; y++) for (let x = 0; x < cover.width; x++) mask[y * cover.width + x] = whole[(cover.top + y) * W + cover.left + x];
  await page.evaluate((v) => window.__ss.vary(v), variant);
  await page.evaluate(async () => (window.__ss.turn(0), await window.__universe().frames(2)));
  await settle();
  const frames = [], truths = [];
  for (let t = 0; t <= STEPS; t++) {
    await page.evaluate(async (a) => (window.__ss.turn(a), window.__ss.tile(0), await window.__universe().frames(2)), t * step);
    frames.push(crop(await shoot(), cover));
    const tiles = [];
    for (const tile of cover.tiles) {
      await page.evaluate(async ([fw, fh, x, y, w, h]) => (window.__ss.tile(fw, fh, x, y, w, h), await window.__universe().frames(2)), [W * K, H * K, tile.x, tile.y, W, H]);
      tiles.push(await shoot());
    }
    await page.evaluate(() => window.__ss.tile(0));
    truths.push(boxDown(stitch(tiles, cover.cols, cover.rows), K));
  }
  if (out) {
    const save = (img, f) => sharp(Buffer.from(img.data), { raw: { width: img.width, height: img.height, channels: 3 } }).png().toFile(join(out, f));
    await save(frames[0], `${tag}-frame.png`);
    await save(truths[0], `${tag}-truth.png`);
    await save(frames[STEPS], `${tag}-frame-last.png`);
  }
  const pixels = mask.reduce((n, v) => n + v, 0);
  return { px: Math.round(across), pixels, tiles: cover.tiles.length, wrong: wrongShare(frames[0], truths[0], mask), wrongAll: frames.reduce((s, f, i) => s + wrongShare(f, truths[i], mask), 0) / frames.length, flicker: flickerShare(frames, truths, mask) };
}

const pct = (v) => (v === null || v === undefined ? '-' : (100 * v).toFixed(1));

/** The ships, each at each size, as they are; then the causes for those over the line. */
// (hullMask: shimmer-survey.mjs's, handed in: this module is that one's, imported as it runs)
export async function surveyShips(ctx, { W, H, quality, asked, sizes, causes, out, port, errors, hullMask }) {
  const report = { quality, viewport: [W, H], k: K, steps: STEPS, ships: {} };
  const file = join(out, 'ships.json');
  const pageFor = async (kind) => {
    await ctx.addInitScript((k) => window.localStorage.setItem('tp-universe-ship', JSON.stringify(k)), kind);
    const page = await ctx.newPage();
    page.setDefaultTimeout(600000);
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`http://localhost:${port}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 600000, polling: 500 });
    await page.waitForFunction(() => window.__universeDebug?.renderer?.domElement?.parentElement?.dataset.gl === 'on', null, { timeout: 600000, polling: 500 });
    await page.waitForTimeout(4000);
    for (let i = 0; i < 2; i++) {
      await page.evaluate(() => (window.__RUNTIME__?.quality?.setLevel?.(0), window.__RUNTIME__?.current?.world?.lowerQuality?.(0)));
      await page.evaluate(() => window.__universe().frames(2));
    }
    await page.addStyleTag({ content: 'body *:not(canvas):not(:has(canvas)){visibility:hidden!important}' });
    await page.evaluate(install);
    await page.evaluate(() => window.__ss.quiet());
    await page.waitForTimeout(4000);
    report.drawn ??= await page.evaluate(() => {
      const d = window.__universeDebug, r = d.renderer;
      return { buffer: r.getDrawingBufferSize(new d.THREE.Vector2()).toArray(), drawnRatio: d.post?.ratio ?? null, samples: d.post?.target?.samples ?? null, finish: d.post?.finish ?? null, maxAnisotropy: r.capabilities.getMaxAnisotropy() };
    });
    return page;
  };
  // one page for the ships others fly (built by the map's fleet beside the flown one), one for each flown;
  // who is flown and who flies by, as the map has them (the crews, and every side's traffic and civil ships)
  let shared = await pageFor('xwing');
  const { flown, others } = await shared.evaluate(async () => {
    const { CREWS } = await import('/src/components/universe/crews.js');
    const { SIDES } = await import('/src/components/universe/sides.js');
    const flown = CREWS.map((c) => c.id);
    // (the Star Destroyer: the capital ships lane's, and #3015's own rows)
    const others = [...new Set(Object.values(SIDES).flatMap((s) => [...s.traffic, ...s.civil]))].filter((k) => !flown.includes(k) && k !== 'destroyer');
    return { flown, others };
  });
  const ships = asked ?? [...flown, ...others];
  report.flown = flown;
  const types = async (page) => page.evaluate(async () => Object.fromEntries(Object.entries((await import('/src/components/universe/traffic.js')).TYPES).map(([k, v]) => [k, v.size])));
  for (const kind of ships) {
    const own = flown.includes(kind);
    let page = null;
    try {
      page = own && kind !== 'xwing' ? await pageFor(kind) : shared;
      const size = own ? 1 : (await types(page))[kind] ?? 1;
      const made = await page.evaluate(([k, s]) => window.__ss.use(k, s), [kind, size]);
      const row = (report.ships[kind] = { flown: own, ...made, parts: undefined, sizes: {} });
      for (const [name, px] of sizes) {
        const at = { base: await measure(page, { W, H, px, variant: 'base', out, tag: `${kind}-${name}`, hullMask }) };
        // parts thinner than a pixel at this size: the share of the ship's triangles in them
        const thin = made.parts.filter((p) => p.thin * at.base.px < 1).reduce((s, p) => s + p.tris, 0);
        at.thin = thin / Math.max(1, made.parts.reduce((s, p) => s + p.tris, 0));
        at.line = lineFor(at.base);
        if (at.line === 'over') for (const c of causes) {
          if (c === 'cutout' && !made.alphaTest) continue;
          at[c] = await measure(page, { W, H, px, variant: c, out: null, hullMask });
        }
        await page.evaluate(() => window.__ss.vary(null));
        row.sizes[name] = at;
        console.log(kind.padEnd(13), String(name).padEnd(5), `~${at.base.px}px`, `wrong ${pct(at.base.wrong)}%`, `flicker ${pct(at.base.flicker)}%`, `thin ${pct(at.thin)}%`, at.line, causes.filter((c) => at[c]).map((c) => `${c} ${pct(at[c].wrong)}/${pct(at[c].flicker)}`).join(' '));
        writeFileSync(file, JSON.stringify(report, null, 1));
      }
    } catch (e) {
      // (a page that crashes, software GL out of memory on a big hull, is recorded and the survey goes on, on a fresh page)
      (report.ships[kind] ??= { flown: own, sizes: {} }).error = String(e).split('\n')[0];
      console.log(kind.padEnd(13), 'failed:', report.ships[kind].error);
      writeFileSync(file, JSON.stringify(report, null, 1));
      if (page === shared) {
        await shared.close().catch(() => {});
        shared = await pageFor('xwing');
      }
    }
    if (page && page !== shared) await page.close().catch(() => {});
  }
  await shared.close();
  writeFileSync(file, JSON.stringify(report, null, 1));
  return report;
}
