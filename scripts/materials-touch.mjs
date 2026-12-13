/* global document */
// A finger's floor in the materials' panels, for scripts/materials-check.mjs (health/RULES.md's UI: a
// touch target at least 44 px each way): every button a dock's Market tab draws (its rows' Sell, Buy,
// Dump one, a family's chip, the works, the jobs' Take it) and every one in the flight menu's Cargo
// tab, measured as drawn, under a coarse pointer. Each is checked with `check`; a picture each.
//
// touchFloor({ page, scope, what, size, check }) → { least, count, small: [labels] }: scope a CSS
//   selector for the panel; what its name in the line said

export async function touchFloor({ page, scope, what, size, check }) {
  const got = await page.evaluate((sel) => {
    const out = [];
    for (const root of document.querySelectorAll(sel))
      for (const b of root.querySelectorAll('button')) {
        const r = b.getBoundingClientRect();
        if (!r.width || !r.height || !b.checkVisibility()) continue;
        out.push({ label: (b.textContent || b.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 24), w: r.width, h: r.height });
      }
    return out;
  }, scope);
  const small = got.filter((b) => b.w < 43.5 || b.h < 43.5);
  const least = got.length ? Math.min(...got.map((b) => Math.min(b.w, b.h))) : 0;
  check(got.length > 0 && !small.length, `${size.name}: every button in ${what} at least 44 px each way (${got.length} buttons, the least ${Math.round(least)} px${small.length ? `; under: ${small.slice(0, 6).map((b) => `${b.label} ${Math.round(b.w)}×${Math.round(b.h)}`).join(', ')}` : ''})`);
  return { least, count: got.length, small: small.map((b) => b.label) };
}
