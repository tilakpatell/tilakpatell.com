/* global window, document, location, performance */
// The built kit’s test bay on either renderer (scripts/built-kit-check.mjs
// shoots it): ?renderer=classic|nodes, the same bay (./built-kit-bay.js),
// the same lamps, the same cameras.
//   ?view=door|deck|shelf|wall|hall|high   &tier=low|mid|high|ultra   &w=&h=
//   ?off=mirror,cube,shade,bloom,grain  one or more of the kit’s parts left out, to see what each gives
// window.__BUILT__ = { ready, renderer, calls, triangles, textures, painted, ms: { paint, build, cubes } }
import { VIEWS } from './built-kit-bay.js';

const q = new URLSearchParams(location.search);
const opts = {
  canvas: document.getElementById('c'),
  width: Number(q.get('w') ?? 1280),
  height: Number(q.get('h') ?? 720),
  tier: q.get('tier') ?? 'high',
  view: VIEWS[q.get('view') ?? 'door'] ?? VIEWS.door,
  off: new Set((q.get('off') ?? '').split(',').filter(Boolean)),
  now: () => performance.now(),
};
const run = q.get('renderer') === 'nodes' ? import('./built-kit-nodes.js') : import('./built-kit-classic.js');
run
  .then((m) => m.start(opts))
  .then((info) => {
    window.__BUILT__ = { ready: true, ...info };
  })
  .catch((e) => {
    window.__BUILT__ = { ready: true, failed: String(e?.stack ?? e) };
    throw e;
  });
