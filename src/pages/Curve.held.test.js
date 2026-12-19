import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { heldProgress, jumpHides, setHeldProgress, setJumpCover } from '../components/hyperspace3d/timeline';
import { awayCovered, setAwayCover } from '../lib/arrival';
import LoadingVeil from '../components/worlds/LoadingVeil';

// The portal ride into the Curve holds in its vortex till the Curve has
// drawn (curve/ready.js); a long hold shows the Curve's loading as a thin
// line, as the galaxy's does (hyperspace3d/scene.js's progressLine), if the
// page hands it on. Read from the page's source, as its skin's test does.
describe('the Curve’s loading, on the held ride’s thin line', () => {
  const src = readFileSync(new URL('./Curve.jsx', import.meta.url), 'utf8');

  it('hands its progress on, and all of it once it is up', () => {
    expect(src).toMatch(/setHeldProgress\(status === 'on' \? 1 : progress\.value\)/);
  });

  it('says nothing more of it once it is gone', () => {
    expect(src).toMatch(/useEffect\(\(\) => \(\) => setHeldProgress\(null\), \[\]\)/);
    setHeldProgress(0.4);
    expect(heldProgress()).toBe(0.4);
    setHeldProgress(null);
    expect(heldProgress()).toBeNull();
  });
});

// Come in through a portal (the cockpit's flume down Rick's portal, or the
// crossing from the map), the portal is the loading: the Curve's card stays
// down under it and never fades out over the Curve as the portal opens; it
// comes up only where the portal lets go before the Curve has drawn, and on
// a visit straight to /curve, as ever.
describe('the Curve’s loading card, under a portal', () => {
  const src = readFileSync(new URL('./Curve.jsx', import.meta.url), 'utf8');
  const scene = readFileSync(new URL('../components/curve/scene.js', import.meta.url), 'utf8');
  afterEach(() => {
    setJumpCover('none');
    setAwayCover(false);
  });

  it('is down while either portal covers the page, and hears either change', () => {
    expect(src).toMatch(/const covering = \(\) => jumpHides\(\) \|\| awayCovered\(\);/);
    expect(src).toMatch(/onJumpCover\(fn\)/);
    expect(src).toMatch(/onAwayCover\(fn\)/);
    expect(src).toMatch(/useSyncExternalStore\(onCovering, covering, covering\)/);
    expect(src).toMatch(/<LoadingVeil className="universe-loading" shown=\{waiting && !covered\}/);
    // (the two covers as the page reads them)
    expect(jumpHides() || awayCovered()).toBe(false);
    setJumpCover('hides');
    expect(jumpHides()).toBe(true);
    setJumpCover('none');
    setAwayCover(true);
    expect(awayCovered()).toBe(true);
  });

  it('made under a portal, is never drawn at all, so there is nothing to fade out as it opens', () => {
    expect(renderToStaticMarkup(createElement(LoadingVeil, { shown: false, title: 'Through the portal, into the Curve' }))).toBe('');
    expect(renderToStaticMarkup(createElement(LoadingVeil, { shown: true, title: 'Through the portal, into the Curve' }))).toContain('Through the portal, into the Curve');
  });

  it('tells the portal it may open only once its first frame is drawn', () => {
    expect(src).toMatch(/else if \(e\.type === 'ready'\) markCurveReady\(true\);/);
    const drawn = scene.indexOf('post.render(size.w, size.h)');
    expect(drawn).toBeGreaterThan(-1);
    expect(drawn).toBeLessThan(scene.indexOf("emit({ type: 'ready' })"));
  });

  it('holds the crossing home as long as the map holds the crossing in', () => {
    expect(src).toMatch(/const HOME_HOLD = 20000;/);
    const universe = readFileSync(new URL('./Universe.jsx', import.meta.url), 'utf8');
    expect(universe).toMatch(/const CURVE_HOLD = 20000;/);
  });
});
