import { afterEach, describe, expect, it } from 'vitest';
import { onPhotos, publish, worldPhotos } from './photostore';

afterEach(() => publish([]));

describe('the photo store', () => {
  it('starts empty, and tells each listener of a new list until it stops', () => {
    expect(worldPhotos()).toEqual([]);
    const heard = [];
    const stop = onPhotos((l) => heard.push(l.length));
    const list = [{ url: 'blob:1' }];
    publish(list);
    expect(worldPhotos()).toBe(list);
    publish(list);
    stop();
    publish([]);
    expect(heard).toEqual([1]);
  });
  it('reads anything but a list as none', () => {
    publish([{ url: 'blob:1' }]);
    publish(null);
    expect(worldPhotos()).toEqual([]);
  });
});
