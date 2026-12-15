import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import FootHint from './FootHint';

const keysOf = (html) => html.match(/universe-hint-keys">(.*?)<span class="guide-cue/)[1].replace(/<[^>]+>/g, '');

describe('the line on foot', () => {
  it('names the keys, or a controller’s buttons while one is in use', () => {
    expect(keysOf(renderToStaticMarkup(<FootHint inStation />))).toBe('W A S D walk, Shift run, P first person, E at the ship, back in');
    expect(keysOf(renderToStaticMarkup(<FootHint inStation pad />))).toBe('LS walk, RS turn, LT run, Y first person, X at the ship, back in');
    expect(keysOf(renderToStaticMarkup(<FootHint pad />))).toBe('LS walk, RS turn, A jump, Y the other one, X at the ship, back in');
    expect(keysOf(renderToStaticMarkup(<FootHint />))).toContain('F fire');
  });

  it('says the way back is the turbolift’s aboard your own ship', () => {
    expect(keysOf(renderToStaticMarkup(<FootHint inStation aboard />))).toBe('W A S D walk, Shift run, P first person, E at the turbolift, back to the bridge');
    expect(keysOf(renderToStaticMarkup(<FootHint inStation aboard pad />))).toBe('LS walk, RS turn, LT run, Y first person, X at the turbolift, back to the bridge');
    expect(renderToStaticMarkup(<FootHint inStation aboard />)).toContain('Board at the turbolift to go back up');
  });

  it('keeps the touch screen’s words beside them, with no gun in a station', () => {
    const station = renderToStaticMarkup(<FootHint inStation pad />);
    expect(station).toContain('Drag to walk, View for your own eyes, Board by the ship to get back in');
    expect(station).not.toContain('Fire');
    expect(renderToStaticMarkup(<FootHint />)).toContain('Drag to walk, Fire to shoot');
  });
});
