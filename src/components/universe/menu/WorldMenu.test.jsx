import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { mountHudDom } from '../../../runtime/hud/fixtures/domHarness';
import WorldMenu from './WorldMenu.jsx';

describe('WorldMenu flat hairline Ways on rail', () => {
  let dom;

  afterEach(async () => {
    await dom?.done();
    dom = null;
  });

  it('renders Ways on as flat hairline hm-row items with focus bar, clear notes and working callbacks', () => {
    dom = mountHudDom();
    const run = vi.fn();
    const closeMenu = vi.fn();
    const menu = {
      open: true,
      tab: 'world',
      setTab: vi.fn(),
      openMenu: vi.fn(),
      closeMenu,
      enabled: true,
    };

    dom.render(
      <MemoryRouter initialEntries={['/hogwarts']}>
        <WorldMenu
          menu={menu}
          title="Hogwarts"
          sub="The Great Hall"
          where="hogwarts"
          ways={[
            { label: 'Back to the grounds', note: 'Step outside into the courtyard', run },
            { label: 'The Marauder’s Map', note: 'Jump straight to another hall', to: '/hogwarts/map' },
          ]}
        />
      </MemoryRouter>,
    );

    const dialog = dom.doc.body.querySelector('.hud-pause[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog.getAttribute('data-dress')).toBe('hogwarts');
    expect(dialog.getAttribute('data-edge')).toBe('notched');

    const rows = dialog.querySelectorAll('.fm-ways .hm-row.fm-way');
    expect(rows).toHaveLength(3); // 2 custom ways + Universe map
    expect(rows[0].textContent).toContain('Back to the grounds');
    expect(rows[0].textContent).toContain('Step outside into the courtyard');
    expect(rows[0].querySelector('.hm-bar')).not.toBeNull();
    expect(rows[0].className).not.toContain('fm-btn');

    dom.click(rows[0]);
    expect(closeMenu).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
