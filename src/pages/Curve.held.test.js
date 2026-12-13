import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { heldProgress, setHeldProgress } from '../components/hyperspace3d/timeline';

// The portal ride into the Curve holds in its vortex till the Curve has
// drawn (curve/ready.js); a long hold shows the Curve's loading as a thin
// line, as the galaxy's does (hyperspace3d/scene.js's progressLine), if the
// page hands it on. Read from the page's source, as its skin's test does.
describe('the Curve’s loading, on the held ride’s thin line', () => {
  const src = readFileSync(new URL('./Curve.jsx', import.meta.url), 'utf8');

  it('hands its progress on, and all of it once it is up', () => {
    expect(src).toMatch(/setHeldProgress\(status === 'on' \? 1 : progress\.value\)/);
  });

  it('says nothing more of it once it is gone', () => {
    expect(src).toMatch(/useEffect\(\(\) => \(\) => setHeldProgress\(null\), \[\]\)/);
    setHeldProgress(0.4);
    expect(heldProgress()).toBe(0.4);
    setHeldProgress(null);
    expect(heldProgress()).toBeNull();
  });
});
