import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import HomeOffer from './HomeOffer';
import { NAV } from '../words';

const READY = { ready: true, wait: 0, why: null };
const FAR = { x: 9.6e6, y: 0, z: 0, heading: 0, speed: 0 };
const f = () => {};

describe('the nav map’s Home', () => {
  it('is one house button, in the glossary’s words, for a ship far out that can fly', () => {
    const html = renderToStaticMarkup(<HomeOffer ship={FAR} canFly hyper={READY} onHome={f} />);
    const buttons = html.match(/<button[^>]*>[^<]*<\/button>/g) ?? [];
    expect(buttons).toHaveLength(1);
    const [b] = buttons;
    expect(b).toMatch(/class="[^"]*\bbtn\b[^"]*\bnavmap-home\b[^"]*"/);
    expect(b).toContain(`title="${NAV.homeTitle}"`);
    expect(b).toContain(`>${NAV.home}</button>`);
    expect(b).not.toMatch(/\s(aria-)?disabled(=|>|\s)/); // (an attribute, not the class list's aria-disabled: variant)
  });
  it('isn’t there for a ship that can’t fly, or one near home', () => {
    expect(renderToStaticMarkup(<HomeOffer ship={FAR} canFly={false} hyper={READY} onHome={f} />)).toBe('');
    expect(renderToStaticMarkup(<HomeOffer ship={{ x: 0, y: 0, z: 300, heading: 0, speed: 0 }} canFly hyper={READY} onHome={f} />)).toBe('');
  });
});
