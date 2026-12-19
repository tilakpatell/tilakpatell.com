/* global window */
// Shimmer on the Star Destroyer, measured and told apart by cause. On the
// universe map, the flown ship held at destroyer-hull-measure.mjs's views;
// at each, three frames: one, the same camera a few frames later (what
// changes with nothing moved: the drives, the stars) and the camera turned
// TURN radians where it stands (about four pixels of a 720-line frame). lib/photoreal.mjs's shimmerExcess lays the frames over each other
// and gives the fine detail that changed from the move alone.
//
// The cause is found by taking one thing away and measuring again:
//   base      the picture as a visitor has it
//   nospec    every hull material rough, unmetalled and without the sky's
//             reflection: what is left is not a highlight's
//   nonormal  the normal maps flat: what went was the maps' relief under the key
//   nobloom   the bloom off: what went was a bright pixel spread by the lens
//   aniso1    the hull's maps at an anisotropy of 1: what came is what the filter holds back
//   nopaint   lib/three/hullSurface.js's layer off (the paint read at the ship's size): what went was its pattern's
//   geometry  the hull in MeshNormalMaterial, no map and no light: what is
//             left is the mesh's own edges and parts under a pixel
//   sky       the hull hidden: what the stars and the drives' glow change by themselves.
//             Every other row counts the hull's pixels alone (hullOnly).
//
//   node scripts/shimmer-survey.mjs --ships all|xwing,tie [--sizes fill,300,40] [--causes filter,geometry|none] [--size 960x540] (lib/ship-survey.mjs)
//   node scripts/shimmer-survey.mjs [--quality high,low] [--size 1280x720] [--crop 1280x720] [--views sun,plates] [--variants base,geometry] [--temporal off] [--rest [as,nosun,...]] [--out <dir>]
//     PORT (5173): the dev server's (npx vite --port 5173); OUT: where the pictures and <quality>.json go without --out
//     (the desktop's proof: --quality ultra,low --size 3840x2160 --crop 1920x1080 --variants base,geometry)
//
// Software GL draws the same shaders and the same samples as a chip, slower:
// the shares are the picture's. A real chip's own filtering (its anisotropy,
// its MSAA resolve) can differ; the desktop's run is the last word.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { parseArgs } from './lib/args.mjs';
import { angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { shimmer, shimmerExcess } from './lib/photoreal.mjs';
import { VIEWS } from './lib/destroyer-views.mjs';

export const TURN = 0.004;
export const VARIANTS = ['base', 'nospec', 'nonormal', 'nobloom', 'aniso1', 'nopaint', 'geometry', 'sky']; // (in the order they are shot: `geometry` swaps the hull's materials and `sky` hides it, so they come last)

/**
 * The table's rows from a report, a view a row: the hull's shimmer, the bare
 * mesh's, the sky's own, and what each thing taken away dropped it by. The
 * cause named is the mesh where the bare mesh keeps half the shimmer or
 * more; else the thing whose taking away dropped it most, if by over NOISE
 * (two runs of one view differ by a point or two); else not placed.
 */
export const NOISE = 0.04;

/**
 * What changes with the camera still, told apart (`--rest`): the hull hidden
 * as in the `sky` row, a frame and the same camera a few frames later, with
 * one thing taken away at a time. `as` is the sky as it is, `none` everything
 * below taken away at once (what is left is the stars and the sky's own
 * layers); a probe whose share falls far below `as` is what moves.
 *   notemporal  the map's temporal resolve held off (post.js's holdTemporal)
 *   noshafts    the star's light in the dust held at nothing (the debug's dust(0))
 *   nosun       the star's surface and corona hidden by material (placeSun and fitCorona reset .visible each frame)
 *   noflare     the glare in the lens hidden by child mesh (flare.set resets group.visible and swaps material)
 *   nobloom     the bloom off
 *   nodrives    the drives' glow, flames and nozzles hidden (model meshes plus map's engines and exhausts batches by material)
 */
export const REST = ['as', 'notemporal', 'noshafts', 'nosun', 'noflare', 'nobloom', 'nodrives', 'none'];
const REST_TOGGLES = REST.filter((v) => v !== 'as' && v !== 'none');

export const restProbes = (arg) => (!arg ? [] : (arg === true ? REST : String(arg).split(',')).filter((v) => REST.includes(v)));

export function restOff(probe) {
  if (!probe || probe === 'as') return [];
  return probe === 'none' ? [...REST_TOGGLES] : REST_TOGGLES.includes(probe) ? [probe] : [];
}

/**
 * Browser-safe helper passed directly to page.evaluate for `--rest`. Undoes
 * the previous probe first, then hides the requested layers in ways that
 * survive per-frame .visible resets (`placeSun`, `fitCorona`, `flare.set`,
 * `engines.update`). Returns the number of undo callbacks registered.
 */
export function applyRestProbe(off, target = typeof window === 'undefined' ? null : window) {
  for (const prev of target?.__restUndo ?? []) prev();
  const undo = [];
  if (target) target.__restUndo = undo;
  const d = target?.__universeDebug;
  if (!d || !off?.length) return 0;
  const list = new Set(off);
  const hideObj = (o) => o && o.visible && ((o.visible = false), undo.push(() => (o.visible = true)));
  const hideMats = (o) => {
    for (const m of [].concat(o?.material ?? [])) {
      if (m && m.visible !== false) (m.visible = false), undo.push(() => (m.visible = true));
    }
  };
  if (list.has('notemporal')) d.post.holdTemporal?.(true), undo.push(() => d.post.holdTemporal?.(false));
  if (list.has('noshafts')) d.dust(0), undo.push(() => d.dust(null));
  if (list.has('nobloom')) d.post.glowing?.(false), undo.push(() => d.post.glowing?.(true));
  if (list.has('nosun')) {
    const suns = new Set();
    d.scene.traverse((o) => o.material?.uniforms?.uHeat && o.material?.uniforms?.uMap && o.parent && suns.add(o.parent));
    for (const sun of suns) sun.traverse((o) => o.isMesh && hideMats(o));
  }
  if (list.has('noflare')) {
    d.camera.traverse((o) => o.name === 'flare' && o.traverse((c) => c.isMesh && hideObj(c)));
  }
  if (list.has('nodrives')) {
    d.state.model.group.traverse((o) => o.isMesh && (o.userData.imperialExhaust || /core|liner|vane|exhaust/i.test(`${o.name} ${o.material?.name ?? ''}`)) && hideObj(o));
    d.scene.traverse((o) => o.isMesh && (o.name === 'engines' || o.name === 'exhausts') && hideMats(o));
  }
  return undo.length;
}
export function causes(report) {
  const names = { nospec: 'specular', nonormal: 'normal maps', nobloom: 'bloom', aniso1: 'anisotropy', nopaint: 'the paint layer' };
  return Object.entries(report.views).map(([view, v]) => {
    const base = v.base;
    const drops = Object.entries(names).filter(([k]) => v[k]).map(([k, cause]) => ({ cause, drop: base.excess - v[k].excess })).sort((a, b) => b.drop - a.drop);
    const mesh = v.geometry ? v.geometry.excess : null;
    const sky = v.sky ? { excess: v.sky.excess, still: v.sky.still.ratio, visible: v.sky.moved.visible } : null;
    const cause = mesh !== null && mesh >= base.excess / 2 ? 'mesh edges' : drops[0]?.drop > NOISE ? drops[0].cause : 'not placed';
    return { view, hull: base.hull ?? null, visible: base.moved.visible, measurable: base.measurable, still: base.still.ratio, moved: base.moved.ratio, excess: base.excess, mesh, maps: mesh === null ? null : base.excess - mesh, sky, drops, cause };
  });
}

/**
 * The hull's pixels, from a frame shot with the hull drawn in one flat green
 * (the `mask` variant): a pixel is the hull's where green leads red and blue
 * two to one, or it stands within `rim` pixels of one that does, so the
 * silhouette keeps the dark it is seen against. The map's stars are points a
 * pixel across and read as shimmer by themselves, and its sky moves with the
 * camera still where the star is in the frame (the `sky` row); left in, they
 * are most of a far view's number.
 */
export function hullMask(green, { least = 60, rim = 2 } = {}) {
  const { width, height, data } = green;
  const wide = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = 3 * (y * width + x), g = data[i + 1];
    if (g < least || g < 2 * data[i] || g < 2 * data[i + 2]) continue;
    for (let j = Math.max(0, y - rim); j <= Math.min(height - 1, y + rim); j++) for (let k = Math.max(0, x - rim); k <= Math.min(width - 1, x + rim); k++) wide[j * width + k] = 1;
  }
  return wide;
}
export function hullOnly(frame, mask) {
  const data = new Uint8Array(frame.data.length);
  for (let i = 0; i < mask.length; i++) if (mask[i]) data[3 * i] = frame.data[3 * i], data[3 * i + 1] = frame.data[3 * i + 1], data[3 * i + 2] = frame.data[3 * i + 2];
  return { width: frame.width, height: frame.height, data };
}
export const share = (mask) => mask.reduce((n, v) => n + v, 0) / mask.length;

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const qualities = String(args.quality ?? 'high').split(',');
  const out = args.out ?? process.env.OUT ?? 'shimmer-survey';
  const [W, H] = args.size ? String(args.size).split('x').map(Number) : [Number(process.env.W ?? 1280), Number(process.env.H ?? 720)];
  // (`--crop`: the middle of the frame alone is measured, where the hull is held; a 4K frame whole is nine times a 720-line one's sums)
  const [CW, CH] = args.crop ? String(args.crop).split('x').map(Number) : [W, H];
  const temporalOff = String(args.temporal ?? 'on') === 'off';
  const views = (args.views ? String(args.views).split(',') : Object.keys(VIEWS)).filter((v) => VIEWS[v]);
  const variants = (args.variants ? String(args.variants).split(',') : VARIANTS).filter((v) => VARIANTS.includes(v));
  const rest = restProbes(args.rest);
  mkdirSync(out, { recursive: true });

  if (args.ships) return ships(args, out);
  // (the machine's own chip where it has one: the desktop's Edge on Direct3D 11 in a proof, SwiftShader in the cloud; lib/chromium.mjs)
  const browser = await chromium.launch({ executablePath: findChromium() ?? '/opt/pw-browsers/chromium', args: [...launchArgs({ angle: angleFor() }), '--js-flags=--max-old-space-size=4096'] });
  const errors = [];
  const survey = async (quality) => {
    const report = { quality, temporal: !temporalOff, viewport: [W, H], measured: [CW, CH], turn: TURN, views: {} };
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    await ctx.addInitScript((q) => {
      window.localStorage.setItem('tp-intro', '1');
      window.localStorage.setItem('tp-start', '"universe"');
      window.localStorage.setItem('tp-tour', '"skipped"');
      window.localStorage.setItem('tp-quality', q);
      window.localStorage.setItem('tp-universe-online', JSON.stringify('off'));
      window.localStorage.setItem('tp-universe-ship', JSON.stringify('destroyer'));
      window.localStorage.setItem('tp-worlds', JSON.stringify('load'));
      window.localStorage.setItem('tp-software', JSON.stringify('on'));
      window.sessionStorage.setItem('tp-gl-anyway', 'true');
      window.__tpKeepFrames = true;
    }, quality);
    for (const name of views) {
      const page = await ctx.newPage();
      page.setDefaultTimeout(600000);
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.goto(`${(process.env.BASE ?? `http://localhost:${process.env.PORT ?? 5173}`).replace(/\/$/, '')}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
      await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 600000, polling: 500 });
      await page.waitForFunction(() => window.__universeDebug?.renderer?.domElement?.parentElement?.dataset.gl === 'on', null, { timeout: 600000, polling: 500 });
      await page.waitForTimeout(4000);
      // (the pace held at its whole picture: software GL calibrates to its last step otherwise)
      for (let i = 0; i < 2; i++) {
        await page.evaluate(() => {
          window.__RUNTIME__?.quality?.setLevel?.(0);
          window.__RUNTIME__?.current?.world?.lowerQuality?.(0);
        });
        await page.evaluate(() => window.__universe().frames(2));
      }
      await page.evaluate(() => window.__universeDebug.post?.grain?.(0));
      // (`--temporal off`: the map's temporal resolve held off, the same build's before; universe/post.js's holdTemporal)
      await page.evaluate((off) => window.__universeDebug.post?.holdTemporal?.(off), temporalOff);
      await page.addStyleTag({ content: 'body *:not(canvas):not(:has(canvas)){visibility:hidden!important}' });
      await page.waitForTimeout(6000); // (the master's maps: the hull mounts its far cut first)

      // What the edges are drawn with here: the target's samples, the drawn size, the passes switched on.
      report.drawn = await page.evaluate(() => {
        const d = window.__universeDebug, r = d.renderer, size = r.getDrawingBufferSize(new d.THREE.Vector2());
        const passes = (d.post?.finish?.composer ?? d.post?.composer)?.passes?.map((p) => `${p.constructor.name}${p.enabled === false ? ' (off)' : ''}`) ?? null;
        const aniso = new Set();
        d.state.model.group.traverse((o) => o.isMesh && [].concat(o.material).forEach((m) => ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap'].forEach((k) => m[k] && aniso.add(m[k].anisotropy))));
        return { buffer: size.toArray(), pixelRatio: r.getPixelRatio(), samples: d.post?.target?.samples ?? null, target: d.post?.target ? [d.post.target.width, d.post.target.height] : null, drawnRatio: d.post?.ratio ?? null, sharpness: d.post?.sharpness ?? null, finish: d.post?.finish ?? null, contextAntialias: r.getContext().getContextAttributes().antialias, passes, anisotropy: [...aniso], maxAnisotropy: r.capabilities.getMaxAnisotropy(), length: d.state.model.length };
      });
      console.log('drawn', JSON.stringify(report.drawn));

      // The camera held as the scene's own poses hold it (state.held), turned `yaw` radians where it stands.
      const holdView = (v, yaw = 0) =>
        page.evaluate(async ([v, yaw]) => {
          const d = window.__universeDebug, T = d.THREE, g = d.state.model.group, map = g.parent;
          const L = d.state.model.length;
          map.updateWorldMatrix(true, true);
          const loc = (p) => map.worldToLocal(p.clone());
          const mid = loc(new T.Box3().setFromObject(g).getCenter(new T.Vector3()));
          let key = null, ex = null;
          d.scene.traverse((o) => o.isDirectionalLight && o.castShadow && (key = o));
          g.traverse((o) => (o.userData.imperialExhaust || o.name === 'Drives') && (ex ??= o));
          const sun = loc(key.getWorldPosition(new T.Vector3())).sub(loc(key.target.getWorldPosition(new T.Vector3()))).normalize();
          const stern = loc(new T.Box3().setFromObject(ex).getCenter(new T.Vector3())).sub(mid).setY(0).normalize();
          const up = new T.Vector3(0, 1, 0);
          const upS = up.clone().addScaledVector(sun, -up.dot(sun)).normalize();
          const side = new T.Vector3().crossVectors(sun, upS).normalize();
          const at = mid.clone().addScaledVector(stern, (v.at ?? 0) * L);
          const eye = at.clone().addScaledVector(sun, v.eye.sun * L).addScaledVector(upS, v.eye.up * L).addScaledVector(side, v.eye.side * L).addScaledVector(stern, (v.back ?? 0) * L);
          at.sub(eye).applyAxisAngle(up, yaw).add(eye); // (a turn of the head, the eye where it was: the whole frame slides, nothing passes in front of anything else)
          const quat = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(eye, at, up));
          d.state.held = { name: 'hull', view: { target: at, quat, dist: eye.distanceTo(at) }, t: 0 };
          await window.__universe().frames(4);
        }, [v, yaw]);

      // One thing taken away from the hull, and put back (`null`).
      // (a material changed is compiled behind the frames, the old one drawn meanwhile: every change marks the hull's
      // materials and waits for three's own compile before a frame is read)
      const vary = async (name) => {
        await change(name);
        await page.evaluate(async (off) => ((await import('/src/lib/three/hullSurface.js')).SURFACE_ON.value = off ? 0 : 1), name === 'nopaint');
        await page.evaluate(async () => {
          const d = window.__universeDebug;
          d.state.model.group.traverse((o) => o.isMesh && [].concat(o.material).forEach((m) => (m.needsUpdate = true)));
          await d.renderer.compileAsync(d.scene, d.camera);
          d.post?.resetHistory?.(); // (the temporal resolve's history is the last variant's: dropped, and built again over three of its cycles)
          await window.__universe().frames(24);
        });
      };
      const change = (name) =>
        page.evaluate((name) => {
          const d = window.__universeDebug, T = d.THREE;
          const keep = (window.__shimmerKeep ??= new Map());
          const hull = (o) => o.isMesh && !o.userData.imperialExhaust && !/core|liner|vane|exhaust/i.test(`${o.name} ${o.material?.name ?? ''}`);
          const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap'];
          // put back
          for (const [o, was] of keep) {
            if (was.material) o.material = was.material;
            if (was.visible !== undefined) o.visible = was.visible;
            for (const [m, p] of was.props ?? []) Object.assign(m, p.plain), p.normalScale && m.normalScale.copy(p.normalScale), (m.needsUpdate = true);
            for (const [t, a] of was.aniso ?? []) (t.anisotropy = a), (t.needsUpdate = true);
          }
          keep.clear();
          d.post.glowing?.(true);
          if (!name || name === 'base') return;
          if (name === 'nobloom') return void d.post.glowing?.(false);
          const flat = name === 'geometry' ? new T.MeshNormalMaterial() : name === 'mask' ? new T.MeshBasicMaterial({ color: 0x00ff00 }) : null;
          d.state.model.group.traverse((o) => {
            if (!hull(o)) return;
            const was = { props: [], aniso: [] };
            keep.set(o, was);
            if (name === 'sky') return void ((was.visible = o.visible), (o.visible = false));
            if (flat) return void ((was.material = o.material), (o.material = flat));
            for (const m of [].concat(o.material)) {
              if (name === 'nospec') was.props.push([m, { plain: { roughness: m.roughness, metalness: m.metalness, envMapIntensity: m.envMapIntensity, roughnessMap: m.roughnessMap, metalnessMap: m.metalnessMap } }]), Object.assign(m, { roughness: 1, metalness: 0, envMapIntensity: 0, roughnessMap: null, metalnessMap: null, needsUpdate: true });
              if (name === 'nonormal' && m.normalScale) was.props.push([m, { plain: {}, normalScale: m.normalScale.clone() }]), m.normalScale.set(0, 0);
              if (name === 'aniso1') for (const k of MAPS) m[k] && m[k].anisotropy !== 1 && (was.aniso.push([m[k], m[k].anisotropy]), (m[k].anisotropy = 1), (m[k].needsUpdate = true));
            }
          });
        }, name);

      const shot = async (file) => {
        const png = await page.screenshot({ type: 'png', timeout: 300000 });
        if (file) await sharp(png).jpeg({ quality: 92 }).toFile(join(out, file));
        const { data, info } = await sharp(png).removeAlpha().extract({ left: (W - CW) >> 1, top: (H - CH) >> 1, width: CW, height: CH }).raw().toBuffer({ resolveWithObject: true });
        return { width: info.width, height: info.height, data };
      };

      // Held till the picture holds still: the hull's maps come in after its far cut.
      const settle = async ({ tries = 12, under = 0.05 } = {}) => {
        let last = await shot();
        for (let i = 0; i < tries; i++) {
          await page.waitForTimeout(3000);
          await page.evaluate(() => window.__universe().frames(3));
          const now = await shot();
          const moved = shimmer(last, now, { block: 0 }).ratio;
          last = now;
          if (moved < under) return;
        }
      };
      // The sky with the camera still, one thing taken away at a time (REST); the hull is hidden already (`sky`).
      // The first probe's two frames are kept, and what changed between them, four times over, beside them.
      const still = async (probes, file) => {
        const got = {};
        for (const probe of probes) {
          await page.evaluate(applyRestProbe, restOff(probe));
          await page.evaluate(() => (window.__universeDebug.post?.resetHistory?.(), window.__universe().frames(24)));
          await holdView(VIEWS[name]);
          const keep = probe === probes[0];
          const a = await shot(keep ? `${file}-rest-${probe}-a.jpg` : null);
          await page.evaluate(() => window.__universe().frames(3));
          const b = await shot(keep ? `${file}-rest-${probe}-b.jpg` : null);
          const s = shimmer(a, b);
          got[probe] = { ratio: s.ratio, visible: s.visible, shift: s.shift };
          console.log(name.padEnd(8), `rest ${probe}`.padEnd(16), `visible ${(100 * s.visible).toFixed(1)}%`, `changed ${(100 * s.ratio).toFixed(1)}%`);
          if (keep) {
            const diff = Buffer.alloc(a.data.length);
            for (let i = 0; i < diff.length; i++) diff[i] = Math.min(255, 4 * Math.abs(a.data[i] - b.data[i]));
            await sharp(diff, { raw: { width: a.width, height: a.height, channels: 3 } }).jpeg({ quality: 90 }).toFile(join(out, `${file}-rest-${probe}-diff.jpg`));
          }
        }
        await page.evaluate(applyRestProbe, []);
        return got;
      };

      await holdView(VIEWS[name]);
      await settle();

        // The picture as it is and the changes that leave the hull's meshes alone first; then the bare mesh, the
        // mask and the hull hidden, on a page of this view's own: after a hide and a swap the hull's plate was
        // not drawn for minutes (2026-12-16), so nothing is measured after them.
        report.views[name] = {};
        const got = {};
        const triple = async (variant, file = null) => {
          await vary(variant);
          await holdView(VIEWS[name]);
          const a = await shot(file);
          await page.evaluate(() => window.__universe().frames(3));
          const still = await shot();
          await holdView(VIEWS[name], TURN);
          return { a, still, moved: await shot() };
        };
        for (const variant of VARIANTS.filter((v) => variants.includes(v) && v !== 'sky')) got[variant] = await triple(variant, `${name}-${quality}-${variant}.jpg`);
        await vary('mask');
        await holdView(VIEWS[name]);
        const maskA = hullMask(await shot());
        await holdView(VIEWS[name], TURN);
        const maskB = hullMask(await shot());
        const sky = await triple('sky');
        report.views[name].sky = shimmerExcess(sky.a, sky.still, sky.moved);
        if (rest.length) report.views[name].rest = await still(rest, `${name}-${quality}`);
        for (const [variant, f] of Object.entries(got)) {
          const s = shimmerExcess(hullOnly(f.a, maskA), hullOnly(f.still, maskA), hullOnly(f.moved, maskB));
          s.hull = share(maskA);
          report.views[name][variant] = s;
        }
        for (const [variant, s] of Object.entries(report.views[name])) console.log(name.padEnd(8), variant.padEnd(9), s.hull ? `hull ${(100 * s.hull).toFixed(1)}%` : ''.padEnd(10), `visible ${(100 * s.moved.visible).toFixed(1)}%`, `still ${(100 * s.still.ratio).toFixed(1)}%`, `moved ${(100 * s.moved.ratio).toFixed(1)}%`, `excess ${(100 * s.excess).toFixed(1)}%`, `shift ${s.moved.shift}`, s.measurable ? '' : '(not measurable)');
        writeFileSync(join(out, `${quality}.json`), JSON.stringify(report, null, 1));
        await page.close();
    }
    report.table = causes(report);
    writeFileSync(join(out, `${quality}.json`), JSON.stringify(report, null, 1));
    for (const r of report.table) console.log(r.view.padEnd(8), `excess ${(100 * r.excess).toFixed(1)}%`, `mesh alone ${r.mesh === null ? '-' : `${(100 * r.mesh).toFixed(1)}%`}`, `cause: ${r.cause};`, r.drops.map((d) => `${d.cause} ${(100 * d.drop).toFixed(1)}`).join(', '));
    await ctx.close();
  };
  try {
    for (const quality of qualities) await survey(quality);
  } finally {
    console.log(errors.length ? `errors: ${errors.slice(0, 6).join('\n')}` : 'no page errors');
    await browser.close();
  }
}

// `--ships`: every ship flown, by the visitor or by others, against its own
// truth (lib/ship-survey.mjs). `--ships all` or a list; `--sizes fill,300,40`;
// `--causes` (lib/ship-survey.mjs's CAUSES) for the rows over the line, `--causes none` for none.
async function ships(args, out) {
  const { CAUSES, SIZES, surveyShips } = await import('./lib/ship-survey.mjs');
  const asked = args.ships === true || args.ships === 'all' ? null : String(args.ships).split(',');
  const [W, H] = args.size ? String(args.size).split('x').map(Number) : [960, 540];
  const sizes = args.sizes ? String(args.sizes).split(',').map((s) => SIZES.find(([n]) => n === s)).filter(Boolean) : SIZES;
  const causes = args.causes === 'none' ? [] : args.causes ? String(args.causes).split(',') : CAUSES;
  const quality = String(args.quality ?? 'high');
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=4096'] });
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    await ctx.addInitScript((q) => {
      const set = (k, v) => window.localStorage.setItem(k, v);
      set('tp-intro', '1'), set('tp-start', '"universe"'), set('tp-tour', '"skipped"'), set('tp-quality', q), set('tp-universe-online', '"off"'), set('tp-worlds', '"load"'), set('tp-software', '"on"');
      window.sessionStorage.setItem('tp-gl-anyway', 'true');
      window.__tpKeepFrames = true;
    }, quality);
    await surveyShips(ctx, { W, H, quality, asked, sizes, causes, out, port: process.env.PORT ?? 5173, errors, hullMask });
  } finally {
    console.log(errors.length ? `errors: ${errors.slice(0, 6).join('\n')}` : 'no page errors');
    await browser.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
