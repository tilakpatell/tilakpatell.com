import { PerspectiveCamera, Scene } from 'three';
import { expect, it, vi } from 'vitest';
import { createLessons } from './lessons';

it('offers a touch action to call and mount the school broom, then hands control to flight', async () => {
  const fly = vi.fn();
  let objective;
  const lessons = createLessons({
    scene: new Scene(),
    camera: new PerspectiveCamera(),
    rt: {},
    house: {},
    fly,
    tell(type, data) {
      if (type === 'objective') objective = data;
    },
  });
  await lessons.start('flying', { p: [0, 0, 0], yaw: 0 });
  expect(objective.action).toBe(true);
  lessons.act(true);
  lessons.act(false);
  expect(objective).toMatchObject({ text: 'E · Get on the broom', action: true });
  lessons.step(0.4, {}, {});
  lessons.act(true);
  lessons.act(false);
  expect(fly).toHaveBeenCalledOnce();
  expect(objective.action).toBe(false);
  lessons.dispose();
});

it('keeps the classroom action available through a timed hold and releases it on completion', async () => {
  const tell = vi.fn();
  const lessons = createLessons({ scene: new Scene(), camera: new PerspectiveCamera(), house: {}, rt: {}, tell });
  await lessons.start('transfiguration', { p: [0, 0, 0], yaw: 0 }, { room: 'transfiguration' });
  for (let stage = 1; stage <= 4; stage++) {
    expect(tell.mock.calls.filter(([type]) => type === 'objective').at(-1)[1].action).toBe(true);
    lessons.act(true);
    lessons.step(1.5, {}, {});
    expect(lessons.state().holding).toBe(true);
    lessons.act(false);
    expect(lessons.state()).toMatchObject({ stage, holding: false });
  }
  expect(tell).toHaveBeenCalledWith('objective', { id: 'transfiguration', text: null, action: false });
  lessons.dispose();
});
