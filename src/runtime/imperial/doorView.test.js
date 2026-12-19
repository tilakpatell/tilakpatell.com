import { describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import { MAX, SHARE, createDoorView, isDoorVisible } from './doorView';

// the near room's door at z = −10, its way out along −z; the far room's at z = +10 of its own plan
const FROM = { x: 0, z: -10, out: -1 };
const TO = { x: 0, z: 10, out: 1 };
const OPENING = { half: 1.2, height: 2.6 };

const eye = (pos, look) => {
  const c = new T.PerspectiveCamera(60, 16 / 9, 0.05, 200);
  c.position.set(...pos);
  c.lookAt(...look);
  c.updateMatrixWorld(true);
  c.updateProjectionMatrix();
  return c;
};
const room = (id) => ({ id, scene: new T.Scene() });
const fakeRenderer = () => {
  const r = {
    target: null,
    clippingPlanes: [],
    shadowMap: { enabled: true },
    getRenderTarget: () => r.target,
    setRenderTarget: vi.fn((t) => { r.target = t; }),
    getSize: (v) => v.set(3840, 2160),
    getDrawingBufferSize: (v) => v.set(3840, 2160),
    clear: vi.fn(),
    render: vi.fn(),
  };
  return r;
};
const frame = (over = {}) => ({ id: 'bridge-corridor', from: FROM, to: TO, opening: OPENING, open: 1, width: 3840, height: 2160, ...over });

describe('the room beyond a door drawn at its share', () => {
  it('is drawn at a share of the frame each level, held to 1920 × 1080', () => {
    expect(SHARE).toEqual({ ultra: 0.65, high: 0.55, mid: 0.45, low: 0.35 });
    expect(MAX).toEqual([1920, 1080]);
    expect(Object.isFrozen(SHARE) && Object.isFrozen(MAX)).toBe(true);
  });

  it('draws the far room at 4K Ultra into a picture no larger than its cap', () => {
    const r = fakeRenderer();
    const view = createDoorView(r, { level: 'ultra' });
    const near = room('bridge'), far = room('corridor');
    expect(view.draw({ ...frame(), near, far, camera: eye([0, 1.6, 0], [0, 1.6, -20]) })).toBe(true);
    expect(r.render).toHaveBeenCalledTimes(1);
    expect(r.render.mock.calls[0][0]).toBe(far.scene);
    const target = r.setRenderTarget.mock.calls[0][0];
    // (65 % of 3,840 × 2,160 is 2,496 × 1,404: held to 1,920 × 1,080)
    expect([target.width, target.height]).toEqual([1920, 1080]);
    // (what was set put back: no target, the clip, the shadows)
    expect(r.target).toBe(null);
    expect(r.clippingPlanes).toEqual([]);
    expect(r.shadowMap.enabled).toBe(true);
    view.dispose();
  });

  it('draws at a low level’s own share, under the cap', () => {
    const r = fakeRenderer();
    const view = createDoorView(r, { level: 'low' });
    view.draw({ ...frame({ width: 1920, height: 1080 }), near: room('a'), far: room('b'), camera: eye([0, 1.6, 0], [0, 1.6, -20]) });
    const target = r.setRenderTarget.mock.calls[0][0];
    expect([target.width, target.height]).toEqual([672, 378]);
    view.dispose();
  });
});

describe('the room beyond a door drawn only in sight', () => {
  const pane = (view, near) => view.pane(near, 'bridge-corridor', FROM, OPENING);

  it('sees a doorway ahead, not one behind the eye, nor one passed', () => {
    const view = createDoorView(fakeRenderer());
    const near = room('bridge');
    const mesh = pane(view, near);
    expect(isDoorVisible(mesh, FROM, eye([0, 1.6, 0], [0, 1.6, -20]))).toBe(true);
    expect(isDoorVisible(mesh, FROM, eye([0, 1.6, 0], [0, 1.6, 20]))).toBe(false);
    // (past the door's plane, turned back to it: seen from behind)
    expect(isDoorVisible(mesh, FROM, eye([0, 1.6, -12], [0, 1.6, 0]))).toBe(false);
    view.dispose();
  });

  it('keeps its pane up when the doorway is open but out of sight, and draws no room behind it', () => {
    const r = fakeRenderer();
    const view = createDoorView(r);
    const near = room('bridge'), far = room('corridor');
    expect(view.draw({ ...frame(), near, far, camera: eye([0, 1.6, 0], [0, 1.6, 20]) })).toBe(false);
    expect(r.render).not.toHaveBeenCalled();
    expect(r.setRenderTarget).not.toHaveBeenCalled();
    // (a mirror's eye still finds the doorway's dark there)
    expect(pane(view, near).visible).toBe(true);
    view.dispose();
  });

  it('takes its pane down and draws nothing while the door is shut', () => {
    const r = fakeRenderer();
    const view = createDoorView(r);
    const near = room('bridge'), far = room('corridor');
    expect(view.draw({ ...frame({ open: 0 }), near, far, camera: eye([0, 1.6, 0], [0, 1.6, -20]) })).toBe(false);
    expect(r.render).not.toHaveBeenCalled();
    expect(pane(view, near).visible).toBe(false);
    view.dispose();
  });

  it('makes its pane once in the near room, and takes it out when the room is forgotten', () => {
    const view = createDoorView(fakeRenderer());
    const near = room('bridge');
    const mesh = pane(view, near);
    expect(pane(view, near)).toBe(mesh);
    expect(mesh.parent).toBe(near.scene);
    view.forget(near);
    expect(mesh.parent).toBe(null);
    expect(pane(view, near)).not.toBe(mesh);
    view.dispose();
  });
});
