import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { KeyCap } from './KeyCap';
import { Keys } from './KeyTable';

describe('a key cap', () => {
  it('draws a letter as itself', () => {
    expect(renderToStaticMarkup(<KeyCap k="W" />)).toBe('<kbd class="kbd">W</kbd>');
  });

  it('draws every arrow and Enter as an icon of one face, the character kept for a reader', () => {
    for (const k of ['←', '↑', '→', '↓', '↵', '⏎']) {
      const html = renderToStaticMarkup(<KeyCap k={k} />);
      expect(html).toMatch(/^<kbd class="kbd"><svg[^>]*class="kbd-glyph"[^>]*aria-hidden="true"/);
      expect(html).toContain(`<span class="sr-only">${k}</span>`);
    }
  });

  it('keeps the class it is given (a pointer action’s)', () => {
    expect(renderToStaticMarkup(<KeyCap k="Drag" className="kbd is-pointer" />)).toBe('<kbd class="kbd is-pointer">Drag</kbd>');
  });

  it('is how the guide draws its keys', () => {
    const html = renderToStaticMarkup(<Keys keys="W A S D or ← ↑ ↓ →" />);
    expect(html.match(/<kbd/g)).toHaveLength(8);
    expect(html.match(/class="kbd-glyph"/g)).toHaveLength(4);
    expect(html).toContain('<span class="guide-or">or</span>');
  });
});
