import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import LandChoice from './LandChoice.jsx'; // (named in full: landChoice.js is beside it)
import { landChoice } from './landChoice';

const noop = () => {};
const draw = (opts) => renderToStaticMarkup(<LandChoice choice={landChoice('hoth', { name: 'Hoth', ...opts })} onPick={noop} onClose={noop} />);

describe('which way down, asked on a world the engine plays', () => {
  it('is a modal with the world’s name, and the two ways side by side in order', () => {
    const html = draw();
    expect(html).toMatch(/role="dialog" aria-modal="true" aria-labelledby="land-choice-title"/);
    expect(html).toContain('>Hoth</p>');
    expect(html).toContain('Choose your way down');
    expect(html.indexOf('data-way="battlefront"')).toBeGreaterThan(-1);
    expect(html.indexOf('data-way="battlefront"')).toBeLessThan(html.indexOf('data-way="world"'));
    expect(html).toContain('Battlefront II');
    expect(html).toContain('Open world');
    expect(html.match(/class="land-way-card"/g)).toHaveLength(2);
  });
  it('plays one film, on the way the keys start on, and shows the other’s poster', () => {
    const html = draw();
    expect(html.match(/class="film land-way-film"/g)).toHaveLength(1);
    expect(html.match(/class="land-way-film land-way-still"/g)).toHaveLength(1);
    expect(html).toMatch(/<li class="land-way" data-on="true"><button[^>]*data-way="battlefront"/);
  });
  it('starts on the open world, and greys Battlefront with its reason, in a browser the engine can’t run in', () => {
    const html = draw({ runs: { ok: false, missing: ['a phone or tablet'] } });
    expect(html).toMatch(/<li class="land-way" data-cant=""><button[^>]*data-way="battlefront"/);
    expect(html).toMatch(/<li class="land-way" data-on="true"><button[^>]*data-way="world"/);
    expect(html).toContain('Can’t run in this browser: a phone or tablet');
  });
  it('keeps a way to stay in orbit, as a button with Esc’s cap', () => {
    expect(draw()).toMatch(/<button type="button" class="land-choice-stay"><kbd class="hud-cap">Esc<\/kbd> Stay in orbit<\/button>/);
  });
});
