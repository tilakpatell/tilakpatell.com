import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import ViewSwitch from './ViewSwitch';

// (no page here: no kept pick, so a world's way out leads to the universe)
const at = (path, props = {}) =>
  renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <ViewSwitch {...props} />
    </MemoryRouter>,
  );
const buttons = (html) => html.match(/<button[^>]*>/g);

describe('the view switch', () => {
  it('presses the classic site on a page of it, and only that', () => {
    const [universe, classic] = buttons(at('/experience'));
    expect(universe).toContain('aria-pressed="false"');
    expect(classic).toContain('aria-pressed="true"');
    expect(at('/experience')).toContain('aria-label="View the site as"');
  });

  it('presses the universe on the map', () => {
    const [universe, classic] = buttons(at('/universe/projects'));
    expect(universe).toContain('aria-pressed="true"');
    expect(classic).toContain('aria-pressed="false"');
  });

  it('presses neither in a world: two ways back, each named as one, the universe’s leading', () => {
    const html = at('/scranton');
    const [universe, classic] = buttons(html);
    expect(html).not.toContain('aria-pressed');
    expect(html).toContain('data-away');
    expect(universe).toContain('title="Back to the universe map"');
    expect(universe).toContain('aria-label="Back to the universe map"');
    expect(universe).toContain('data-lead');
    expect(classic).toContain('title="Back to the classic site"');
    expect(classic).not.toContain('data-lead');
    // (and it is introduced as ways back: an arrow before the two, which a view's switch never has)
    expect(html).toContain('view-switch-back');
    expect(at('/home')).not.toContain('view-switch-back');
  });

  it('says where the other face will put you, with the switch’s key, as that face’s description', () => {
    const page = at('/experience');
    expect(page).toContain('Universe · the Experience station');
    expect(page).not.toContain('Classic · the'); // (the face you are on says nothing more)
    const [universe] = buttons(page);
    expect(universe).toContain('aria-label="Universe"');
    expect(universe).toMatch(/aria-describedby="[^"]+"/);
    expect(page).toMatch(/role="tooltip" id="[^"]+">Universe · the Experience station<kbd[^>]*>\\<\/kbd>/);
    const map = at('/universe/resume', { size: 'hud' });
    expect(map).toContain('Classic · the Résumé page');
    expect(map).not.toContain('Universe · the');
  });

  it('says no more in a world (its faces are named as ways back) or in the phone menu’s row', () => {
    expect(at('/scranton')).not.toContain('role="tooltip"');
    expect(at('/experience', { size: 'menu' })).not.toContain('role="tooltip"');
  });

  it('gives up the arrow where the bar has no room for it, and stays two ways back', () => {
    const html = at('/scranton', { labels: 'none', arrow: false });
    expect(html).not.toContain('view-switch-back');
    expect(html).toContain('data-away');
    expect(html).not.toContain('aria-pressed');
  });

  it('draws a way back’s picture only where its name has gone, so the two names have the room', () => {
    const svgs = (html) => (html.match(/<svg/g) ?? []).length;
    expect(svgs(at('/home'))).toBe(2);
    expect(svgs(at('/scranton'))).toBe(1); // the arrow alone
    expect(svgs(at('/scranton', { labels: 'active' }))).toBe(2); // the arrow, and the way that isn't named
    expect(svgs(at('/scranton', { labels: 'none' }))).toBe(3);
  });

  it('says “Universe” and “Classic site”, and with room short names only the one that is pressed or leads', () => {
    expect(at('/home')).toMatch(/view-switch-label">Universe<.*view-switch-label">Classic site</);
    expect(at('/home', { labels: 'active' })).toMatch(/sr-only">Universe<.*view-switch-label">Classic site</);
    expect(at('/scranton', { labels: 'active' })).toMatch(/view-switch-label">Universe<.*sr-only">Classic site</);
    expect(at('/home', { labels: 'none' })).not.toContain('view-switch-label');
  });

  it('has a face for the map’s top row, which the tour can point at as it does the nav’s', () => {
    const html = at('/universe', { size: 'hud', dress: 'xwing' });
    expect(html).toContain('data-size="hud"');
    expect(html).toContain('data-dress="xwing"');
    expect(html).toContain('data-tour="view"');
  });
});
