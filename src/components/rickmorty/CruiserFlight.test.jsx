import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { use3D } from '../../lib/gpu';
import CruiserFlight from './CruiserFlight';
import { arrivalArt } from './shared/arrivalArt';

vi.mock('../../lib/gpu', () => ({ use3D: vi.fn() }));

it.each([false, true])('flies the arrival cutout until a 3D ship is ready (3D enabled = %s)', (on) => {
  use3D.mockReturnValue({ on });
  const html = renderToStaticMarkup(<CruiserFlight />);
  const img = html.match(/<img\b[^>]*>/)?.[0];
  expect(img).toContain(`src="${arrivalArt('c137', 'cruiser').ship}"`);
  expect(img).toContain('alt=""');
});
