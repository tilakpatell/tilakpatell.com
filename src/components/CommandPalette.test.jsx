import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../theme/ThemeProvider';
import { FunProvider } from '../fun/FunProvider';
import CommandPalette from './CommandPalette.jsx';
import { nextPaletteIndex } from '../lib/palette';

describe('CommandPalette keyboard navigation', () => {
  it('wraps ArrowDown and ArrowUp around the list ends', () => {
    expect(nextPaletteIndex(0, 5, 'ArrowDown')).toBe(1);
    expect(nextPaletteIndex(4, 5, 'ArrowDown')).toBe(0);
    expect(nextPaletteIndex(0, 5, 'ArrowUp')).toBe(4);
    expect(nextPaletteIndex(3, 5, 'ArrowUp')).toBe(2);
  });

  it('supports Home, End, PageDown and PageUp with clamping', () => {
    expect(nextPaletteIndex(12, 25, 'Home')).toBe(0);
    expect(nextPaletteIndex(3, 25, 'End')).toBe(24);
    expect(nextPaletteIndex(2, 25, 'PageDown', 8)).toBe(10);
    expect(nextPaletteIndex(20, 25, 'PageDown', 8)).toBe(24);
    expect(nextPaletteIndex(12, 25, 'PageUp', 8)).toBe(4);
    expect(nextPaletteIndex(3, 25, 'PageUp', 8)).toBe(0);
  });

  it('handles empty lists and ignores unrelated keys', () => {
    expect(nextPaletteIndex(0, 0, 'ArrowDown')).toBe(0);
    expect(nextPaletteIndex(2, 5, 'a')).toBe(null);
  });
});

describe('CommandPalette markup', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('renders dialog semantics, search bar, adaptive close button and truncated result count', () => {
    vi.stubGlobal('document', { documentElement: { dataset: {} } });
    vi.stubGlobal('window', {
      location: { search: '', hash: '' },
      matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
      localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    });
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/home']}>
        <ThemeProvider>
          <FunProvider>
            <CommandPalette onClose={() => {}} />
          </FunProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('class="palette-search');
    expect(html).toContain('aria-label="Close command palette"');
    expect(html).toMatch(/Showing 60 of \d+ results/);
  });
});
