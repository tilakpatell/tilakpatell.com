import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { HOME_WORDS } from '../words';

vi.mock('./home.css', () => ({}));
const { default: BayFilm } = await import('./BayFilm');

const html = (props) => renderToStaticMarkup(<BayFilm name="Experience" colour="#7fd1ff" {...props} />);

describe('a home bay’s doors and air on the HUD', () => {
  it('names the bay, says the stage aloud, and marks the steps done, now and to come', () => {
    const h = html({ stage: 'pressurising', air: 0.5, alarm: false });
    expect(h).toContain(HOME_WORDS.bay('Experience'));
    expect(h).toMatch(new RegExp(`role="status">${HOME_WORDS.stage.pressurising}<`));
    expect(h.match(/data-state="(\w+)"/g)).toEqual(['data-state="done"', 'data-state="now"', 'data-state="next"']);
    expect(h).toContain(`aria-valuenow="51"`);
    expect(h).toContain(HOME_WORDS.kpa(51));
    expect(h).not.toContain('data-alarm');
  });

  it('goes amber while the alarm sounds, and counts the way out in its own steps', () => {
    const h = html({ stage: 'venting', air: 0.9, alarm: true });
    expect(h).toContain('data-alarm="true"');
    expect(h).toContain('data-way="out"');
    for (const w of HOME_WORDS.steps.out) expect(h).toContain(`>${w}<`);
    expect(h).toContain(`role="status">${HOME_WORDS.stage.venting}<`);
  });

  it('keeps the gauge within an atmosphere, whatever it is told', () => {
    expect(html({ stage: 'pressurised', air: 1.4 })).toContain('aria-valuenow="101"');
    expect(html({ stage: 'shutting', air: -1 })).toContain('aria-valuenow="0"');
  });
});
