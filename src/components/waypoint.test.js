import { expect, it, vi } from 'vitest';
import { waypointReader } from './waypoint';

it('moves skipped waypoints with their section and remeasures them on a new width', () => {
  const read = waypointReader();
  const box = { left: 10, top: 100, width: 360 };
  const section = { getBoundingClientRect: () => box };
  const rect = vi.fn(() => ({ left: 20, top: 170 }));
  const stop = { closest: () => section, offsetParent: section, getBoundingClientRect: rect };
  expect(read(stop)).toMatchObject({ left: 20, top: 170 });
  read.visibility({ target: section, skipped: true });
  box.top += 100;
  expect(read(stop)).toMatchObject({ left: 20, top: 270 });
  expect(rect).toHaveBeenCalledTimes(1);
  box.width = 420;
  read(stop);
  expect(rect).toHaveBeenCalledTimes(2);
  read.visibility({ target: section, skipped: false });
  stop.offsetParent = null;
  expect(read(stop)).toBeNull();
});
