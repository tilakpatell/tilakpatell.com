import { describe, expect, it } from 'vitest';
import { showFlight } from './hands';

const el = (text = '0') => {
  let writes = 0;
  let t = text;
  return {
    get textContent() {
      return t;
    },
    set textContent(v) {
      writes++;
      t = v;
    },
    get writes() {
      return writes;
    },
  };
};

describe('the cruiser’s readouts', () => {
  it('write its height in metres and its speed in km/h to the nearest 2, only when they change', () => {
    const alt = el();
    const kmh = el();
    const s = { flying: true, c: { y: 41.6, speed: 10 } };
    showFlight(s, alt, kmh);
    expect(alt.textContent).toBe('42');
    expect(kmh.textContent).toBe('36');
    showFlight({ ...s, c: { y: 41.9, speed: 10.2 } }, alt, kmh);
    expect(alt.writes).toBe(1);
    expect(kmh.writes).toBe(1);
  });
  it('read nought on foot, and leave a readout that isn’t there alone', () => {
    const alt = el('12');
    showFlight({ flying: false, c: { y: 30, speed: 5 } }, alt, null);
    expect(alt.textContent).toBe('0');
  });
});
