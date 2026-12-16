// The owner’s stations’ scenes (home/homeScene.js, home/projectsScene.js)
// hand the quality level in force on to the stage, so Ultra is built at
// Ultra’s row and not at the renderer tier’s (which says high there).
import { describe, expect, it, vi } from 'vitest';

const { createStationScene } = vi.hoisted(() => ({ createStationScene: vi.fn(() => ({})) }));
vi.mock('./station/scene', () => ({ createStationScene }));

describe.each([
  ['home', () => import('./homeScene')],
  ['projects', () => import('./projectsScene')],
])('the %s station’s scene', (id, load) => {
  it('stages its station at the level in force', async () => {
    const { createScene } = await load();
    createStationScene.mockClear();
    createScene({ tier: 'high', detail: 'ultra', things: { solids: [], spots: [] }, add: (o) => o, stage: {}, keep() {} });
    expect(createStationScene).toHaveBeenCalledTimes(1);
    expect(createStationScene.mock.calls[0][0]).toMatchObject({ tier: 'high', detail: 'ultra' });
    expect(createStationScene.mock.calls[0][0].stand.id).toBe(id);
  });
});
