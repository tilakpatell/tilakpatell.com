/* global window, document, requestAnimationFrame, MutationObserver, CanvasRenderingContext2D */
// The hands scripts/combat-ui-cost.mjs puts in a page before its app loads: a small React devtools hook that counts
// commits and names the components that rendered, a MutationObserver on the HUD's roots, the radar's 2D calls
// timed, the scene's draw calls read each frame, and the ways the HUD is put away. Browser code, not pure: the
// arithmetic on what it collects is hud-cost.mjs's.

// What the fight's HUD is, on every page that flies one: the overlay's marks, the kit's cluster and the rows the
// flight sheet scales (flight.css's zoom list), the galaxy's war HUD, the gunner's seat, the Star Destroyer's tour.
export const HUD = [
  '.universe-hud',
  '.hud-cluster',
  '.hud-tools',
  '.universe-thumbs',
  '.universe-alt',
  '.universe-wanted',
  '.universe-siege',
  '.universe-prompt',
  '.universe-hint',
  '.universe-wayin',
  '.universe-jump',
  '.universe-hangar-btn',
  '.universe-cargo',
  '.universe-comms',
  '.universe-earn',
  '.universe-toprow',
  '.universe-online',
  '.galaxy-warhud',
  '.galaxy-jumpbtn',
  '.fc-home-touch',
  '.gunner-hud',
  '.imperial-hud',
  '.imperial-station',
  '.imperial-attacks',
].join(', ');
// the overlay's marks alone: the sight, the pick, the lead, the arrows, the warning
export const MARKS = '.universe-hud';

// the init script: every counter starts off, and records only while window.__hudCost.on is set
export function instrument() {
  const C = (window.__hudCost = {
    on: false,
    variant: 'hud',
    commits: [],
    muts: [],
    frames: 0,
    radar: { calls: 0, ms: 0 },
    radarFonts: [],
    radarDraws: [],
    frameNo: 0,
    frameIds: [],
    drew: false,
    endless: [],
    draws: [],
    sight: [],
    sightDraws: [],
    sightTris: [],
    tris: [],
    dt: [],
  });
  // React: the devtools hook React looks for as it loads. A commit's components are the fibers that did work.
  const names = (root) => {
    const out = [];
    const stack = [root.current];
    let seen = 0;
    while (stack.length && seen < 20000) {
      const f = stack.pop();
      seen++;
      if (f.flags & 1 && typeof f.type === 'function') out.push(f.type.displayName || f.type.name || 'anonymous');
      else if (f.flags & 1 && f.type && typeof f.type === 'object' && (f.type.render || f.type.type)) {
        const t = f.type.render || f.type.type;
        out.push(f.type.displayName || t.displayName || t.name || 'anonymous');
      }
      if (f.sibling) stack.push(f.sibling);
      if (f.child) stack.push(f.child);
    }
    return out;
  };
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true,
    isDisabled: false,
    renderers: new Map(),
    inject(r) {
      const id = this.renderers.size + 1;
      this.renderers.set(id, r);
      return id;
    },
    checkDCE() {},
    onScheduleFiberRoot() {},
    onCommitFiberUnmount() {},
    onPostCommitFiberRoot() {},
    onCommitFiberRoot(_id, root) {
      if (!C.on) return;
      C.commits.push({
        t: performance.now(),
        variant: C.variant,
        names: names(root),
      });
    },
  };
  // the radar's 2D calls, timed (the calls' own cost, not the time between them)
  const timed = [
    'clearRect',
    'fillRect',
    'strokeRect',
    'fill',
    'stroke',
    'arc',
    'beginPath',
    'moveTo',
    'lineTo',
    'closePath',
    'fillText',
    'drawImage',
    'save',
    'restore',
    'setTransform',
    'translate',
    'rotate',
    'scale',
  ];
  for (const k of timed) {
    const real = CanvasRenderingContext2D.prototype[k];
    if (typeof real !== 'function') continue;
    CanvasRenderingContext2D.prototype[k] = function (...a) {
      if (!C.on || !this.canvas.classList?.contains('fc-radar')) return real.apply(this, a);
      const t = performance.now();
      const r = real.apply(this, a);
      C.radar.ms += performance.now() - t;
      C.radar.calls++;
      C.drew = true;
      return r;
    };
  }
  // the radar's font, set inside its draw: counted (a canvas font is resolved against the page's style)
  const fontDesc = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'font');
  if (fontDesc?.set) {
    Object.defineProperty(CanvasRenderingContext2D.prototype, 'font', {
      configurable: true,
      get() {
        return fontDesc.get.call(this);
      },
      set(v) {
        if (C.on && this.canvas.classList?.contains('fc-radar')) C.radarFonts.push(C.variant);
        fontDesc.set.call(this, v);
      },
    });
  }
  // a label for an element: its tag and first class, so the writes group by what they are
  const label = (n) => {
    const e = n.nodeType === 1 ? n : n.parentElement;
    if (!e) return '?';
    const cls = typeof e.className === 'string' ? e.className.split(/\s+/).filter(Boolean)[0] : '';
    return `${e.tagName.toLowerCase()}${cls ? `.${cls}` : ''}`;
  };
  const text = (list) => [...list].map((n) => n.textContent).join('');
  C.watch = (sel) => {
    const mo = new MutationObserver((recs) => {
      if (!C.on) return;
      for (const r of recs) {
        const el = r.target.nodeType === 1 ? r.target : r.target.parentElement;
        if (!el?.closest?.(sel)) continue;
        if (r.type === 'attributes')
          C.muts.push({
            frame: C.frameNo,
            variant: C.variant,
            target: label(r.target),
            type: 'attributes',
            name: r.attributeName,
            old: r.oldValue,
            now: el.getAttribute(r.attributeName),
          });
        else if (r.type === 'characterData')
          C.muts.push({
            frame: C.frameNo,
            variant: C.variant,
            target: label(r.target),
            type: 'characterData',
            old: r.oldValue,
            now: r.target.data,
          });
        else
          C.muts.push({
            frame: C.frameNo,
            variant: C.variant,
            target: label(r.target),
            type: 'childList',
            old: text(r.removedNodes),
            now: text(r.addedNodes),
          });
      }
    });
    mo.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeOldValue: true,
      characterData: true,
      characterDataOldValue: true,
    });
    return mo;
  };
  // `n` of the page's own frames, recording the frame's time and the scene's draw calls and triangles at each
  C.frames = (n, renderer) =>
    new Promise((done) => {
      let left = n;
      let last = performance.now();
      const tick = (now) => {
        C.dt.push({ variant: C.variant, ms: now - last });
        // (the writes seen since the last frame belong to the frame just drawn; the next ones to the next)
        C.frameIds.push({ variant: C.variant, id: C.frameNo });
        C.frameNo++;
        if (C.drew) C.radarDraws.push(C.variant);
        C.drew = false;
        last = now;
        const info = renderer?.()?.info?.render;
        if (info) {
          C.draws.push({ variant: C.variant, n: info.calls });
          C.tris.push({ variant: C.variant, n: info.triangles });
        }
        // the sight layer's own share, counted from its meshes (a draw each that is shown, its index's triangles):
        // the scene's whole count moves with the fight more than the layer weighs
        if (C.sight.length) {
          let d = 0;
          let t = 0;
          for (const o of C.sight) {
            if (!o.visible || !o.parent) continue;
            d++;
            const g = o.geometry;
            const count = Math.min(g.index ? g.index.count : (g.attributes.position?.count ?? 0), g.drawRange?.count ?? Infinity);
            t += Math.floor(count / 3);
          }
          C.sightDraws.push({ variant: C.variant, n: d });
          C.sightTris.push({ variant: C.variant, n: t });
        }
        if (--left > 0) requestAnimationFrame(tick);
        else done();
      };
      requestAnimationFrame(tick);
    });
  // the HUD's animations that never end and are running now
  C.endlessNow = (sel) =>
    document.getAnimations().filter((a) => {
      const t = a.effect?.target;
      const el = t?.nodeType === 1 ? t : t?.parentElement;
      return a.playState === 'running' && a.effect?.getTiming?.().iterations === Infinity && el?.closest?.(sel);
    }).length;
  // the ways the HUD goes away: `none` everything, `marks` the overlay's marks alone, `sight` the scene's sight layer
  // alone, `hud` nothing (the HUD as it is)
  C.away = (variant, { all, marks, scene }) => {
    C.variant = variant;
    let s = document.getElementById('hud-cost-away');
    if (!s) {
      s = document.createElement('style');
      s.id = 'hud-cost-away';
      document.head.appendChild(s);
    }
    s.textContent = variant === 'none' ? `${all} { display: none !important; }` : variant === 'marks' ? `${marks} { display: none !important; }` : '';
    const off = variant === 'none' || variant === 'sight';
    const found = [];
    scene?.()?.traverse?.((o) => {
      if (!/^sight-/.test(o.name ?? '')) return;
      found.push(o);
      if (off && !o.__hudCostOff) {
        o.__hudCostWas = o.visible;
        o.__hudCostOff = true;
        Object.defineProperty(o, 'visible', {
          configurable: true,
          get: () => false,
          set: (v) => {
            o.__hudCostWas = v;
          },
        });
      } else if (!off && o.__hudCostOff) {
        delete o.visible;
        o.visible = o.__hudCostWas;
        o.__hudCostOff = false;
      }
    });
    if (found.length) C.sight = found;
  };
}
