import { describe, expect, it } from 'vitest';
import { TO_PAGE, TO_WORKER, isMessage, message } from './protocol';

describe('the cutscene’s messages', () => {
  it('names every message the page and the worker send each other', () => {
    expect(TO_WORKER).toEqual(['start', 'size', 'choose', 'ready', 'failed', 'skip', 'hide', 'show', 'stop']);
    expect(TO_PAGE).toEqual(['up', 'beat', 'dissolve', 'done', 'error']);
  });

  it('every message name round-trips through isMessage', () => {
    for (const type of [...TO_WORKER, ...TO_PAGE]) {
      const m = message(type, { ms: 400 });
      expect(m).toEqual({ type, ms: 400 });
      expect(isMessage(m), type).toBe(true);
      // (as postMessage hands it over: a structured clone)
      expect(isMessage(structuredClone(m)), type).toBe(true);
    }
  });

  it('and nothing else does', () => {
    const others = [null, undefined, 'start', 7, [], ['start'], {}, { type: 'nope' }, { type: 'START' }, { kind: 'start' }, { type: 'toString' }, { type: 'constructor' }, { type: ['start'] }];
    for (const m of others) expect(isMessage(m), JSON.stringify(m)).toBe(false);
  });
});
