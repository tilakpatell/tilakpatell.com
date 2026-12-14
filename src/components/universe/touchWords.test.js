import { describe, expect, it } from 'vitest';
import { PAD_CAPS } from '../../lib/padInUse';
import { PAD_ACT } from './cargo/padAct';
import { promptOrder } from './promptOrder';
import { CHART_WORDS, EVENT, PLACE, SIGNS } from './words';

// A touch screen has no keys: a line it can meet names the control it has instead, through the same cap the
// prompts use (scene.js's keyCap: E on the keys, a pad's X, null on a touch screen).
describe('the words a touch player meets, the control named as they have it', () => {
  it('says where the pod is and how to take it: press E, press X, or tap its line', () => {
    expect(SIGNS.podLeft(null, 'E')).toMatch(/press E beside it\.$/);
    expect(SIGNS.podLeft(null, PAD_ACT.cap)).toMatch(/press X beside it\.$/);
    expect(SIGNS.podLeft(null, null)).toMatch(/tap its line beside it\.$/);
    expect(SIGNS.podLeft(null, null)).not.toMatch(/press E/);
    expect(SIGNS.podPrompt(9)).toBe('Take the cargo pod aboard · 9 units');
    expect(SIGNS.podPrompt(1)).toBe('Take the cargo pod aboard · 1 unit');
  });

  it('names the Jump button by its own label on a touch screen, J or a pad’s key otherwise', () => {
    expect(EVENT.trader('Hondo', 'Kerrow Station', 'J')).toBe('Hondo has a deal at Kerrow Station: J to go');
    expect(EVENT.trader('Hondo', 'Kerrow Station', PAD_CAPS.jump)).toBe(`Hondo has a deal at Kerrow Station: ${PAD_CAPS.jump} to go`);
    // (the button as a touch player sees it: aimed at a station, “Jump to <name>”, so “Jump” is on it; the station not said twice)
    expect(EVENT.trader('Hondo', 'Kerrow Station', null)).toBe('Hondo has a deal at Kerrow Station: tap Jump to go');
    expect(EVENT.trader('Hondo', 'Kerrow Station', null).match(/Kerrow Station/g)).toHaveLength(1);
    expect(EVENT.trader('Hondo', 'Kerrow Station', null)).not.toMatch(/\bJ to go/);
  });

  it('names the card’s Hangar and shop button, not H, with a pad or a finger', () => {
    expect(PLACE.docked('Kerrow Station', 'H')).toBe('Docked at Kerrow Station · H for the hangar and shop');
    expect(PLACE.docked('Kerrow Station', null)).toBe(`Docked at Kerrow Station · ${PLACE.hangar} on its card`);
    expect(PLACE.docked('Kerrow Station', null)).not.toMatch(/\bH for/);
  });

  it('says a tap drives the nav map’s helm on a touch screen, not W A S D', () => {
    expect(CHART_WORDS.helm.tap).toBe('Tap the chart to send the ship there');
    expect(CHART_WORDS.helm.tap).not.toMatch(/W A S D/);
  });

  it('takes a pad’s X as E everywhere, from the one cap', () => {
    expect(PAD_ACT.cap).toBe('X');
    expect(PAD_CAPS.act).toBe(PAD_ACT.cap);
  });
});

describe('the flight’s prompt line, when more than one word is up', () => {
  it('says the pod within reach before a world to fly down into, and a note before either', () => {
    expect(promptOrder({ pod: true, landable: true })).toBe('pod');
    expect(promptOrder({ note: true, pod: true, landable: true })).toBe('note');
    expect(promptOrder({ landable: true })).toBe('landable');
    expect(promptOrder({})).toBeNull();
  });
});
