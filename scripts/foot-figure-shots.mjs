/* global window */
// The on-foot figures, shot from fixed cameras, for a before and an after of
// any change to how a person on a planet's ground is lit, shaded, grounded
// or framed (the lane's evidence: docs/superpowers/evidence/on-foot/). A
// crew is set down on a planet (the dev hook's startFoot, no flight in) and
// two pictures taken once they are out:
//   <view>-shoulder  the game's own camera, turned a third round
//   <view>-feet      looking down at whoever walks, the page's own elements
//                    hidden, so the ground under their feet is in the frame
// With each: the frame's draw calls and triangles (renderer.info), how high
// the sun stood (the sine of its elevation: two runs are the same time of
// day where it agrees), what the scene's environment is and how strong, and
// every drawn figure's material and the maps it carries; and how far off a
// whole texel of the shadow map the box round the walker sits (`offTexel`).
//
//   node scripts/foot-figure-shots.mjs [--views albuquerque,c137] [--quality high] [--tag after]
//     [--out docs/superpowers/evidence/on-foot] [--port 5297] [--report lab/foot-figure-shots.json] [--spot lat,lon]
//
// The views: albuquerque (the RV's crew on Albuquerque's planet), c137 (the
// cruiser's on C-137's), shire (the RV's on Middle-earth's). A landing comes
// down where the planet has turned to, and its ground takes the planet's own
// colour there, so two runs an hour apart can stand on different ground:
// --spot pins where (footScene.js's DEV ?spot=, degrees on the planet's map),
// and each row says where it came down (`at`), to pin the next run to.
// --tag names the pictures (<view>-<shot>-<tag>.jpg; at a level other than high,
// <view>-<shot>-<level>-<tag>.jpg). It starts its own dev server. Headless
// Chromium draws in software: a view takes a few minutes, and its frame
// times say nothing of a real chip's.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const VIEWS = {
  albuquerque: { planet: 'breakingbad', ship: 'rv' },
  c137: { planet: 'rickmorty', ship: 'cruiser' },
  shire: { planet: 'middleearth', ship: 'rv' },
};
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
const views = String(args.views ?? 'albuquerque,c137').split(',');
for (const v of views) if (!VIEWS[v]) throw new Error(`--views is of ${Object.keys(VIEWS).join(', ')}, not ${v}`);
const quality = String(args.quality ?? 'high');
const tag = String(args.tag ?? 'after');
const out = resolve(ROOT, String(args.out ?? 'docs/superpowers/evidence/on-foot'));
const report = resolve(ROOT, String(args.report ?? 'lab/foot-figure-shots.json'));
const port = Number(args.port ?? 5297);
const spot = args.spot ? String(args.spot) : null;
const WALK_MS = Number(process.env.WALK_MS ?? 400000);
await mkdir(out, { recursive: true });
await mkdir(dirname(report), { recursive: true });

// what the page says of the frame: the light, and how each drawn figure is shaded
const census = () => {
  const d = window.__universeDebug;
  const { scene, renderer } = d;
  const shown = (o) => {
    for (let p = o; p; p = p.parent) if (!p.visible) return false;
    return true;
  };
  const size = (t) => (t?.image ? `${t.image.width}` : t ? 'yes' : '-');
  const figures = new Map();
  scene.traverse((o) => {
    if (!o.isSkinnedMesh || !shown(o)) return;
    for (const m of [].concat(o.material)) {
      const key = `${m.type} colour ${size(m.map)} normal ${size(m.normalMap)} rough ${size(m.roughnessMap)} roughness ${m.roughness?.toFixed?.(2) ?? '-'} casts ${o.castShadow}`;
      figures.set(key, (figures.get(key) ?? 0) + 1);
    }
  });
  const sky = d.foot.sky;
  const up = sky?.up;
  const sun = sky?.sun;
  return {
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    sunHigh: up && sun ? +(up.x * sun.x + up.y * sun.y + up.z * sun.z).toFixed(3) : null,
    day: sky ? +sky.day.toFixed(2) : null,
    at: d.foot.biome ? `${d.foot.biome.id} ${d.foot.biome.at.map((v) => +v.toFixed(2)).join(',')}` : null,
    skyLight: d.skyLight?.() ?? null,
    // how far off a whole texel of the key's shadow map the box round the walker sat as the frame was
    // drawn, in texels (0: held to it; footScene.js's shadeOff)
    offTexel: d.foot.shadeOff ? d.foot.shadeOff.map((v) => +v.toFixed(3)) : null,
    traced: (() => {
      const t = d.light?.traced?.();
      return t ? { on: t.on, casters: t.casters, fix: t.fix.map((v) => +v.toFixed(3)) } : null;
    })(),
    environmentIntensity: +(scene.environmentIntensity ?? 1).toFixed(3),
    lights: (() => {
      const l = [];
      scene.traverse((o) => o.isLight && shown(o) && o.intensity > 0 && !o.isPointLight && l.push(`${o.type} ${o.intensity.toFixed(2)} #${o.color.getHexString()}`));
      return l;
    })(),
    figures: [...figures].map(([k, n]) => `${n} × ${k}`),
  };
};

const { createServer } = await import('vite');
process.chdir(ROOT);
const server = await createServer({ root: ROOT, server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
const rows = [];
const errors = [];
let failed = false;
try {
  for (const view of views) {
    const { planet, ship } = VIEWS[view];
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await ctx.addInitScript((s) => {
      window.localStorage.setItem('tp-intro', '1');
      window.localStorage.setItem('tp-start', '"universe"');
      window.localStorage.setItem('tp-universe-ship', JSON.stringify(s));
    }, ship);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${view}: ${e}`));
    await page.goto(`http://127.0.0.1:${port}/?quality=${quality}${spot ? `&spot=${spot}` : ''}#/universe`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship, null, { timeout: 300000 });
    await page.waitForTimeout(3000);
    const put = await page.evaluate((id) => {
      const d = window.__universeDebug;
      const at = d.home.at(id);
      if (!at) return false;
      d.state.ship = { ...d.state.ship, x: at[0] + 22.5, y: at[1] + 5.4, z: at[2] + 4.5, speed: 0, vy: 0 };
      return true;
    }, planet);
    await page.waitForTimeout(2500);
    const landed = put && (await page.evaluate((id) => window.__universeDebug.startFoot({ id }), planet));
    const out_ = landed && (await page.waitForFunction(() => window.__universeDebug.foot.phase === 'walk', null, { timeout: WALK_MS, polling: 500 }).then(() => true, () => false));
    if (!out_) {
      failed = true;
      console.error(`FAIL ${view}: ${!put ? 'no such planet' : !landed ? 'the landing did not begin' : 'the crew never got out'}`);
      await ctx.close();
      continue;
    }
    await page.waitForTimeout(8000);
    const name = (shot) => `${view}-${shot}${quality === 'high' ? '' : `-${quality}`}-${tag}.jpg`;
    const shoot = async (shot) => {
      await page.screenshot({ path: join(out, name(shot)), type: 'jpeg', quality: 88, timeout: 180000 });
      const row = { view, shot, quality, tag, file: name(shot), ...(await page.evaluate(census)) };
      rows.push(row);
      console.log(JSON.stringify(row));
    };
    await page.evaluate(() => window.__universeDebug.foot.look(120, 0));
    await page.waitForTimeout(4000);
    await shoot('shoulder');
    await page.addStyleTag({ content: 'body *{visibility:hidden!important} canvas{visibility:visible!important}' });
    await page.evaluate(() => window.__universeDebug.foot.look(400, 150));
    await page.waitForTimeout(5000);
    await shoot('feet');
    await ctx.close();
  }
} finally {
  await browser.close();
  await server.close();
}
await writeFile(report, `${JSON.stringify({ at: new Date().toISOString(), quality, tag, rows, errors }, null, 2)}\n`);
if (errors.length) {
  failed = true;
  console.error(`${errors.length} page errors:\n${[...new Set(errors)].slice(0, 10).join('\n')}`);
}
console.log(`${rows.length} pictures in ${out}; the report: ${report}`);
process.exit(failed ? 1 : 0);
