// What a seam costs the frame: the ride put at the start of a stage (so
// the one after it is built: its land a slice a frame, its scene, its
// shaders), then every frame over the next WAIT seconds timed, and a CPU
// profile of the main thread taken meanwhile, summed by what it ran in:
// the land's job (lands.js), the scene's build (a stage's index.js), the
// scatter's placing, the solid grid, three's node builder and the program
// links (`getProgramParameter`: a shader linked in the frame).
//
//   node lab/road/probe-hitch.mjs [stage ...]   (default weathertop; WAIT=s, 40)
//
// It prints, a stage a row: the frames over 100 ms and 250 ms, the worst,
// and the milliseconds in each bucket. Development only (a dev server up).
import { browser, open } from './common.mjs';

const stages = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const WAIT = Number(process.env.WAIT ?? 40) * 1000;
const BUCKETS = [
  ['links', /getProgramParameter|_completeCompile|compileShader|linkProgram/],
  ['node builds', /NodeBuilder|buildCode|build\b.*nodes|getForRender|_createNodeBuilderState|getNodeBuilderState/],
  ['scene builds', /\/stages\/[^/]+\/(index|props|[a-z]+)\.js/],
  ['land jobs', /\/road\/(terrain|ground|lands)\.js|lib\/land\//],
  ['scatter', /\/road\/scatter\.js|kitNodes/],
  ['solid grid', /\/road\/(scenes|solids)\.js/],
  ['textures', /texImage|texSubImage|_uploadTexture|generateMipmap/],
];

const b = await browser();
for (const id of stages.length ? stages : ['weathertop']) {
  const { ctx, page, errors } = await open(b, `/middle-earth/road?at=bree`);
  await page.waitForFunction(() => window.__ROAD__?.world, null, { timeout: 240000 });
  // (settled: the first stage's neighbours built and drawn once)
  await page.waitForTimeout(20000);
  await page.evaluate(() => {
    window.__ROAD__.world.setAuto(false);
    window.__F__ = [];
    let last = performance.now();
    const tick = (t) => {
      window.__F__.push(t - last);
      last = t;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
  await cdp.send('Profiler.start');
  await page.evaluate(async (id) => {
    const { sOf } = await import('/src/components/middleearth/road/line.js');
    const { STAGES } = await import('/src/components/middleearth/road/stages/index.js');
    window.__F__.length = 0;
    window.__ROAD__.world.set(sOf(STAGES, id, 0));
  }, id);
  await page.waitForTimeout(WAIT);
  const { profile } = await cdp.send('Profiler.stop');
  const frames = await page.evaluate(() => window.__F__.slice());
  // inclusive time by bucket: each sample counted once a bucket, for the first frame on its stack that matches
  const parent = new Map();
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  const sums = Object.fromEntries(BUCKETS.map(([k]) => [k, 0]));
  let total = 0;
  profile.samples.forEach((sid, i) => {
    const dt = (profile.timeDeltas[i] ?? 0) / 1000;
    const fn = byId.get(sid)?.callFrame;
    if (fn && fn.functionName !== '(idle)' && fn.functionName !== '(program)') total += dt;
    const hit = new Set();
    for (let n = sid; n != null; n = parent.get(n)) {
      const f = byId.get(n).callFrame;
      const sig = `${f.functionName} ${f.url}`;
      for (const [k, re] of BUCKETS) if (!hit.has(k) && re.test(sig)) hit.add(k);
    }
    for (const k of hit) sums[k] += dt;
  });
  const over = (ms) => frames.filter((f) => f > ms).length;
  const worst = Math.max(0, ...frames);
  console.log(`${id.padEnd(14)} frames ${String(frames.length).padStart(4)}  >100 ms ${String(over(100)).padStart(3)}  >250 ms ${String(over(250)).padStart(3)}  worst ${worst.toFixed(0).padStart(6)} ms  busy ${total.toFixed(0)} ms`);
  console.log('   ', Object.entries(sums).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(' · '));
  // each long run of the main thread (busy samples with no gap over 4 ms), over 100 ms, and what it ran
  if (process.env.RUNS) {
    let t = 0;
    let run = null;
    const runs = [];
    const close = () => {
      if (run && run.ms > 100) runs.push(run);
      run = null;
    };
    profile.samples.forEach((sid, i) => {
      const dt = (profile.timeDeltas[i] ?? 0) / 1000;
      t += dt;
      const fn = byId.get(sid)?.callFrame;
      const idle = !fn || fn.functionName === '(idle)';
      if (idle) {
        if (run && t - run.end > 4) close();
        return;
      }
      if (!run) run = { start: t, end: t, ms: 0, what: new Map() };
      run.end = t;
      run.ms += dt;
      // (the outermost frame of ours on the stack, else the outermost of three's)
      let label = null;
      for (let n = sid; n != null; n = parent.get(n)) {
        const f = byId.get(n).callFrame;
        if (/\/src\//.test(f.url)) label = `${f.functionName || '(anon)'} ${f.url.replace(/^.*\/src\//, '')}:${f.lineNumber}`;
      }
      label ??= fn.functionName || '(native)';
      run.what.set(label, (run.what.get(label) ?? 0) + dt);
    });
    close();
    for (const r of runs.sort((a, c) => c.ms - a.ms).slice(0, Number(process.env.RUNS))) {
      console.log(`    run ${r.ms.toFixed(0)} ms at ${r.start.toFixed(0)}:`, [...r.what].sort((a, c) => c[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(' | '));
    }
  }
  if (process.env.TOP) {
    const self = new Map();
    profile.samples.forEach((sid, i) => {
      const f = byId.get(sid).callFrame;
      const key = `${f.functionName || '(anon)'} ${f.url.replace(/^.*\/(src|node_modules)\//, '$1/')}:${f.lineNumber}`;
      self.set(key, (self.get(key) ?? 0) + (profile.timeDeltas[i] ?? 0) / 1000);
    });
    for (const [k, v] of [...self].sort((a, c) => c[1] - a[1]).slice(0, Number(process.env.TOP))) console.log('     ', v.toFixed(0).padStart(6), k);
  }
  if (errors.length) console.log('    errors', errors.slice(0, 3));
  await ctx.close();
}
await b.close();
