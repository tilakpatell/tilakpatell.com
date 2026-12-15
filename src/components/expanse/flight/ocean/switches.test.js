import { describe, expect, it } from 'vitest';
import { SEA_ASTRA, SEA_OWN, seaSwitches } from './switches';

describe('the sea’s switches', () => {
  it('is the sea’s own with nothing asked, and Astra’s whole set by its name', () => {
    expect(seaSwitches('')).toBe(SEA_OWN);
    expect(seaSwitches('?quality=high')).toBe(SEA_OWN);
    expect(seaSwitches('?sea=astra')).toBe(SEA_ASTRA);
    expect(SEA_ASTRA).toEqual({ cascades: 2, foam: 'astra', fresnel: 'schlick', glint: 'astra' });
  });

  it('takes them one at a time, and ignores a word it does not know', () => {
    expect(seaSwitches('?sea=cascades:2')).toEqual({ ...SEA_OWN, cascades: 2 });
    expect(seaSwitches('?quality=low&sea=foam:astra,fresnel:schlick')).toEqual({ ...SEA_OWN, foam: 'astra', fresnel: 'schlick' });
    expect(seaSwitches('?sea=cascades:9,foam:soap,tide:high')).toEqual(SEA_OWN);
  });
});
