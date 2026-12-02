import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import NavMap from './NavMap';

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
  it('offers no Home with no ship', () => {
    const html = draw({ ship: null });
    expect(part(html, 'navmap-status')).toContain('No ship');
    expect(html).not.toContain('navmap-home');
  });
});
