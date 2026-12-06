/* global window, document, innerHeight */
// The map in a narrow desktop window.
import { NARROW_GRAZE, check, dotsCheck, headerAndFilms, J, namesProblems, open, out, overlayProblems, settle, smallText } from './lib.mjs';

export const narrow = async (viewport, { side = false } = {}) => {
  const size = `${viewport.width}x${viewport.height}`;
  const say = (ok, what) => check(ok, `${size}: ${what}`);
  const { ctx, page, errors } = await open(viewport);
  await settle(page, 400);
  const names = await namesProblems(page);
  say(names.meets.length === 0 && names.outside.length === 0, `names apart and inside${names.meets.length ? ` (${names.meets.slice(0, 5).join(', ')})` : ''}${names.outside.length ? ` (outside: ${names.outside.slice(0, 5).join(', ')})` : ''}`);
  const dots = dotsCheck(names.dots, viewport.width);
  say(dots.ok, `no name over another system's dot deeper than ${NARROW_GRAZE} px${dots.text}`);
  say(names.under.length === 0, `no name under the strip's board, the layers chip, the key chip or the zoom buttons${names.under.length ? ` (${names.under.slice(0, 6).join(', ')})` : ''}`);
  const meets = await overlayProblems(page);
  say(meets.length === 0, `the strip's title and board clear of the zoom row, and the layers and key${meets.length ? ` (${meets.join(', ')})` : ''}`);
  await headerAndFilms(page, say);
  const small = await smallText(page);
  say(small.length === 0, `nothing under 0.7 rem${small.length ? `: ${[...new Set(small)].slice(0, 4).join('; ')}` : ''}`);
  await page.mouse.move(2, 2); // (off the dots: no hover card in the shot)
  await settle(page, 250);
  await page.locator('.holomap-frame').screenshot({ path: `${out}/map-${size.replace(' ', '-')}-whole.png` });
  await page.locator('.holomap-legend-toggle').click();
  await settle(page, 300);
  const key = await J(page, () => {
    const p = document.querySelector('.holomap-legend-panel').getBoundingClientRect();
    const z = document.querySelector('.holomap-zoom').getBoundingClientRect();
    const m = window.__mc.map();
    return { meets: p.left < z.right && z.left < p.right && p.top < z.bottom && z.top < p.bottom, gap: p.top - z.bottom, inside: p.left >= m.left && p.right <= m.right && p.top >= m.top && p.bottom <= m.bottom };
  });
  say(!key.meets && key.inside, `the open key sits under the zoom row (${Math.round(key.gap)} px below it) and inside the map`);
  await page.locator('.holomap-legend-toggle').click();
  if (side) {
    await page.locator('.holomap-find input').fill('hoth');
    await page.keyboard.press('Enter');
    await settle(page, 800);
    const r = await J(page, () => {
      const j = document.querySelector('.holomap-jump').getBoundingClientRect();
      const s = document.querySelector('.holomap-side').getBoundingClientRect();
      const f = document.querySelector('.holomap-frame');
      return { jt: j.top, jb: j.bottom, st: s.top, sb: s.bottom, frameScroll: f.scrollTop + f.scrollLeft, vh: innerHeight };
    });
    say(r.jt >= r.st - 0.5 && r.jb <= r.sb + 0.5 && r.jb <= r.vh, `the side panel shows the jump button without scrolling (side ${Math.round(r.st)}-${Math.round(r.sb)}, jump ${Math.round(r.jt)}-${Math.round(r.jb)}, window ${r.vh})`);
    say(r.frameScroll === 0, 'the whole frame is not scrolled');
    await page.screenshot({ path: `${out}/map-${size}-side.png` });
  }
  say(errors.length === 0, `no errors${errors.length ? ` (${[...new Set(errors)].slice(0, 3).join('; ')})` : ''}`);
  await ctx.close();
};
