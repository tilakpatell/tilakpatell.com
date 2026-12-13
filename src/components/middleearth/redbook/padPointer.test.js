import { it, expect, vi } from 'vitest';
import { createBookPointer } from './padPointer';

it('picks the hovered point, looks without moving the pointer and drains menu input', () => {
  const world = { hover: vi.fn(), tap: vi.fn(), drag: vi.fn(), turn: vi.fn() };
  const cursor = vi.fn(), read = createBookPointer();
  const step = (pad, tapped = {}, blocked = false) => read(pad, tapped, blocked, 0.1, world, cursor);
  step({});
  step({ rx: 1 });
  step({ rt: true }, { rt: true });
  expect(world.tap.mock.calls[0]).toEqual(world.hover.mock.calls[0]);
  step({ lt: true, rx: -1 });
  expect(world.drag).toHaveBeenCalled();
  expect(world.hover).toHaveBeenCalledTimes(1);
  step({ rb: true }, { rb: true }, true);
  step({ rb: true }, { rb: true });
  expect(world.turn).not.toHaveBeenCalled();
  step({});
  step({ rb: true }, { rb: true });
  expect(world.turn).toHaveBeenCalledWith(1);
});
