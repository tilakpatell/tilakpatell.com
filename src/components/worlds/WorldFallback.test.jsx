import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import WorldFallback from './WorldFallback';

const render = (props) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <WorldFallback name="Hogwarts" way={{ to: '/universe', label: 'Universe map' }} {...props} />
    </MemoryRouter>,
  );

describe('a blocked 3D world’s fallback card', () => {
  it('offers to switch 3D back on when WebGL is available and 3D is off', () => {
    const html = render({ status: 'idle', three: { on: false, can: true } });
    expect(html).toContain('3D is turned off');
    expect(html).toContain('Turn 3D on');
    expect(html).toContain('Universe map');
  });

  it('explains that WebGL is missing when the browser cannot draw in 3D', () => {
    const html = render({ status: 'idle', three: { on: false, can: false } });
    expect(html).toContain('Hogwarts needs 3D');
    expect(html).not.toContain('Turn 3D on');
    expect(html).toContain('Universe map');
  });

  it('offers Try again when the 3D scene failed to start or ran too slowly', () => {
    const failed = render({ status: 'failed', three: { on: true, can: true }, onRetry: () => {} });
    expect(failed).toContain('Hogwarts didn’t open in 3D');
    expect(failed).toContain('Try again');
    const slow = render({ status: 'slow', three: { on: true, can: true }, onRetry: () => {} });
    expect(slow).toContain('too slow');
    expect(slow).toContain('Try again');
  });
});
