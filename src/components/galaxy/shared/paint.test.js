import { describe, expect, it } from 'vitest';
import { paintedKind, wearPaint } from './paint';

describe('a crew kind’s paint, for a world off the galaxy’s', () => {
  it('knows Vader’s file at every cut, and no kind without paint', () => {
    for (const url of ['/models/galaxy/bf2017/crew/vader.glb', '/models/galaxy/bf2017/crew/vader.lod1.glb', '/models/galaxy/bf2017/crew/vader.ultra.glb', 'https://assets.example/abc123/models/galaxy/bf2017/crew/vader.glb']) expect(paintedKind(url), url).toBe('vader');
    for (const url of ['/models/galaxy/bf2017/crew/stormtrooper.glb', '/models/galaxy/crew/vader.glb', '/models/galaxy/surface/vader.glb', '/models/galaxy/bf2017/crew/vaderish.glb', null, undefined, '']) expect(paintedKind(url), String(url)).toBeNull();
  });

  it('watches the one model for its paint, and dresses nobody else', () => {
    const seen = [];
    const watch = (model, kind) => seen.push([model, kind]);
    const model = {};
    expect(wearPaint(model, '/models/galaxy/bf2017/crew/vader.lod1.glb', { watch })).toBe('vader');
    expect(wearPaint({}, '/models/galaxy/bf2017/crew/stormtrooper.glb', { watch })).toBeNull();
    expect(wearPaint(null, '/models/galaxy/bf2017/crew/vader.glb', { watch })).toBe('vader');
    expect(seen).toEqual([[model, 'vader']]);
  });
});
