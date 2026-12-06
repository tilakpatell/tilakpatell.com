import { describe, expect, it } from 'vitest';
import { THINGS } from './words';

describe('the line said as a thing comes in reach', () => {
  it('names the key the player holds, E unless told, and none on a touch screen', () => {
    expect(THINGS.prompt('mine', 'Aleba Belt')).toBe('E: Mine · Aleba Belt');
    expect(THINGS.prompt('mine', 'Aleba Belt', 'rich', 'X')).toBe('X: Mine · Aleba Belt · rich');
    expect(THINGS.prompt('salvage', 'Hulk 7', null, null)).toBe('Salvage · Hulk 7'); // (a touch screen: no key)
  });
});
