import { afterEach, describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import HelpTab from './HelpTab';
import { PAD_CAPS, setPadInUse } from '../../../lib/padInUse';

describe('the Help tab’s controls', () => {
  afterEach(() => setPadInUse(false));

  it('are the keys, with no controller flying the ship', () => {
    const html = renderToStaticMarkup(<HelpTab route="/universe" />);
    expect(html).toContain('>Keys<');
    expect(html).not.toContain('The controller');
  });

  it('are the controller’s buttons while one is', () => {
    setPadInUse(true);
    const html = renderToStaticMarkup(<HelpTab route="/universe" />);
    expect(html).toContain('The controller');
    expect(html).toContain('Next weapon');
    expect(html).toContain(PAD_CAPS.menu);
    expect(html).not.toContain('>Keys<');
  });
});

describe('the Help tab in the galaxy', () => {
  afterEach(() => setPadInUse(false));

  it('names the galaxy’s own controller buttons while one is flying', () => {
    setPadInUse(true);
    const html = renderToStaticMarkup(<HelpTab route="/galaxy" />);
    expect(html).toContain('The controller');
    expect(html).toContain('the gate home');
  });
});
