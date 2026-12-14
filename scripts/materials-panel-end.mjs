/* global document */
// The dock panel's list scrolled to its end, for scripts/materials-check.mjs: the panel's last button clears its
// exits bar (“Classic site · Start over”, held at the panel's foot as it scrolls), so the last row's chips are
// pressed, not the bar. Its picture each size.
//
// checkPanelEnd({ page, size, check, shot }) (shot(name): a picture to the evidence)

export async function checkPanelEnd({ page, size, check, shot }) {
  const end = await page.evaluate(() => {
    const panel = document.querySelector('.universe-panel:has(.universe-market)');
    if (!panel) return null;
    panel.scrollTop = panel.scrollHeight;
    return true;
  });
  if (!end) return check(false, `${size.name}: the dock's panel, to scroll to its end`);
  await page.waitForTimeout(400);
  const got = await page.evaluate(() => {
    const panel = document.querySelector('.universe-panel:has(.universe-market)');
    const bar = panel.querySelector('.universe-exits')?.getBoundingClientRect();
    const buttons = [...panel.querySelectorAll('.universe-market button')].filter((b) => b.getBoundingClientRect().height > 0);
    const last = buttons.at(-1)?.getBoundingClientRect();
    return { bar: bar && Math.round(bar.top), last: last && Math.round(last.bottom), what: buttons.at(-1)?.textContent.trim().slice(0, 30), atEnd: Math.abs(panel.scrollHeight - panel.clientHeight - panel.scrollTop) <= 1 };
  });
  check(got.atEnd && got.bar != null && got.last != null && got.last <= got.bar, `${size.name}: scrolled to its end, the panel's last button (“${got.what}”) clears its exits bar (its foot ${got.last} px, the bar from ${got.bar} px)`);
  await shot(`panel-end-${size.name}`);
}
