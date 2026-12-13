import { describe, expect, it } from 'vitest';
import { createOutbox } from './contactPost';

describe('the post room’s outbox', () => {
  it('keeps the tube you are at, and hands the scene each word sent once, in order', () => {
    const o = createOutbox();
    expect(o.picked()).toBe(null);
    o.pick('github');
    expect(o.picked()).toBe('github');
    o.send('github');
    o.send('email');
    expect(o.take()).toEqual(['github', 'email']);
    expect(o.take()).toEqual([]);
  });

  it('keeps no more than a few unsent, the newest', () => {
    const o = createOutbox();
    for (let i = 0; i < 12; i++) o.send(i % 2 ? 'email' : 'linkedin');
    expect(o.take().length).toBe(6);
  });
});
