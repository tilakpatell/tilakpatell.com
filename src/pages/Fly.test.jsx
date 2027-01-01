import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expanseRow, flightRoute } from '../components/expanse/flight/planets';
import Fly from './Fly';

// what the page hands the world and the HUD, kept to look at
// (`status` is the world's, as the runtime says it; `meant`, useWorld's: 3D on, and nothing failed or lost)
const seen = vi.hoisted(() => ({ props: [], maps: [], status: 'loading', three: true }));
vi.mock('../runtime', () => ({
  WorldHost: ({ children }) => <div className="world-host">{children}</div>,
  useWorld: (module, { props }) => {
    seen.props.push(props);
    return { host: null, status: seen.status, meant: seen.three && !['failed', 'slow', 'lost'].includes(seen.status), rt: { current: null } };
  },
}));
vi.mock('../components/expanse/flight/FlightHud', () => ({
  default: ({ map }) => {
    seen.maps.push(map);
    return null;
  },
}));
vi.mock('../components/universe/online/useOnline', () => ({ useOnline: () => null, useInWorld: () => {} }));
// (the landed world's harvest: the wallet and the market it reads aren't this test's)
vi.mock('../components/universe/places/useGroundHarvest', () => ({ useGroundHarvest: () => ({ can: false, reap: () => null }) }));
// (there's no window in Node; the hooks the page asks, kept to look at)
const hooks = vi.hoisted(() => ({ useMediaQuery: vi.fn(() => false), useReducedMotion: vi.fn(() => false) }));
vi.mock('../lib/hooks', () => ({ useDocumentTitle: () => {}, ...hooks }));
// (the site's 404 wants the site's providers round it)
vi.mock('../components/NotFoundView', () => ({ default: () => <p>Not found</p> }));
// (the menu every world has: its own tests are universe/menu's)
vi.mock('../components/universe/shared/menu', () => ({ WorldMenu: () => null, useWorldMenu: () => ({ open: false, escape: () => false, openMenu: () => {}, closeMenu: () => {} }) }));

const ID = 'e:1,0:2:4';
const SEARCH = '?at=12,-40,90';

function render(entry) {
  seen.props.length = 0;
  seen.maps.length = 0;
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/fly" element={<Fly />} />
        <Route path="/fly/:planet" element={<Fly />} />
      </Routes>
    </MemoryRouter>,
  );
}

const coverOf = (html) => /<div class="fly-cover"[^>]*>/.exec(html)?.[0] ?? null;

describe('the planet flight’s page', () => {
  it.each(['hover', 'setdown'])('keeps %s when the flight loads on its own page', (capital) => {
    render({ pathname: `/fly/${ID}`, search: SEARCH, state: { from: 'universe', arrival: 'smooth', capital } });
    expect(seen.props[0]).toMatchObject({ arrival: 'smooth', capital });
  });

  it('gives the module and the map one spec', () => {
    const row = expanseRow(ID);
    const html = render({ pathname: `/fly/${ID}`, search: SEARCH, state: { from: 'universe', row, cover: '#ffffff' } });
    const route = flightRoute(ID, { search: SEARCH });
    const [props] = seen.props;
    const [map] = seen.maps;
    expect(props.spec).toBe(map.spec);
    expect(props.spec.pois.length).toBeGreaterThan(0);
    expect(props.spec.pois[0].at).toEqual(route.spec.pois[0].at);
    expect(props.landing.start).toEqual(route.landing.start);
    expect(props.landing.chart).toBe(route.landing.chart);
    expect(props.from).toBe('universe');
    const cover = coverOf(html);
    expect(cover).toContain('data-on=""');
    expect(cover).toContain('background:#ffffff');
  });

  it('puts no loading card over a way down from the universe: the cloud falls by, and says where to a screen reader', () => {
    const entry = { pathname: `/fly/${ID}`, search: SEARCH, state: { from: 'universe', row: expanseRow(ID), cover: '#ffffff' } };
    const html = render(entry);
    expect(html).not.toContain('loading-veil');
    expect(html).toContain('way-wisps');
    expect(html).toMatch(/<p class="fly-down" role="status">Coming down over [^<]+<\/p>/);
    // (with less motion the cloud stands still: no wisps)
    hooks.useReducedMotion.mockReturnValueOnce(true);
    expect(render(entry)).not.toContain('way-wisps');
    // (a world the universe made behind its dive is on as the page comes: nothing is waited under)
    seen.status = 'on';
    try {
      const on = render(entry);
      expect(coverOf(on)).not.toContain('data-on');
      expect(on).not.toContain('fly-down');
      expect(on).not.toContain('loading-veil');
      expect(on).not.toContain('way-wisps');
    } finally {
      seen.status = 'loading';
    }
    // (any other way in keeps the veil every world waits under)
    expect(render({ pathname: '/fly/hoth' })).toContain('loading-veil');
  });

  it('offers a retry or return to orbit on failure and clears the cloud', () => {
    seen.status = 'failed';
    try {
      const failed = render({ pathname: '/fly/hoth', state: { from: 'universe' } });
      expect(coverOf(failed)).not.toContain('data-on');
      expect(failed).toContain('role="alert"');
      expect(failed).toContain('Try again');
      expect(failed).toContain('Universe map');
      expect(failed).not.toContain('loading-veil');
    } finally {
      seen.status = 'loading';
    }
  });

  it('covers only a flight from the universe while it loads', () => {
    const html = render({ pathname: '/fly/hoth' });
    const [props] = seen.props;
    expect(props.spec.id).toBe('hoth');
    expect(props.landing).toBeNull();
    expect(props.from).toBeNull();
    const cover = coverOf(html);
    expect(cover).not.toBeNull();
    expect(cover).not.toContain('data-on');
    // (the loading line still says where you're coming down)
    expect(html).toContain('Coming down over Hoth');
  });

  it('lifts the cover off a world that won’t come, so the page under it shows', () => {
    const entry = { pathname: `/fly/${ID}`, search: SEARCH, state: { from: 'universe', row: expanseRow(ID), cover: '#ffffff' } };
    const on = (status, three = true) => {
      seen.status = status;
      seen.three = three;
      try {
        return coverOf(render(entry)).includes('data-on');
      } finally {
        seen.status = 'loading';
        seen.three = true;
      }
    };
    for (const status of ['idle', 'loading', 'ready']) expect(on(status), status).toBe(true);
    for (const status of ['on', 'failed', 'slow', 'lost']) expect(on(status), status).toBe(false);
    // (nor with 3D off: nothing is coming)
    expect(on('idle', false)).toBe(false);
  });

  it('flies Hoth from the bare route, and is the 404 for nowhere', () => {
    render({ pathname: '/fly' });
    expect(seen.props[0].spec.id).toBe('hoth');
    const html = render({ pathname: '/fly/nowhere', search: SEARCH });
    expect(seen.props).toHaveLength(0);
    expect(html).toBe('<p>Not found</p>');
  });

  it('calms its way out by the site’s own motion setting as well as the system’s', () => {
    hooks.useReducedMotion.mockClear();
    hooks.useMediaQuery.mockClear();
    render({ pathname: `/fly/${ID}`, search: SEARCH, state: { from: 'universe', row: expanseRow(ID) } });
    // (useReducedMotion reads both: html[data-motion='reduced'] and prefers-reduced-motion)
    expect(hooks.useReducedMotion).toHaveBeenCalled();
    expect(hooks.useMediaQuery).not.toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
  });

  it('never throws on a link of junk, or a state of another shape', () => {
    for (const entry of [
      { pathname: `/fly/${ID}`, search: '?at=120,0,0' },
      { pathname: `/fly/${ID}`, search: '?at=%zz' },
      { pathname: `/fly/${ID}`, search: SEARCH, state: 'junk' },
      { pathname: `/fly/${ID}`, search: SEARCH, state: { row: { id: ID, seed: {} } } },
      { pathname: '/fly/e:2,-3,1:0:0', search: SEARCH, state: { row: expanseRow(ID) } },
      { pathname: '/fly/hoth', search: SEARCH },
    ]) {
      expect(() => render(entry), JSON.stringify(entry)).not.toThrow();
    }
    // (a cover that isn't a colour is the sky's)
    const html = render({ pathname: `/fly/${ID}`, search: SEARCH, state: { from: 'universe', cover: 'url(https://example.com/x.png)' } });
    expect(coverOf(html)).not.toContain('url(');
    expect(coverOf(html)).toContain(`background:${seen.props[0].spec.palette.skyHigh}`);
    expect(coverOf(html)).toContain('data-on=""');
  });
});
