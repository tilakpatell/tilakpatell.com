/* global window */
// Hogwarts, for scripts/cast-world-check.mjs: the duelling club against
// Malfoy, fought to its end (won or lost, either is remembered); leave; come
// back, the club again, and he opens on how the last duel went
// (rules/remember.js's DUEL_CALLBACKS) instead of his first line.
// (sorted already, and on the lawn: the arrival is a first visit's, and holds the lessons while it plays)
export const route = '#/hogwarts?at=lawn';
export const before = () => {
  if (!window.localStorage.getItem('tp-hogwarts')) window.localStorage.setItem('tp-hogwarts', JSON.stringify({ v: 1, data: { arrived: 1, house: 'gryffindor', sorted: 1 } }));
};
export const ready = () => Boolean(window.__HOGWARTS__) && window.__RUNTIME__?.status === 'on';

async function duel(page, toTheEnd) {
  await page.evaluate(() => window.__HOGWARTS__.lesson('duel'));
  await page.waitForFunction(() => window.__HOGWARTS__.lessons()?.id === 'duel', null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  // (his first line comes with the duel's first step)
  if (!toTheEnd) {
    await page.waitForFunction(() => window.__HOGWARTS__.lessons()?.said?.length > 0, null, { timeout: 60000 });
    return page.evaluate(() => window.__HOGWARTS__.lessons().said);
  }
  // a spell a beat, Stupefy and Expelliarmus in turn, until someone has two rounds
  for (let i = 0; i < 400; i++) {
    const s = await page.evaluate(() => window.__HOGWARTS__.lessons());
    if (s?.over) return s;
    await page.evaluate((n) => window.__HOGWARTS__.cast(n % 2 ? 'stupefy' : 'expelliarmus'), i);
    await page.waitForTimeout(450);
  }
  throw new Error('the duel did not end');
}

export async function meet(page) {
  const s = await duel(page, true);
  return { id: 'hogwarts:malfoy', name: `Malfoy, ${s.winner === 'you' ? 'beaten' : 'the winner'} ${s.wins.you}–${s.wins.foe}` };
}

export async function again(page) {
  const said = await duel(page, false);
  return page.evaluate(async (heard) => {
    const { DUEL_CALLBACKS } = await import('/src/components/hogwarts/rules/remember.js');
    return { said: heard, expect: DUEL_CALLBACKS.filter((r) => r.concept === 'start').map((r) => r.say[0][1]) };
  }, said);
}
