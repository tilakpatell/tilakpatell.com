import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { testPage } from '../../../runtime/hud/flight/testDom.js';

// (the HUD's cost, combat UI, 7798525322: the gunner's HUD is mounted while you fly and drawn once, then written
// through its ref by ride.js; re-rendered with the map, it drew every crew face again, about 21 components a commit)
let faces = 0;
vi.mock('../Faces.jsx', () => ({ default: () => (faces++, null) }));
const { default: GunnerHud } = await import('./GunnerHud.jsx');

let page = null;
afterEach(async () => {
  await page?.done();
  page = null;
  faces = 0;
});

describe('the gunner’s HUD, rendered', () => {
  it('draws once and not again when the map round it renders', async () => {
    page = testPage();
    const ref = { current: null };
    let set = null;
    const Map = () => {
      const [n, setN] = useState(0);
      set = setN;
      return (
        <div data-n={n}>
          <GunnerHud hudRef={ref} />
        </div>
      );
    };
    await page.render(<Map />);
    const once = faces;
    for (let i = 1; i <= 5; i++) await page.act(() => set(i));
    expect(once).toBeGreaterThan(0);
    expect(faces).toBe(once);
    // (still there for ride.js to write into when a seat is taken)
    expect(ref.current?.attrs?.class).toBe('gunner-hud');
  });
});
