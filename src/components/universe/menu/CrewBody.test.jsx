import { describe, expect, it } from 'vitest';
import { prerender } from 'react-dom/static';
import CrewBody from './CrewBody';

async function draw(props) {
  const { prelude } = await prerender(<CrewBody {...props} />);
  return new Response(prelude).text();
}

// (the crews' chips only: the Hangar's page under them has chips of its own)
const pressed = (html) => [...html.split('aria-label="Their looks')[0].matchAll(/aria-pressed="true"[^>]*>([^<]+)</g)].map((m) => m[1]);

describe('the ground menu’s Crew tab', () => {
  it('opens on the crew that flew you down, with the other three a chip away', async () => {
    const html = await draw({ ship: 'falcon' });
    for (const who of ['Rick and Morty', 'Luke and Artoo', 'Han and Chewie']) expect(html).toContain(who);
    expect(pressed(html)).toEqual(['Han and Chewie']);
    expect(html).toContain('data-ship="falcon"');
    expect(html).toContain('Han Solo'); // (the Hangar's Crew page for them)
    expect(html).toContain('Looks');
    expect(html).toContain('Powers');
    expect(html).toContain('Skills');
  });

  it('dresses the first crew when none has flown yet, or the one remembered is unknown', async () => {
    expect(await draw({ ship: null })).toContain('data-ship="cruiser"');
    expect(await draw({ ship: 'tie' })).toContain('data-ship="cruiser"');
  });
});
