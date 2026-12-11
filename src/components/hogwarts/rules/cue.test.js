import { describe, expect, it } from 'vitest';
import { paced } from './cue';

describe('Hogwarts prepared under a cutscene', () => {
  it('held, it prepares at half its slice: two frames a wait', async () => {
    let frames = 0;
    let held = true;
    const wait = paced(async () => (frames += 1), () => held);
    await wait();
    expect(frames).toBe(2);
    held = false;
    await wait();
    expect(frames).toBe(3);
  });
});
