import { describe, expect, it } from 'vitest';
import { onPadInUse, padInUse, setPadInUse } from './padInUse';

describe('whether a controller is flying the ship', () => {
  it('is no as it comes, and tells its listeners only when it changes', () => {
    expect(padInUse()).toBe(false);
    const heard = [];
    const off = onPadInUse((v) => heard.push(v));
    setPadInUse(true);
    setPadInUse(true);
    setPadInUse(false);
    off();
    setPadInUse(true);
    expect(heard).toEqual([true, false]);
    expect(padInUse()).toBe(true);
    setPadInUse(false);
  });
});
