import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import FootHint, { HINT_MS } from './FootHint';
import { walkOf } from './aboard/walks';

const keysOf = (html) => html.match(/universe-hint-keys">(.*?)<span class="guide-cue/)[1].replace(/<[^>]+>/g, '');

describe('the line on foot', () => {
  it('names the keys, or a controller’s buttons while one is in use', () => {
    // (in a station, two acts and no more: walking and the way back; the guide has the rest. The journey's budget on
    // foot is twelve words over the picture: J1, comment 7800143205 on #3001)
    expect(keysOf(renderToStaticMarkup(<FootHint inStation />))).toBe('W A S D walk, E at the ship, back in');
    expect(keysOf(renderToStaticMarkup(<FootHint inStation pad />))).toBe('LS walk, X at the ship, back in');
    expect(keysOf(renderToStaticMarkup(<FootHint pad />))).toBe('LS walk, RS turn, A jump, Y the other one, X at the ship, back in');
    expect(keysOf(renderToStaticMarkup(<FootHint />))).toContain('F fire');
  });

  it('says the way back is the turbolift’s aboard your own ship', () => {
    expect(keysOf(renderToStaticMarkup(<FootHint inStation aboard />))).toBe('W A S D walk, Shift run, P first person, E at the turbolift, back to the bridge');
    expect(keysOf(renderToStaticMarkup(<FootHint inStation aboard pad />))).toBe('LS walk, RS turn, LT run, Y first person, X at the turbolift, back to the bridge');
    expect(renderToStaticMarkup(<FootHint inStation aboard />)).toContain('Board at the turbolift to go back up');
  });

  it('says a walked ship’s own seat is the way back, not a turbolift it has none of', () => {
    for (const kind of ['falcon', 'rv']) {
      const back = walkOf(kind).back;
      const keys = keysOf(renderToStaticMarkup(<FootHint inStation aboard back={back} />));
      expect(keys).toBe(`W A S D walk, Shift run, P first person, E ${back.keys}`);
      expect(keys).not.toContain('turbolift');
      expect(keysOf(renderToStaticMarkup(<FootHint inStation aboard pad back={back} />))).toContain(`X ${back.keys}`);
      expect(renderToStaticMarkup(<FootHint inStation aboard back={back} />)).toContain(back.touch);
    }
    expect(walkOf('falcon').back.keys).toContain('pilot’s seat');
    expect(walkOf('rv').back.keys).toContain('driver’s seat');
  });

  it('says what P does from the view a walked ship is on', () => {
    for (const kind of ['falcon', 'rv']) {
      const back = walkOf(kind).back;
      const behind = keysOf(renderToStaticMarkup(<FootHint inStation aboard back={{ ...back, view: 'third' }} />));
      expect(behind).toBe(`W A S D walk, Shift run, P first person, E ${back.keys}`);
      const eyes = keysOf(renderToStaticMarkup(<FootHint inStation aboard back={{ ...back, view: 'first' }} />));
      expect(eyes).toBe(`W A S D walk, Shift run, P third person, E ${back.keys}`);
      expect(keysOf(renderToStaticMarkup(<FootHint inStation aboard pad back={{ ...back, view: 'first' }} />))).toContain('Y third person');
      expect(renderToStaticMarkup(<FootHint inStation aboard back={{ ...back, view: 'first' }} />)).toContain('View for over the shoulder');
    }
  });

  it('stays a short while in a station, longer elsewhere', () => {
    expect(HINT_MS.station).toBe(4000);
    expect(HINT_MS.elsewhere).toBe(16000);
  });

  it('keeps the touch screen’s words beside them, with no gun in a station', () => {
    const station = renderToStaticMarkup(<FootHint inStation pad />);
    expect(station).toContain('Drag to walk, Board by the ship to get back in');
    expect(station).not.toContain('Fire');
    expect(renderToStaticMarkup(<FootHint />)).toContain('Drag to walk, Fire to shoot');
  });
});
