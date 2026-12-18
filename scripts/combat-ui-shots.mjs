/* global window */
// Every fight screen the site has, in every state it can be in, shot and counted by one script: the combat UX and UI
// lane’s audit (the owner, 17 December 2026: a fight’s UI “highly performant”, “a modern game” and “not cluttered”;
// the evidence: docs/superpowers/evidence/combat-ui/README.md). Each surface opens its fight and walks a fixed,
// named list of states. Each state is shot twice with no frame drawn between (the page’s frames held:
// scripts/lib/combat-ui/page.mjs): as a player sees it, and as a plate, every element of the HUD’s page hidden by
// one injected style, for a design’s mock-up to be laid over. The marks the flight sight draws in the scene itself
// (runtime/hud/flight/sightLayer.js) have no dev hook that turns them off, so they stay in a plate, and the report
// names those showing. Each picture is counted (scripts/lib/hud-census.mjs: the share of the screen the HUD covers,
// its panels, words, type, colours, what animates) and what the page said is written beside it.
//
// It changes nothing in the site and re-implements no fight: each surface drives the fight through the dev hooks the
// fight’s own checks use (scripts/lib/combat-ui/surfaces/<surface>.mjs says which). A state that cannot be reached
// in software GL, or does not exist on main, is written as absent with its reason; nothing is staged to look like a
// state it is not.
//
// Here, against a dev server already up (software GL shows layout and behaviour, never looks or frame times):
//   npx vite --port 5173 --host 127.0.0.1
//   node scripts/combat-ui-shots.mjs [--surfaces flight]
//     [--sizes 1920x1080,1180x820t,820x1180t] [--quality low] [--out lab/combat-ui-shots] [--tag before] [--port 5173]
//   (a size ending in t is a tablet by touch; 3840x2160 and 1280x720 on request; OUT over --out; --serve starts a
//   dev server of its own with hot reload off, for a long run here: a shared one restarted mid-run reloads the page;
//   --only seat-,missile shoots again only the states whose names start so, each under the number a full run gives it)
//
// The clock, for a strip of pictures at named times after a cause (a surface calls, in the node):
//   await ctx.strip('hit-up', () => cause(), [0, 50, 100, 150, 250, 400])   pictures <state>-t000 … -t400
//   or by hand: await ctx.hold(); …; await ctx.step(50); await ctx.shot(…); …; await ctx.release()
//   In the page: window.__cu.step(ms, { each: 1000 / 60 }) runs the held frames to ms on, each with its time;
//   performance.now() reads the held time; the HUD’s CSS animations move with it; timers still run on the wall’s.
//
// On the owner’s desktop (its RTX 5090; the manager starts it, scripts/desktop/README.md, “Proofs on the desktop’s
// GPU”; the runner serves the dev server on 5173 and sets OUT):
//   node scripts/desktop/proof.mjs script --ref claude/combat-ui-shots --script combat-ui-shots --args "--surfaces flight --quality ultra --sizes 3840x2160,1920x1080"
//   node scripts/desktop/proof.mjs script --ref claude/combat-ui-shots --script combat-ui-shots --args "--surfaces flight --quality low --sizes 3840x2160,1920x1080"
//   (one quality a run: the runner stops a script at 40 minutes)
//
// Writes, under OUT:
//   <surface>/<nn>-<state>-<size>-<quality>[-<tag>].png and the same with -plate
//   census.md: the count as a table a surface, size and quality, and the absent states with their reasons
//   combat-ui-shots.json: for each picture, what the page said, the count, and the HUD’s rows by root; the absent
//     states with their reasons; each run’s page errors
//   sheets/<surface>-<size>[-<quality>].webp: a contact sheet, labelled thumbnails with their plates, under 1 MB
//   webp/<surface>/…webp: each picture and plate as a WebP under 1 MB, for the pictures’ branch
// Exit 1 if a surface failed to open or a run threw; an absent state is not a failure.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { census } from './lib/hud-census.mjs';
import { parseArgs, shotName, sizeOf, tableOf } from './lib/combat-ui/plan.mjs';
import { install } from './lib/combat-ui/page.mjs';
import { sheet, webp } from './lib/combat-ui/sheet.mjs';

const opts = parseArgs(process.argv.slice(2), process.env);
const url = `http://127.0.0.1:${opts.port}`;
// --serve: a dev server of its own, as capital-check.mjs starts one, with hot reload off, so nothing reloads a page
// under a run (a shared server restarted mid-run does)
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const server = opts.serve
  ? await (await import(pathToFileURL(join(ROOT, 'node_modules/vite/dist/node/index.js')).href)).createServer({ root: ROOT, server: { host: '127.0.0.1', port: opts.port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' })
  : null;
if (server) await server.listen();
mkdirSync(opts.out, { recursive: true });
const report = { made: new Date().toISOString(), args: process.argv.slice(2).join(' '), sizes: opts.sizes, quality: opts.quality, pictures: [], absent: [], runs: [] };
let failed = 0;
// a strip’s times, ms after its cause (the flight builder’s, 7799756287)
const STRIP = [0, 50, 100, 150, 250, 400];

// one surface, at one size and quality: its module’s states, through this context
async function shootSurface(surface, size, quality) {
  const view = sizeOf(size);
  const mod = await import(pathToFileURL(join(dirname(new URL(import.meta.url).pathname), 'lib/combat-ui/surfaces', `${surface}.mjs`)).href);
  const run = { surface, size, quality, errors: [], opened: false };
  report.runs.push(run);
  let n = 0;
  let page = null;
  const ctx = {
    url,
    view,
    quality,
    // the surface opens its page through the fight checks’ own openers, then hands it here
    use: async (p, errors, roots = []) => {
      page = p;
      run.errors = errors;
      run.opened = true;
      await page.evaluate(install, { roots });
    },
    // a state shot: the picture, then the plate, no frame drawn between; the count of the picture
    // whether a state is asked for (--only); a surface skips the driving of a block of states none of which is
    want: (prefix) => !opts.only.length || opts.only.some((o) => o.startsWith(prefix) || prefix.startsWith(o)),
    // a block of states not driven: their numbers taken, so the next state’s name is as in a full run
    skip: (k) => {
      n += k;
    },
    shot: async (state, said = () => null) => {
      n++;
      if (opts.only.length && !opts.only.some((o) => state.startsWith(o))) return;
      const name = shotName({ surface, n, state, size, quality, tag: opts.tag });
      const plateName = shotName({ surface, n, state, size, quality, tag: opts.tag, plate: true });
      mkdirSync(join(opts.out, surface), { recursive: true });
      await page.evaluate(() => window.__cu.hold());
      try {
        const before = await page.evaluate(() => window.__cu.drawn());
        await page.screenshot({ path: join(opts.out, name) });
        const rows = await page.evaluate(() => window.__cu.read());
        const says = await page.evaluate(said).catch((e) => ({ error: String(e?.message ?? e).slice(0, 120) }));
        const marks = await page.evaluate(() => window.__cu.sightMarks());
        await page.evaluate(() => window.__cu.plate());
        await page.screenshot({ path: join(opts.out, plateName) });
        await page.evaluate(() => window.__cu.unplate());
        const after = await page.evaluate(() => window.__cu.drawn());
        const count = census(rows, view);
        const roots = {};
        for (const r of rows) roots[r.root] = (roots[r.root] ?? 0) + 1;
        report.pictures.push({ surface, state, size, quality, picture: name, plate: plateName, held: before === after, frame: before, sightInPlate: marks, said: says, census: count, roots });
        // (the report written as it grows: a run stopped by a time limit keeps what it shot)
        writeFileSync(join(opts.out, 'combat-ui-shots.json'), JSON.stringify(report, null, 2));
        console.log(`${name}  cover ${(count.cover * 100).toFixed(1)}%  mid ${(count.coverMiddle * 100).toFixed(1)}%  panels ${count.panels}  words ${count.words}  sizes ${count.typeSizes.length}${before === after ? '' : '  (a frame was drawn between the picture and its plate)'}`);
      } finally {
        await page.evaluate(() => window.__cu.release());
      }
    },
    // the page’s clock held across pictures, and stepped by milliseconds (page.mjs’s step): the frames run are the
    // game’s own, each at its time, never the wall’s
    hold: () => page.evaluate(() => window.__cu.hold()),
    release: () => page.evaluate(() => window.__cu.release()),
    step: (ms, each) => page.evaluate(([ms, each]) => window.__cu.step(ms, each ? { each } : undefined), [ms, each ?? null]),
    // a strip: the clock held, `cause` run in the node (it acts on the page), then a picture at each named time after
    // it (ms, rising), `<state>-t<ms>`; one release at the end. → the held times the pictures were taken at
    strip: async (state, cause, times = STRIP, said = () => null) => {
      await page.evaluate(() => window.__cu.hold());
      const at = [];
      try {
        await cause();
        // (the strip’s 0 is the cause’s last frame: a cause may step frames until its moment comes)
        const t0 = await page.evaluate(() => performance.now());
        let was = 0;
        for (const t of times) {
          if (t > was) await page.evaluate(([ms]) => window.__cu.step(ms), [t - was]);
          was = t;
          at.push(Math.round((await page.evaluate(() => performance.now())) - t0));
          await ctx.shot(`${state}-t${String(t).padStart(3, '0')}`, said);
        }
      } finally {
        await page.evaluate(() => window.__cu.release());
      }
      return at;
    },
    absent: (state, why) => {
      if (opts.only.length && !opts.only.some((o) => state.startsWith(o))) return;
      report.absent.push({ surface, state, size, quality, why });
      console.log(`absent ${surface} ${state} ${size} ${quality}: ${why}`);
    },
  };
  try {
    await mod.run(ctx);
  } catch (e) {
    failed++;
    run.failed = String(e?.message ?? e).slice(0, 400);
    console.log(`FAIL ${surface} ${size} ${quality}: ${run.failed}`);
  } finally {
    await mod.close?.();
  }
  if (run.errors.length) console.log(`${surface} ${size}: page errors: ${run.errors.slice(0, 3).join(' | ')}`);
}

for (const surface of opts.surfaces)
  for (const quality of opts.quality)
    for (const size of opts.sizes) {
      await shootSurface(surface, size, quality);
      writeFileSync(join(opts.out, 'combat-ui-shots.json'), JSON.stringify(report, null, 2));
    }

// the sheets, a surface and size (and quality, when more than one), and each picture as a WebP under 1 MB
mkdirSync(join(opts.out, 'sheets'), { recursive: true });
const pct = (v) => `${(v * 100).toFixed(1)}%`;
for (const surface of opts.surfaces)
  for (const quality of opts.quality)
    for (const size of opts.sizes) {
      const these = report.pictures.filter((p) => p.surface === surface && p.size === size && p.quality === quality);
      if (!these.length) continue;
      const file = join(opts.out, 'sheets', `${surface}-${size}${opts.quality.length > 1 ? `-${quality}` : ''}${opts.tag ? `-${opts.tag}` : ''}.webp`);
      const tiles = these.map((p) => ({ picture: join(opts.out, p.picture), plate: join(opts.out, p.plate), label: `${p.picture.split('/')[1].split('-')[0]} ${p.state}`, note: `cover ${pct(p.census.cover)} · mid ${pct(p.census.coverMiddle)} · panels ${p.census.panels} · words ${p.census.words} · sizes ${p.census.typeSizes.length} · colours ${p.census.colours}` }));
      const made = await sheet(tiles, file, { cols: view(size).width < view(size).height ? 4 : 3 });
      console.log(`sheet ${file}: ${(made.bytes / 1e3).toFixed(0)} kB`);
      for (const p of these)
        for (const f of [p.picture, p.plate]) {
          const to = join(opts.out, 'webp', f.replace(/\.png$/, '.webp'));
          mkdirSync(dirname(to), { recursive: true });
          await webp(join(opts.out, f), to);
        }
    }
function view(size) {
  return sizeOf(size);
}
writeFileSync(join(opts.out, 'combat-ui-shots.json'), JSON.stringify(report, null, 2));
// the census as tables, a surface, size and quality each, and the absent states: what the evidence README takes
const md = [];
for (const surface of opts.surfaces)
  for (const quality of opts.quality)
    for (const size of opts.sizes) {
      const these = report.pictures.filter((p) => p.surface === surface && p.size === size && p.quality === quality);
      const gone = report.absent.filter((a) => a.surface === surface && a.size === size && a.quality === quality);
      if (!these.length && !gone.length) continue;
      md.push(`#### ${surface}, ${size}, ${quality}`, '', these.length ? tableOf(these) : 'No picture.', '');
      if (gone.length) md.push('Absent:', '', ...gone.map((a) => `- ${a.state}: ${a.why}`), '');
    }
writeFileSync(join(opts.out, 'census.md'), md.join('\n'));
console.log(`${report.pictures.length} pictures, ${report.absent.length} states absent, ${failed} runs failed`);
await server?.close();
process.exit(failed ? 1 : 0);
