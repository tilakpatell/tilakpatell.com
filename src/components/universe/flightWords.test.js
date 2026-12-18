import { describe, expect, it } from 'vitest';
import { DEFAULTS } from './controls';
import { settingWords } from './flightWords';

describe('the flight settings’ words by the hands flying', () => {
  it('keeps the keys’ words on a keyboard, as they were', () => {
    expect(settingWords(false, DEFAULTS)).toEqual({ adLegend: 'A and D', adHint: 'As in Battlefront: roll over, then pull the nose round', throttleHint: 'Hold W to go, let go to coast to a stop' });
    expect(settingWords(false, { ...DEFAULTS, throttle: 'set', ad: 'strafe' }).throttleHint).toMatch(/^Tap W and S/);
  });

  it('names A and D Side to side by touch, its Strafe the rocker, and the throttle the stick’s', () => {
    const w = settingWords(true, { ...DEFAULTS, ad: 'strafe', throttle: 'set' });
    expect(w.adLegend).toBe('Side to side');
    expect(w.adHint).toContain('◀ ▶ rocker');
    expect(w.throttleHint).toMatch(/^Drag up or back to nudge a speed the ship holds/);
    expect(settingWords(true, DEFAULTS).throttleHint).toBe('Drag up to go, let go to coast to a stop');
  });

  it('says by touch that the stick sets no speed with Drag up and down on Nose', () => {
    expect(settingWords(true, { ...DEFAULTS, throttle: 'set', dragUp: 'pitch' }).throttleHint).toMatch(/stick sets no speed/);
  });
  it('names the keys by the caps it is handed, a changed key or a layout’s own', () => {
    const cap = (id) => ({ throttleUp: 'Z', throttleDown: 'S', rollLeft: 'Q', rollRight: 'D' })[id];
    expect(settingWords(false, DEFAULTS, cap)).toMatchObject({ adLegend: 'Q and D', throttleHint: 'Hold Z to go, let go to coast to a stop' });
    expect(settingWords(false, { ...DEFAULTS, throttle: 'set' }, cap).throttleHint).toMatch(/^Tap Z and S/);
  });
});
