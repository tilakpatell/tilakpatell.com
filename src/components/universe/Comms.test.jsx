import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { renderToStaticMarkup as html } from 'react-dom/server';
import Comms from './Comms.jsx';
import { setFightState } from '../../runtime/hud/fightState.js';
import { shows } from '../../runtime/hud/presence.js';

afterEach(() => setFightState('calm'));

describe('Comms bare shadowed Voice styling', () => {
  it('renders top-left voice container with polite live region and zero-commit fight caption slot', () => {
    const out = html(<Comms crew={{ id: 'falcon', speakers: {} }} reduced={false} control={{ current: null }} />);
    expect(out).toContain('class="universe-comms"');
    expect(out).toContain('aria-live="polite"');
    expect(out).toContain('class="universe-caption"');
  });

  it('shows faces in calm/alert and hides them in fight/critical/down via presence.js', () => {
    expect(shows('faces', 'calm')).toBe(true);
    expect(shows('faces', 'alert')).toBe(true);
    expect(shows('faces', 'fight')).toBe(false);
    expect(shows('faces', 'critical')).toBe(false);
    expect(shows('faces', 'down')).toBe(false);
  });

  it('keeps .universe-line unframed (no opaque boxed card and no backdrop-filter) across universe.css and frames.css', () => {
    const uCss = readFileSync(new URL('./universe.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const lineRule = uCss.match(/\.universe-line\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(lineRule).toContain('background: none');
    expect(lineRule).toContain('border: 0');
    expect(lineRule).toContain('box-shadow: none');

    const frames = readFileSync(new URL('./frames.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(frames).not.toMatch(/\.universe-line\b/);
  });
});
