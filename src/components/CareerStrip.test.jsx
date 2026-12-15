import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { PageContext } from '../lib/page';
import CareerStrip from './CareerStrip';

const strip = (active) => renderToStaticMarkup(
  <MemoryRouter>
    <PageContext.Provider value={{ active }}>
      <CareerStrip />
    </PageContext.Provider>
  </MemoryRouter>,
);

afterEach(() => vi.unstubAllGlobals());

it('starts the phone’s seven logos before Home paints only when opening on Home', () => {
  expect(strip(true)).not.toContain('loading="eager"');
  vi.stubGlobal('window', { screen: { width: 390, height: 844 }, navigator: { maxTouchPoints: 1 } });
  expect(strip(false)).not.toContain('loading="eager"');
  expect(strip(true).match(/loading="eager"/g)).toHaveLength(7);
});
