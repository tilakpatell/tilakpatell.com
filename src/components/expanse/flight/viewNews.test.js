import { describe, expect, it } from 'vitest';
import { firstNow, listen, setFirst, turn } from './viewNews';

describe('viewNews', () => {
  it('opens behind, turns to first person and back, and tells who listens', () => {
    setFirst(false);
    let heard = 0;
    const off = listen(() => heard++);
    expect(firstNow()).toBe(false);
    turn();
    expect(firstNow()).toBe(true);
    expect(heard).toBe(1);
    // (set to what it is already: nobody is told)
    setFirst(true);
    expect(heard).toBe(1);
    turn();
    expect(firstNow()).toBe(false);
    expect(heard).toBe(2);
    off();
    turn();
    expect(heard).toBe(2);
    setFirst(false);
  });
});
