import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import LookPrompt from './LookPrompt';

const says = (html) => [...html.matchAll(/data-prompt="([^"]+)"/g)].map((m) => m[1]);

describe('the camera’s line at the foot', () => {
  it('says how to look round, then the map and a ship, each a pill with its key first', () => {
    const html = renderToStaticMarkup(<LookPrompt where="universe" />);
    expect(html).toContain('class="hud fm-look"');
    expect(html).toContain('Pick a place and the camera takes you there');
    expect(says(html)).toEqual(['M Nav map', 'H Pick a ship']);
  });

  it('goes in to a world picked, or lets it go', () => {
    expect(says(renderToStaticMarkup(<LookPrompt where="universe" picked={{ name: 'Marvel', goIn: true }} />))).toEqual(['Enter Go in · Marvel', 'Esc Back']);
  });

  it('plots a course in the galaxy', () => {
    expect(says(renderToStaticMarkup(<LookPrompt where="galaxy" />))).toEqual(['M Plot a course', 'H Pick a ship']);
  });
});
