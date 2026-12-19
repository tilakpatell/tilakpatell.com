import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup as html } from 'react-dom/server';
import FlightHud, { FlightOverlay } from './FlightHud.jsx';
import Reticle from '../Reticle.jsx';
import GameIcon from '../GameIcon';

const ref = { current: null };

// both old copies (UM:359-393, GV:256-288), rendered: one string while flying
const s = (c, inner = '') => `<span class="universe-${c}">${inner}</span>`;
const b = (...cs) => cs.map((c) => `<b class="universe-${c}"></b>`).join('');
// (the gun line's mark is the sight's drawing now, line in an svg of its own units: sight.test.js holds its parts)
const SIGHT = '<svg class="sight" viewBox="-28 -28 56 56" focusable="false"><circle class="sight-ring" r="13" pathLength="360"></circle><circle class="sight-dot" r="1"></circle><path class="sight-now" d="M0-9v3M0 9v-3M-9 0h3M9 0h-3"></path><path class="sight-hit" d="M10.6 10.6l3.5 3.5M-10.6 10.6l-3.5 3.5M10.6-10.6l3.5-3.5M-10.6-10.6l-3.5-3.5"></path><path class="sight-crit" d="M11.6 9.6l3.5 3.5M9.6 11.6l3.5 3.5M-11.6 9.6l-3.5 3.5M-9.6 11.6l-3.5 3.5M11.6-9.6l3.5-3.5M9.6-11.6l3.5-3.5M-11.6-9.6l-3.5-3.5M-9.6-11.6l-3.5-3.5"></path><path class="sight-kill" d="M10.6 10.6l6.4 6.4M-10.6 10.6l-6.4 6.4M10.6-10.6l6.4-6.4M-10.6-10.6l-6.4-6.4M0-15v-9M0 15v9M-15 0h-9M15 0h9"></path></svg>';
const GUN = s('reticle', SIGHT);
const OVERLAY = `<div class="universe-hud" aria-hidden="true">${GUN}${s('lock', '<i></i>'.repeat(4) + `<span class="universe-lock-tag">${b('lock-name', 'lock-dist')}</span>`)}${s('mate', b('mate-name')).repeat(4)}${s('pod', b('pod-name'))}${s('lead', '<i></i><i></i>')}${s('hitarc')}${s('incoming', b('incoming-dist'))}${s('warn', '<span class="universe-warn-on"><b>Missile</b> Break hard or boost away</span><span class="universe-warn-off">Missile shaken off</span>')}${s('nav', '<i></i>' + b('nav-name', 'nav-dist'))}</div>`;

describe('FlightOverlay', () => {
  it('is the markup both maps drew, child for child', () => {
    expect(html(<FlightOverlay />)).toBe(OVERLAY);
  });
  it('takes the on-foot crosshair right after the gun line, under the brackets', () => {
    const crosshair = <Reticle className="universe-foot-reticle" state={{ shown: true, tight: 0.5, locked: true }} />;
    expect(html(<FlightOverlay crosshair={crosshair} />)).toBe(OVERLAY.replace(GUN, GUN + html(crosshair)));
  });
});

describe('FlightHud', () => {
  // (moved from galaxy/FlightCluster.test.jsx: the galaxy's icons, handed in)
  it('marks the speed line with the game’s speed-bar icon, and keeps its own glyph for the deflectors', () => {
    const out = html(<FlightHud hudRef={ref} vitalsIcon={<svg className="fc-shield-icon" aria-hidden="true" />} speedIcon={<GameIcon name="hud:speed" className="fc-speed-icon" />} />);
    expect(out).toContain('<use href="/ui/bf2017/spacebattles.svg#spacebattles-icon-hud-speedbar"');
    // (the icon and the number one item at the line's start, so the line's space-between doesn't push the number to its middle;
    // the writer still finds the number by its class)
    expect(out).toMatch(/<span class="fc-speed-lead"><svg class="game-icon fc-speed-icon"[^]*?<\/svg><b class="fc-speed-n">SPD 0<\/b><\/span>/);
    expect(out).toContain('fc-shield-icon');
  });
  it('has every part on both maps', () => {
    const out = html(<FlightHud hudRef={ref} />);
    for (const c of ['fc-radar', 'fc-speed-n', 'fc-kills-n', 'fc-target', 'fc-target-name', 'fc-target-dist', 'fc-target-hp', 'universe-wanted', 'universe-wanted-word', 'universe-alt', 'universe-hud']) expect(out).toContain(c);
  });
  it('says Shields in a ship and Health on foot', () => {
    expect(html(<FlightHud hudRef={ref} />)).toMatch(/<span class="hud-label">Shields<\/span>/);
    const foot = html(<FlightHud hudRef={ref} foot />);
    expect(foot).toMatch(/<span class="hud-label">Health<\/span>/);
    for (const c of ['fc-radar', 'fc-speed-n', 'fc-target-name']) expect(foot).not.toContain(c);
  });
  it('puts the world’s slots where they go', () => {
    const out = html(<FlightHud hudRef={ref} powers={<i className="powers-slot" />} row={<i className="row-slot" />} over={<i className="over-slot" />} overlay={<i className="overlay-slot" />} after={<i className="after-slot" />} />);
    expect(out).toContain('<div class="hud-cluster-over"><i class="over-slot"></i></div>');
    const at = (c) => out.indexOf(c);
    expect(at('powers-slot')).toBeGreaterThan(at('fc-target-hp'));
    expect(at('row-slot')).toBeGreaterThan(at('powers-slot'));
    expect(at('overlay-slot')).toBeGreaterThan(at('universe-nav-dist'));
    expect(at('after-slot')).toBeGreaterThan(at('overlay-slot'));
  });
  it('with no ship, only the overlay slot', () => expect(html(<FlightHud flying={false} overlay={<i className="o" />} />)).toBe('<i class="o"></i>'));
});

describe('FlightHud’s thumbs, stick and jump', () => {
  const c = { fire() {}, boost() {}, climb() {}, view() {}, weapon() {} };
  it('draws only kbd.hud-cap key caps', () => {
    const caps = html(<FlightHud hudRef={ref} armsKeys controls={c} jump={{ className: 'universe-jump', name: 'Endor', onPress() {} }} />).match(/<kbd[^>]*>/g);
    expect(caps).toHaveLength(6); // R 1 2 3 R on the arms; J (by touch the card has no key hints: its Target button instead)
    for (const k of caps) expect(k).toMatch(/^<kbd class="hud-cap"/);
  });
  it('puts the keys’ hints on the card with no touch buttons, and none with them (lane 2, slice 4)', () => {
    const keys = html(<FlightHud hudRef={ref} armsKeys jump={{ className: 'universe-jump', name: 'Endor', onPress() {} }} />);
    expect(keys.match(/<kbd[^>]*>/g)).toHaveLength(12); // T, Q, T on the card; R 1 2 3 R on the arms; F R N on the shooting line; J
    expect(keys).toContain('No target · <kbd class="hud-cap">T</kbd>');
    const touch = html(<FlightHud hudRef={ref} armsKeys controls={{ ...c, target() {} }} jump={{ className: 'universe-jump', name: 'Endor', onPress() {} }} />);
    expect(touch).toContain('No target · Target, or tap one');
    expect(touch).toMatch(/<button[^>]*class="universe-target"[^>]*>Target<\/button>/);
  });
  it('says how to shoot: F fire, R weapon, N auto-fire, with an AUTO lamp; a pad’s fire cap; none by touch', () => {
    const out = html(<FlightHud hudRef={ref} />);
    expect(out).toContain('<kbd class="hud-cap">F</kbd> fire · <kbd class="hud-cap">R</kbd> weapon · <kbd class="hud-cap">N</kbd> auto-fire');
    expect(out).toContain('class="fc-auto"');
    expect(out.indexOf('fc-shoot')).toBeGreaterThan(out.indexOf('hud-arms'));
    expect(out.indexOf('fc-shoot')).toBeLessThan(out.indexOf('fc-target-hp'));
    const touch = html(<FlightHud hudRef={ref} controls={c} />);
    expect(touch).not.toContain('auto-fire');
    expect(touch).toContain('class="fc-auto"');
    expect(html(<FlightHud hudRef={ref} foot />)).not.toContain('fc-auto');
  });
  it('draws the Auto button beside Fire, in its cell, only where Fire is; its aria-pressed starts off', () => {
    const touch = html(<FlightHud hudRef={ref} controls={{ ...c, autoFire() {} }} />);
    expect(touch).toMatch(/<button type="button" class="universe-autofire" aria-pressed="false" aria-label="Auto-fire">Auto<\/button>/);
    expect(touch.indexOf('universe-autofire')).toBeGreaterThan(touch.indexOf('universe-fire'));
    expect(touch.indexOf('universe-autofire')).toBeLessThan(touch.indexOf('universe-boost'));
    expect(html(<FlightHud hudRef={ref} controls={{ ...c, fire: null, autoFire() {} }} />)).not.toContain('universe-autofire');
    expect(html(<FlightHud hudRef={ref} controls={c} />)).not.toContain('universe-autofire');
    expect(html(<FlightHud hudRef={ref} />)).not.toContain('universe-autofire');
  });
  it('draws the Flare countermeasure button beside Boost when flying with countermeasure wired', () => {
    const touch = html(<FlightHud hudRef={ref} controls={{ ...c, countermeasure() {} }} />);
    expect(touch).toMatch(/<button type="button" class="universe-countermeasure" aria-label="Countermeasure">Flare<\/button>/);
    expect(touch.indexOf('universe-countermeasure')).toBeGreaterThan(touch.indexOf('universe-boost'));
    expect(html(<FlightHud hudRef={ref} foot controls={{ ...c, countermeasure() {} }} />)).not.toContain('universe-countermeasure');
    expect(html(<FlightHud hudRef={ref} controls={c} />)).not.toContain('universe-countermeasure');
  });
  it('has one jump button, its key first', () => {
    expect(html(<FlightHud hudRef={ref} controls={c} jump={{ className: 'galaxy-jumpbtn', course: true, name: 'Endor', accent: '#f80', onPress() {} }} />)).toContain('<button type="button" class="galaxy-jumpbtn" data-course="" style="--star:#f80"><kbd class="hud-cap" aria-hidden="true">J</kbd><span class="universe-jump-label">Jump to Endor</span></button>');
  });
  it('shows an action label for the active route in the strip and on touch', () => {
    const out = html(<FlightHud quiet controls={c} jump={{ className: 'universe-jump', label: 'Stop hops', onPress() {} }} />);
    expect(out).toContain('aria-label="Stop hops" aria-keyshortcuts="J"');
    expect(out).toContain('<span class="fc-jump-name">Stop hops</span>');
    expect(out).toContain('<span class="universe-jump-label">Stop hops</span>');
  });
  // the way home (the galaxy's gate, the Curve's portal): a mark after the jump's in the quiet strip, a button for a touch screen
  const home = { name: 'Home', label: 'The gate home · back to the universe', accent: '#ffd27a', onPress() {} };
  it('draws no way home where there is none', () => {
    const out = html(<FlightHud hudRef={ref} quiet controls={c} />);
    expect(out).not.toContain('fc-home');
  });
  it('marks the way home after the jump’s, U first, lit, and gives a touch screen a button for it', () => {
    const out = html(<FlightHud hudRef={ref} quiet controls={c} home={home} />);
    expect(out).toContain('<button type="button" class="fc-jump fc-home" data-on="" style="--star:#ffd27a" aria-label="The gate home · back to the universe" title="The gate home · back to the universe" aria-keyshortcuts="U"><kbd class="hud-cap" aria-hidden="true">U</kbd>');
    expect(out.indexOf('fc-jump fc-home')).toBeGreaterThan(out.indexOf('aria-keyshortcuts="J"'));
    expect(out).toMatch(/<button type="button" class="fc-home-touch" style="--star:#ffd27a" aria-label="The gate home · back to the universe"><svg[^]*?<\/svg><span>Home<\/span><\/button>/);
    // (the mark is the quiet strip's; the button is there either way, for a touch screen's own layout)
    const loud = html(<FlightHud hudRef={ref} controls={c} home={home} />);
    expect(loud).not.toContain('fc-jump fc-home');
    expect(loud).toContain('fc-home-touch');
  });
  it('lets the touch button say where it goes while it’s new, and keeps it off the HUD on foot', () => {
    // (by touch its short word from the start, the longer words too wide beside the top row: hud-overlap-check.mjs)
    expect(html(<FlightHud hudRef={ref} quiet controls={c} home={{ ...home, wide: 'Home · back to the universe' }} />)).toMatch(/class="fc-home-touch"[^>]*><svg[^]*?<\/svg><span>Home<\/span><\/button>/);
    expect(html(<FlightHud hudRef={ref} quiet foot controls={c} home={home} />)).not.toContain('fc-home');
  });
  it('keeps Switch on foot and leaves the in-flight view change to the menu', () => {
    expect(html(<FlightHud quiet controls={c} />)).not.toContain('class="universe-view"');
    expect(html(<FlightHud quiet foot controls={c} />)).toContain('class="universe-view">Switch</button>');
    expect(html(<FlightHud quiet />)).not.toContain('class="universe-thumbs"');
  });
  it('draws no Fire with no fire to call, and names the view as told (a station: View, your own eyes)', () => {
    const station = html(<FlightHud quiet foot controls={{ ...c, fire: null, weapon: null, viewName: 'View' }} />);
    expect(station).not.toContain('universe-fire');
    expect(station).toContain('class="universe-view">View</button>');
    expect(station).toContain('universe-boost');
  });
  it('holds Fire, Boost and the climbs with HeldButton, in one grid', () => {
    const out = html(<FlightHud hudRef={ref} controls={c} />);
    expect(out.match(/class="universe-thumbs"/g)).toHaveLength(1);
    expect(out).toContain('<button type="button" class="hud-touch-btn universe-fire">Fire</button>');
    expect(out).toContain('<button type="button" class="hud-touch-btn universe-boost" data-size="primary">Boost</button>');
    expect(out).toContain('<button type="button" class="hud-touch-btn universe-climb" data-size="small" aria-label="Nose up">');
  });
});
