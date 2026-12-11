// RELAY=fake node scripts/online-check.mjs --grid. Two profiles in the music courtyard:
// Alpha opens Play from the roster and Bravo answers on a landscape tablet.
export const GRID_WORLD = '/music';

export async function gridCheck({ a, b, base, check }) {
  await Promise.all([a, b].map((page) => page.goto(base + GRID_WORLD, { waitUntil: 'domcontentloaded' })));
  await Promise.all([a, b].map(async (page) => {
    const load = page.getByRole('button', { name: 'Load the courtyard' });
    await page.locator('.mw').or(load).first().waitFor({ timeout: 90000 });
    if (await load.isVisible()) await load.click();
    await page.locator('.mw-chip').filter({ hasText: /[1-9]\d* listeners? here/ }).waitFor({ timeout: 240000 });
  }));
  check(true, 'Both visitors see another listener in the courtyard');
  const card = (page) => page.locator('.play-card[data-pack="grid"]');
  await a.locator('.universe-online-pill').first().click({ timeout: 90000 });
  await a.locator('.universe-online-party button').click();
  await a.getByRole('tab', { name: 'Play' }).click();
  await card(a).getByRole('button', { name: 'Challenge Bravo' }).click({ timeout: 90000 });
  await b.locator('.party-call[data-pack="grid"]').getByRole('button', { name: 'Accept' }).tap();

  const alpha = card(a).getByRole('group', { name: 'Board against Bravo' });
  const bravo = card(b).getByRole('group', { name: 'Board against Alpha' });
  await Promise.all([alpha.waitFor(), bravo.waitFor()]);
  check(await bravo.locator('button:disabled').count() === 9, 'Bravo accepted on the tablet and waits for Alpha to open');
  const turns = [
    [alpha, 1, 1, 'X'],
    [bravo, 2, 1, 'O'],
    [alpha, 1, 2, 'X'],
    [bravo, 2, 2, 'O'],
    [alpha, 1, 3, 'X'],
  ];
  for (const [board, row, column, mark] of turns) {
    const name = `Row ${row}, column ${column}`;
    const cell = board.getByRole('button', { name, exact: true });
    if (board === bravo) await cell.tap();
    else await cell.click();
    await Promise.all([alpha, bravo].map((side) => side.getByRole('button', { name: `${name}, ${mark}`, exact: true }).waitFor()));
  }
  await Promise.all([card(a).getByText('You won', { exact: true }).waitFor(), card(b).getByText('Alpha won', { exact: true }).waitFor()]);
  const closed = await Promise.all([alpha, bravo].map((board) => board.locator('button:disabled').count()));
  check(closed.every((n) => n === 9), 'Both boards show the same five moves and stop on Alpha’s winning row');
}
