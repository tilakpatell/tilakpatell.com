/* global window, document, getComputedStyle, innerWidth, innerHeight */
// What scripts/combat-ui-shots.mjs puts in the page: the reader that writes a row for every element a player could
// see over the picture (the rows scripts/lib/hud-census.mjs counts), the hold that keeps the scene from drawing a
// frame between a picture and its plate, and the one style that hides the HUD’s page for the plate.
//
//   install(opts?)  run in the page (page.evaluate(install, { roots })): puts window.__cu = { read, hold, release,
//              plate, unplate, drawn, sightMarks, roots }. `roots`: more selectors of HUD roots, added to ROOTS (the
//              fights’ own) and tried first; a row says which root it hangs from. Roots only name rows: every element
//              over the picture is read whatever its root, so a surface with roots of its own (a station’s, a world’s)
//              counts the same way and passes its roots to name them.
//     read()        → rows, one an element (with role, hit, parent, borderRadius and borderStyle: hud-census.mjs): every element in the page but the scene’s canvas and the boxes that
//                     hold it, whatever root it hangs from (each row says which: `root`, the nearest known HUD root,
//                     else the nearest element with a class), svg as one row (its words with it)
//     hold()        stops the page’s frames: requestAnimationFrame queues its callbacks until release(), so the
//                     scene, the HUD’s writers and the sight drawn in the picture all stand still; the canvas keeps
//                     its last frame (the dev server’s renderer keeps its drawing buffer under __tpKeepFrames)
//     release()     lets the queued frames run (holds nest: the frames run at the last release)
//     step(ms, { each })  the held clock moved on by ms, a frame every `each` ms (1000/60), each frame run with its
//                   time; performance.now() reads the held time, the HUD’s CSS animations are paused and moved with it,
//                   so a strip of pictures at named times after a cause is the game’s own frames, never the wall’s.
//                   Timers (setTimeout) still run on the wall’s time: a state that waits on one is not stepped
//     plate()       hides every element but the canvas and the boxes that hold it, by one injected style; unplate()
//                   takes it out
//     sightMarks()  the marks the flight sight draws in the scene itself (runtime/hud/flight/sightLayer.js’s named
//                   meshes) that are showing: there is no dev hook that turns them off, so they stay in a plate, and
//                   the report says which were there
//
// Nothing here changes the site: the style is taken out after the plate, and the frames run again.

export function install(opts = {}) {
  const ROOTS = [...(opts?.roots ?? []), '.universe-hud', '.hud-cluster', '.universe-thumbs', '.universe-alt', '.universe-wanted', '.universe-toprow', '.universe-comms', '.universe-cargo', '.gunner-hud', '.hud', '.galaxy-war', '.galaxy-hud', '.universe-pause', '.universe-panel', '.universe-guide'];
  const alpha = (css) => {
    if (!css || css === 'transparent' || css === 'none') return 0;
    const m = /rgba?\([^)]*?[,/ ]\s*([\d.]+%?)\s*\)$/.exec(css);
    const parts = /rgba?\(([^)]*)\)/.exec(css)?.[1].split(/[ ,/]+/).filter(Boolean);
    if (parts && parts.length === 3) return 1;
    if (m) return m[1].endsWith('%') ? Number(m[1].slice(0, -1)) / 100 : Number(m[1]);
    return 1;
  };
  const isScene = (el) => el.tagName === 'CANVAS' && el.width * el.height >= innerWidth * innerHeight * 0.25;
  const scenes = () => [...document.querySelectorAll('canvas')].filter(isScene);
  const holdsScene = (el) => scenes().some((c) => el !== c && el.contains(c));
  const ownText = (el) =>
    [...el.childNodes]
      .filter((n) => n.nodeType === 3)
      .map((n) => n.textContent)
      .join(' ');
  const rootOf = (el) => {
    for (const r of ROOTS) {
      const hit = el.closest(r);
      if (hit) return r;
    }
    let e = el;
    while (e && e !== document.body && !(typeof e.className === 'string' && e.className.trim())) e = e.parentElement;
    return e && e !== document.body ? `.${String(e.className).trim().split(/\s+/)[0]}` : 'body';
  };
  const glassUnder = (el) => {
    for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
      if (holdsScene(e)) return false;
      const s = getComputedStyle(e);
      if (alpha(s.backgroundColor) > 0.05 || (s.backdropFilter && s.backdropFilter !== 'none') || (s.backgroundImage && s.backgroundImage !== 'none')) return true;
    }
    return false;
  };
  const opacityOf = (el) => {
    let o = 1;
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
    return o;
  };
  // the box a press reaches: a pad drawn as an absolute ::after past the element (index.css’s .hit-pad), else null
  const hitOfEl = (el, r) => {
    const a = getComputedStyle(el, '::after');
    if (!a.content || a.content === 'none' || a.position !== 'absolute') return null;
    const px = (v) => (v && v !== 'auto' ? parseFloat(v) || 0 : 0);
    const [t, ri, b, l] = [a.top, a.right, a.bottom, a.left].map(px);
    if (t >= 0 && ri >= 0 && b >= 0 && l >= 0) return null;
    const x = Math.min(r.left, r.left + l);
    const y = Math.min(r.top, r.top + t);
    return { x, y, w: Math.max(r.right, r.right - ri) - x, h: Math.max(r.bottom, r.bottom - b) - y };
  };
  const read = () => {
    const sceneSet = new Set(scenes());
    const rows = [];
    const index = new Map(); // (an element’s row, for its children’s `parent`)
    for (const el of document.body.querySelectorAll('*')) {
      if (sceneSet.has(el) || holdsScene(el)) continue;
      if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue; // (an svg is one row)
      if (['SCRIPT', 'STYLE', 'LINK', 'META', 'TEMPLATE', 'NOSCRIPT'].includes(el.tagName)) continue;
      const s = getComputedStyle(el);
      if (s.display === 'none') continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0 || r.right <= 0 || r.bottom <= 0 || r.left >= innerWidth || r.top >= innerHeight) continue;
      const tag = el.tagName.toLowerCase();
      const cls = typeof el.className === 'string' ? el.className : (el.getAttribute('class') ?? '');
      const svg = tag === 'svg';
      const bw = Math.max(parseFloat(s.borderTopWidth) || 0, parseFloat(s.borderRightWidth) || 0, parseFloat(s.borderBottomWidth) || 0, parseFloat(s.borderLeftWidth) || 0);
      const bc = [s.borderTopColor, s.borderRightColor, s.borderBottomColor, s.borderLeftColor].find((c, i) => (parseFloat([s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth][i]) || 0) > 0) ?? s.borderTopColor;
      const anim = el
        .getAnimations()
        .filter((a) => (a.playState === 'running' || paused.has(a)) && !(a.effect?.getComputedTiming?.().iterations === 1 && a.effect.getComputedTiming().progress === null))
        .map((a) => a.animationName ?? a.transitionProperty ?? 'animation');
      let parent = null;
      for (let p = el.parentElement; p && parent == null; p = p.parentElement) parent = index.get(p) ?? null;
      index.set(el, rows.length);
      rows.push({
        tag,
        role: el.getAttribute('role') ?? null,
        hit: hitOfEl(el, r),
        parent,
        borderRadius: s.borderRadius,
        borderStyle: s.borderTopStyle === s.borderRightStyle && s.borderTopStyle === s.borderBottomStyle && s.borderTopStyle === s.borderLeftStyle ? s.borderTopStyle : [s.borderTopStyle, s.borderRightStyle, s.borderBottomStyle, s.borderLeftStyle].join(' '),
        cls: cls.slice(0, 80),
        root: rootOf(el),
        box: { x: r.left, y: r.top, w: r.width, h: r.height },
        text: svg ? [...el.querySelectorAll('text')].map((t) => t.textContent).join(' ') : ownText(el),
        font: { family: s.fontFamily, size: parseFloat(s.fontSize), weight: Number(s.fontWeight) || 400 },
        color: svg ? s.stroke !== 'none' ? s.color : s.fill : s.color,
        bg: s.backgroundImage && s.backgroundImage !== 'none' && alpha(s.backgroundColor) <= 0.05 ? 'rgba(128, 128, 128, 0.5)' : s.backgroundColor,
        border: { width: bw, color: bc },
        opacity: opacityOf(el),
        visibility: s.visibility,
        display: s.display,
        glass: glassUnder(el) || (s.backdropFilter && s.backdropFilter !== 'none'),
        textShadow: Boolean(s.textShadow && s.textShadow !== 'none'),
        filter: (s.filter && s.filter !== 'none') || (s.backdropFilter && s.backdropFilter !== 'none'),
        mask: (s.maskImage && s.maskImage !== 'none') || (s.webkitMaskImage && s.webkitMaskImage !== 'none'),
        shadow: Boolean(s.boxShadow && s.boxShadow !== 'none'),
        anim,
        kbd: tag === 'kbd' || /(^|\s)(kbd|hud-cap|[\w-]*-key|[\w-]*-cap)(\s|$)/.test(cls),
        icon: svg || tag === 'img' || /(^|\s)[\w-]*icon[\w-]*(\s|$)/.test(cls),
        canvas: tag === 'canvas',
      });
    }
    return rows;
  };

  // the frames held: requestAnimationFrame’s callbacks queued until release(). Holds nest (a strip holds across its
  // pictures, and each picture’s own hold and release sit inside it), and while held the page’s clock is held too:
  // performance.now() reads the held time, which only step() moves.
  const real = window.requestAnimationFrame.bind(window);
  const perf = window.performance;
  const realNow = perf.now.bind(perf);
  let off = 0; // ms the page’s clock is ahead of the wall’s, after a step: kept, so its time never runs back
  let queue = null;
  let depth = 0;
  let vt = null; // the held time
  const paused = new Set(); // the CSS animations step() paused, to move them with the clock
  perf.now = () => (vt ?? realNow() + off);
  window.requestAnimationFrame = (cb) => {
    if (!queue) return real((ts) => cb(ts + off));
    queue.push(cb);
    return -queue.length;
  };
  const hold = () => {
    depth++;
    queue ??= [];
    vt ??= realNow() + off;
  };
  const release = () => {
    depth = Math.max(0, depth - 1);
    if (depth) return;
    off = Math.max(off, vt - realNow());
    vt = null;
    for (const a of paused) if (a.playState === 'paused') a.play();
    paused.clear();
    const q = queue ?? [];
    queue = null;
    for (const cb of q) real((ts) => cb(ts + off));
  };
  // the clock moved on by `ms`, a frame every `each` ms (the last one shorter), each frame the callbacks queued before
  // it, run with its time; the page’s CSS animations paused and moved with it. Holds first if not held, and stays held
  // (a strip releases once at its end). → { frames, t }: the frames run and the held time.
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const step = async (ms, { each = 1000 / 60 } = {}) => {
    if (!depth) hold();
    let left = ms;
    let frames = 0;
    while (left > 1e-6) {
      const d = Math.min(each, left);
      left -= d;
      vt += d;
      // (a map that draws on demand is asked for its frame, as frames() asks: it queues the runtime’s callback)
      window.__universe?.().frames?.(1);
      const q = queue;
      queue = [];
      for (const cb of q) cb(vt);
      frames++;
      await tick();
      // (only those on the document's clock: a scroll-driven one has no time to move)
      for (const a of document.getAnimations()) {
        if (a.playState === 'running' && a.timeline === document.timeline) {
          a.pause();
          paused.add(a);
        }
      }
      for (const a of paused) if (a.playState === 'paused') a.currentTime = (Number(a.currentTime) || 0) + d;
    }
    return { frames, t: vt };
  };

  const STYLE = 'cu-plate';
  const plate = () => {
    if (document.getElementById(STYLE)) return;
    // (the scene’s canvas marked, so a HUD’s own canvas, the radar’s, is hidden with the rest)
    for (const c of scenes()) c.setAttribute('data-cu-scene', '');
    const st = document.createElement('style');
    st.id = STYLE;
    // every element but the scene’s canvas and the boxes that hold it (and their own paint behind the canvas)
    st.textContent = 'body *:not([data-cu-scene]):not(:has([data-cu-scene])) { visibility: hidden !important; }';
    document.head.appendChild(st);
  };
  const unplate = () => document.getElementById(STYLE)?.remove();

  // the frames drawn so far, by whichever map is up (to show the plate’s frame is the picture’s)
  const drawn = () => window.__universe?.().drawnFrames ?? window.__galaxyDebug?.state?.frame ?? null;
  const sightMarks = () => {
    const scene = window.__universeDebug?.scene ?? window.__galaxyDebug?.scene;
    if (!scene?.traverse) return null;
    const on = [];
    scene.traverse((o) => {
      if (!/^sight-/.test(o.name ?? '')) return;
      let v = o.visible;
      for (let p = o.parent; v && p; p = p.parent) v = p.visible;
      if (v) on.push(o.name);
    });
    return on;
  };
  window.__cu = { read, hold, release, step, plate, unplate, drawn, sightMarks, roots: ROOTS, held: () => depth };
}
