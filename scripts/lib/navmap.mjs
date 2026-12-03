/* global document */
// The nav map's chart, read in a browser check: is the ship's marker on it,
// inside its circle, and what does the readout under it say. Any check that
// flies somewhere calls it at each step (navmap-check.mjs does; the endless
// universe's flight check is to):
//   const { drawn, inside, edge, readout } = await shipOnChart(page)
// It presses M if the map isn't open, waits for the marker, and closes the
// map again with Escape if it opened it.

export async function shipOnChart(page, { timeout = 60000 } = {}) {
  const opened = !(await page.$('.navmap'));
  if (opened) {
    await page.keyboard.press('m');
    await page.waitForSelector('.navmap', { timeout });
  }
  await page.waitForSelector('.navmap-ship', { timeout }).catch(() => null);
  const out = await page.evaluate(() => {
    const ship = document.querySelector('.navmap-ship');
    const chart = document.querySelector('.navmap-chart')?.getBoundingClientRect();
    const readout = document.querySelector('.navmap-readout')?.textContent ?? null;
    if (!ship || !chart) return { drawn: false, inside: false, edge: false, readout };
    const b = ship.querySelector('.navmap-ship-halo').getBoundingClientRect();
    // (inside: on the stage, the chart's whole box, since 2026-11-30; it was a circle)
    const x = b.left + b.width / 2;
    const y = b.top + b.height / 2;
    return { drawn: true, inside: x >= chart.left - 2 && x <= chart.right + 2 && y >= chart.top - 2 && y <= chart.bottom + 2, edge: ship.hasAttribute('data-edge'), readout };
  });
  if (opened) {
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.navmap'), null, { timeout }).catch(() => null);
  }
  return out;
}

// where the ship's marker is from the chart's focus, in px (null with none):
// the point the chart is centred on, which the stage says in data-focus (the
// panels over it leave its middle elsewhere), or its middle without one
export const shipFromMiddle = (page) =>
  page.evaluate(() => {
    const ship = document.querySelector('.navmap-ship .navmap-ship-halo');
    const el = document.querySelector('.navmap-chart');
    const chart = el?.getBoundingClientRect();
    if (!ship || !chart) return null;
    const b = ship.getBoundingClientRect();
    const [fx, fy] = el.dataset.focus?.split(',').map(Number) ?? [chart.width / 2, chart.height / 2];
    return [b.left + b.width / 2 - (chart.left + fx), b.top + b.height / 2 - (chart.top + fy)];
  });

// the readout's sector for a point, as the chart writes it (lib/space/address.js's 120,000 cubes)
export const sectorWords = ({ x, y, z }) => `Sector ${[x, y ?? 0, z].map((v) => String(Math.round(v / 120000) + 0).replace('-', '−')).join(', ')} · `;
