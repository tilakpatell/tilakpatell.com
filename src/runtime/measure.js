// The measure the owner runs on his own machines: with ?measure in the
// address (before or after the #), each world on the runtime prints what it
// is drawn at and what its frames cost, in a block on the page (click it to
// copy) and in the console. The cloud containers these changes are made in
// have no graphics chip, so this is where a frame time comes from.
//
//   https://tilakpatell.com/?measure#/universe     the universe map; fly down
//   to a planet and the flight prints its own block
//
// A block is a window of MEASURE.seconds of frames, begun MEASURE.after ms
// into a world (its arrival is not its pace), and written again each window
// while the world is up. It says: the world, the level in force and Auto's,
// the chip as the browser names it with its score and grade, the renderer,
// the screen and the drawing buffer, the ratio and the scale inside the
// chain, the pace's level, the frame time (p50, p95, the worst, pauses over
// 250 ms left out), the draw calls and triangles of a whole frame (the
// renderer's counts summed over every pass while measuring: its autoReset
// is off for that long, and put back), and the runs lib/headroom has kept
// for this chip against its line.
//
// The stats and the block's text are pure and tested; the block on the page
// is plain DOM, made only when asked for.
//
// MEASURE
// wantsMeasure(search, hash) → boolean
// percentile(sorted, p) → the value at that share
// summarise(gaps) → { frames, slow, p50, p95, worst, fps }
// lines(facts) → the block's lines
// createMeasure({ facts, counts, now, onBlock, m }) → { frame(t, { world, ok }) }
// showOn(doc) → (id, text) => void   (the block on the page)

export const MEASURE = Object.freeze({ seconds: 20, after: 8000, pause: 250 });

export const wantsMeasure = (search = '', hash = '') => /[?&]measure\b/.test(`${search}&${String(hash).split('?')[1] ? `?${String(hash).split('?')[1]}` : ''}`);

export function percentile(sorted, p) {
  if (!sorted.length) return null;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return sorted[i];
}

export function summarise(gaps, m = MEASURE) {
  const kept = gaps.filter((g) => Number.isFinite(g) && g > 0 && g <= m.pause).sort((a, b) => a - b);
  // (frames slower than a pause: a tab in the background, or a chip, software
  // WebGL among them, that cannot draw four a second)
  const slow = gaps.filter((g) => Number.isFinite(g) && g > m.pause).length;
  if (!kept.length) return { frames: 0, slow, p50: null, p95: null, worst: null, fps: null };
  const p50 = percentile(kept, 0.5);
  return { frames: kept.length, slow, p50, p95: percentile(kept, 0.95), worst: kept.at(-1), fps: 1000 / p50 };
}

const mid = (xs) => {
  const s = xs.filter(Number.isFinite).sort((a, b) => a - b);
  return s.length ? s[s.length >> 1] : null;
};
const top = (xs) => xs.filter(Number.isFinite).reduce((a, b) => Math.max(a, b), 0);
const ms = (v) => (v == null ? '–' : `${v.toFixed(1)} ms`);
const count = (n) => (n == null ? '–' : n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : String(Math.round(n)));

export function lines(f = {}) {
  const t = f.time ?? {};
  const px = f.buffer ? `${f.buffer.w} × ${f.buffer.h}` : '–';
  const css = f.css ? `${f.css.w} × ${f.css.h} at ${f.dpr ?? '–'}×` : '–';
  const runs = (f.runs ?? []).map((r) => `${r.world} ${r.ms}`).join(', ');
  return [
    `world        ${f.world ?? '–'}`,
    `level        ${f.level ?? '–'} (${f.mode === 'auto' ? `Auto; Auto picks ${f.auto ?? '–'}` : `picked; Auto would pick ${f.auto ?? '–'}`})${f.sharp ? ', holds sharp' : ''}`,
    `chip         ${f.chip || 'not named by this browser'} (score ${f.score ?? 'none'}, grade ${f.grade ?? 'none'})`,
    `renderer     ${f.backend ?? '–'}${f.tier ? `, tier ${f.tier}` : ''}`,
    `screen       ${css}`,
    `drawn        ${px} (ratio ${f.ratio != null ? f.ratio.toFixed(2) : '–'}, inside the chain × ${f.internal != null ? f.internal.toFixed(2) : '–'}, pace level ${f.pace ?? '–'})`,
    // (a world that draws its sharpness itself, module.js's `canvas: 'screen'`:
    // what its finish is asked to draw the scene at, over that canvas)
    ...(f.inner ? [`scene        ${f.inner.w} × ${f.inner.h} inside its finish (asked for at ${f.inner.ratio.toFixed(2)})`] : []),
    `frame        p50 ${ms(t.p50)}, p95 ${ms(t.p95)}, worst ${ms(t.worst)} over ${t.frames ?? 0} frames${t.fps ? ` (${t.fps.toFixed(0)} a second at the middle)` : ''}${t.slow ? `; ${t.slow} over 250 ms left out` : ''}`,
    `draw calls   ${count(f.calls?.mid)} a frame (most ${count(f.calls?.top)})`,
    `triangles    ${count(f.triangles?.mid)} a frame (most ${count(f.triangles?.top)})`,
    `headroom     ${runs || 'no runs kept'}${f.line != null ? ` (line ${f.line.toFixed(1)} ms${f.room ? ', raised' : ''})` : ''}`,
    `browser      ${f.ua ?? '–'}`,
  ];
}

// One block a window, a world at a time. `facts(world)` gives everything but
// the time and the counts; `counts()` reads and clears the renderer's counts
// for the frame just drawn (null where there is no renderer).
export function createMeasure({ facts, counts = () => null, onBlock, m = MEASURE } = {}) {
  let world = null;
  let since = 0;
  let began = null;
  let last = null;
  let gaps = [];
  let calls = [];
  let tris = [];
  const fresh = (t) => {
    began = t;
    last = t;
    gaps = [];
    calls = [];
    tris = [];
    counts();
  };
  return {
    frame(t, { world: id = null, ok = true } = {}) {
      if (!ok || !id) {
        world = null;
        return;
      }
      if (id !== world) {
        world = id;
        since = t;
        began = null;
      }
      if (t - since < m.after) return;
      if (began === null) return fresh(t);
      gaps.push(t - last);
      last = t;
      const c = counts();
      if (c) {
        calls.push(c.calls);
        tris.push(c.triangles);
      }
      if (t - began < m.seconds * 1000) return;
      const block = lines({ ...facts(id), world: id, time: summarise(gaps, m), calls: { mid: mid(calls), top: top(calls) }, triangles: { mid: mid(tris), top: top(tris) } });
      onBlock?.(id, block.join('\n'));
      fresh(t);
    },
  };
}

// The block on the page: one <pre> a world, newest text in place, a click
// copies them all.
export function showOn(doc) {
  let box = null;
  const blocks = new Map();
  return (id, text) => {
    blocks.set(id, text);
    const all = [...blocks.values()].join('\n\n');
    if (!box) {
      box = doc.createElement('pre');
      box.id = 'tp-measure';
      box.title = 'Click to copy';
      Object.assign(box.style, { position: 'fixed', left: '8px', bottom: '8px', zIndex: 2147483647, margin: 0, padding: '8px 10px', maxWidth: 'calc(100vw - 16px)', maxHeight: '60vh', overflow: 'auto', font: '11px/1.35 ui-monospace, Menlo, Consolas, monospace', color: '#e8f0ea', background: 'rgba(8, 12, 10, 0.86)', border: '1px solid rgba(255, 255, 255, 0.18)', borderRadius: '6px', whiteSpace: 'pre', cursor: 'copy' });
      box.addEventListener('click', () => doc.defaultView?.navigator?.clipboard?.writeText(box.textContent ?? '').catch(() => {}));
      doc.body.appendChild(box);
    }
    box.textContent = all;
    console.log(`[measure]\n${text}`);
  };
}
