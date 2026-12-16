import { describe, expect, it } from 'vitest';
import { newestToast } from './flightToast';

describe('the flight’s one toast', () => {
  it('shows nothing with nothing said', () => {
    expect(newestToast()).toBeNull();
    expect(newestToast({ toast: { key: 1, text: '' }, life: null, event: null })).toBeNull();
  });

  it('shows the newest of the page’s toast, the life’s news and an event as it starts', () => {
    const toast = { key: 100, text: 'Too low: back up you go.', bad: true };
    const life = { text: 'Patrol inbound', at: 200 };
    const event = { id: 'storm', line: 'A dust storm is rolling in.', at: 300 };
    expect(newestToast({ toast, life, event })).toEqual({ key: 'event:storm', text: 'A dust storm is rolling in.' });
    expect(newestToast({ toast, life })).toEqual({ key: 'life:200', text: 'Patrol inbound' });
    expect(newestToast({ toast: { ...toast, key: 400 }, life, event })).toEqual({ ...toast, key: 400 });
  });

  it('leaves a quake’s reading to its own line', () => {
    expect(newestToast({ event: { id: 'q', line: 'Simulated quake', at: 5, reading: { phase: 'P' } } })).toBeNull();
  });
});
