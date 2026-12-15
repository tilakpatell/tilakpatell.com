import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import NavMap from './NavMap';
import { FAMILIES } from '../../lib/space/families';
import { destinationById, parkFor } from './nav';

// The nav map drawn as React draws it first, with no DOM (renderToStaticMarkup: no effect runs), its portal to the
// page's body drawn in place (online/PartyHost.test.jsx's way)
vi.mock('react-dom', async (load) => ({ ...(await load()), createPortal: (children) => children }));
vi.stubGlobal('document', { body: {} });
const draw = (now) => renderToStaticMarkup(<NavMap where={() => now} drive="hyper" onDrive={() => {}} onTravel={() => {}} onClose={() => {}} />);
// (an element's markup by its class, the first tag that has it, to its own closing tag)
function part(html, cls) {
  const at = html.search(new RegExp(`<(\\w+)[^>]*class="[^"]*\\b${cls}\\b`));
  if (at < 0) return null;
  const tag = /^<(\w+)/.exec(html.slice(at))[1];
  const re = new RegExp(`<${tag}\\b|</${tag}>`, 'g');
  re.lastIndex = at;
  for (let depth = 0, m; (m = re.exec(html)); ) {
    depth += m[0].startsWith('</') ? -1 : 1;
    if (depth === 0) return html.slice(at, re.lastIndex);
  }
  return null;
}

describe('the nav map’s side panel', () => {
  // (lane 4c's Home, merged with main: main's phone chart leaves the side panel 95 px at 360 x 640, and lane 6b's
  // check holds the ship's whole status in it. With Home in the status it was 109 px, its last line below the panel)
  it('gives Home a row of its own under the ship’s status, not in it', () => {
    const html = draw({ ship: { x: 360000, y: 0, z: 0, heading: 0, speed: 0 } });
    const side = part(html, 'navmap-side');
    const status = part(html, 'navmap-status');
    expect(part(side, 'navmap-home')).toContain('navmap-home');
    expect(status).toContain('Your ship');
    expect(status).not.toContain('navmap-home');
    expect(side.indexOf('navmap-home')).toBeGreaterThan(side.indexOf('navmap-status'));
  });
  it('opens the Solar System at home with the planets in orbital order and the station view a button away', () => {
    const html = draw({ ship: { x: 1000, y: 100, z: 0, heading: 0, speed: 0 } });
    const views = part(html, 'navmap-views');
    expect(views).toContain('aria-pressed="true">Solar System');
    expect(views).toContain('aria-pressed="false">Earth stations');
    const list = part(html, 'navmap-list');
    const names = [...list.matchAll(/class="navmap-list-name">([^<]+)/g)].map((m) => m[1]);
    expect(names.slice(0, 10)).toEqual(['Sun', 'Mercury', 'Venus', 'Earth', 'The Moon', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune']);
  });
  it('recognises the viewing distance at solar destinations as arrival', () => {
    for (const id of ['sun', 'moon', 'saturn']) {
      const park = parkFor(id, [0, 0]);
      const html = draw({ ship: { ...park, speed: 0 } });
      expect(part(html, 'navmap-where')).toContain('At ' + destinationById(id).name);
    }
  });
  it('offers no Home with no ship', () => {
    const html = draw({ ship: null });
    expect(part(html, 'navmap-status')).toContain('No ship');
    expect(part(html, 'navmap-views')).toContain('aria-pressed="true">Solar System');
    expect(html).not.toContain('navmap-home');
  });
});

describe('the nav map as an instrument', () => {
  const ship = { x: 360000, y: 0, z: 0, heading: 0, speed: 0 };
  it('shows the same orbits from each custom world, its sun and a remote sibling awaiting its sector', () => {
    globalThis.window = { location: { origin: 'https://example.test', pathname: '/' } };
    try {
      for (const f of FAMILIES) {
        const name = destinationById(f.sun).name;
        for (const selected of [f.sun, f.world, f.slots[0].id].filter(Boolean)) {
          const html = renderToStaticMarkup(<NavMap where={() => ({ ship })} selected={selected} drive="hyper" fetchPlace={() => {}} />);
          const row = part(html, 'navmap-orbits');
          expect(row, selected).toContain(`aria-label="${name} system"`);
          expect(row.match(/<button /g)).toHaveLength(f.slots.length + 1);
          expect(row.match(/aria-pressed="true"/g)).toHaveLength(1);
          expect(row).toContain(`aria-label="${name} I"`);
          if (selected === f.slots[0].id) expect(html).toContain('Finding the planet’s orbit…');
        }
      }
    } finally {
      delete globalThis.window;
    }
  });
  it('writes the trip to the place picked on its course: the time by the drive (none yet, before the first timing) and how far', () => {
    // (a place picked has its card, whose link reads the page's address)
    globalThis.window = { location: { origin: 'https://example.test', pathname: '/' } };
    let html;
    try {
      html = renderToStaticMarkup(<NavMap where={() => ({ ship })} drive="super" selected="projects" onDrive={() => {}} onTravel={() => {}} onClose={() => {}} />);
    } finally {
      delete globalThis.window;
    }
    const tag = part(html, 'navmap-eta');
    expect(tag).toMatch(/>— · [\d,]+ ship-lengths<\/span>$/);
  });
  it('says the ship’s state in two chips under where it is: how it’s going, and the jump', () => {
    const status = part(draw({ ship }), 'navmap-status');
    expect(status).toMatch(/<p class="navmap-meta navmap-state">Holding still<\/p>/);
    expect(status).toMatch(/<p class="navmap-meta navmap-state navmap-jump">[^<]+<\/p>/);
    expect(part(draw({ ship: { ...ship, speed: 40 } }), 'navmap-status')).toMatch(/<p class="navmap-meta navmap-state" data-moving="true">/);
  });
  it('marks each row of the list with its kind, which its light is drawn in the shape of', () => {
    const list = part(draw({ ship }), 'navmap-list-box');
    expect(list).toMatch(/<button[^>]*data-kind="station"[^>]*>/);
    expect(list).toMatch(/<button[^>]*data-kind="world"[^>]*>/);
  });
});
