/* global window */
// Two students duelling at Hogwarts, in two browsers (online-check.mjs
// --duel; docs/superpowers/specs/2026-12-03-hogwarts-spellbook-and-duels-
// design.md §2): both sorted and on the lawn five metres apart, facing; Alpha
// opens Play from the Menu's "Duel a student near you" and challenges Bravo; Bravo accepts from
// the notice; they duel, Alpha firing and Bravo shielding now and then, until
// one has two rounds; both must read the same result, mirrored, and each
// spellbook must have it in its record. OUT has a picture from each side
// mid-duel, and of the challenge.

const press = (loc) => loc.evaluate((el) => el.click(), null, { timeout: 120000 });
const SAVE = JSON.stringify({ v: 1, data: { arrived: 1, house: 'gryffindor', sorted: 1, grimoire: { found: ['fulgur', 'murus', 'vinculum'] } } });
const duel = (page) => page.evaluate(() => window.__HOGWARTS_DUEL__?.()?.view ?? null);

export async function duelCheck({ a, b, base, check, waitFor, out }) {
  for (const p of [a, b]) {
    await p.context().addInitScript((s) => {
      window.localStorage.setItem('tp-hogwarts', s);
      window.localStorage.setItem('tp-sound', 'off');
      window.localStorage.setItem('tp-3d', 'on');
    }, SAVE);
    await p.goto(`${base}/hogwarts?at=lawn`, { waitUntil: 'domcontentloaded' });
  }
  for (const p of [a, b]) await p.waitForFunction(() => window.__HOGWARTS__ && window.__RUNTIME__?.status === 'on' && window.__HOGWARTS_DUEL__?.(), null, { timeout: 600000 });
  // five metres apart on the lawn, facing (the walk's yaw 0 looks down −z)
  await a.evaluate(() => window.__HOGWARTS__.place(196, -14, Math.PI));
  await b.evaluate(() => window.__HOGWARTS__.place(196, -9, 0));
  const near = await waitFor(() => a.evaluate(() => (window.__HOGWARTS_DUEL__?.()?.view?.near ?? []).find((p) => p.name === 'Bravo') ?? null), 180000, 'Alpha sees Bravo near');
  check(Boolean(near) && near.d < 12, `Alpha sees Bravo near enough to challenge (${near?.d} m)`);
  // Alpha: the Menu's "Duel a student near you" (Play, in the party's dialog), then Challenge on Bravo's row
  await press(a.locator('.hogwarts-menu .hud-btn'));
  await press(a.getByRole('button', { name: 'Duel a student near you' }));
  const row = a.locator('.party-dialog .party-row', { hasText: 'Bravo' }).locator('button', { hasText: /^(Challenge|Again)$/ });
  await row.waitFor({ timeout: 60000 });
  await press(row);
  await a.keyboard.press('Escape');
  // Bravo: the notice, and Accept
  const accept = b.locator('.party-call[data-pack="duel"] button', { hasText: 'Accept' });
  await accept.waitFor({ timeout: 90000 });
  if (out) await b.screenshot({ path: `${out}/duel-challenge-Bravo.png` });
  await press(accept);
  const on = await waitFor(
    () =>
      a.evaluate(() => {
        const d = window.__HOGWARTS_DUEL__?.()?.view?.duel;
        return d?.phase === 'on' && window.performance.now() > d.start ? d.foe.name : null;
      }),
    90000,
    'the duel on',
  );
  check(on === 'Bravo', 'the duel is on, Alpha against Bravo');
  // (the chip: what the players chip, the Online tab's party line and the corner show of a pack)
  const chip = await a.evaluate(() => window.__HOGWARTS_DUEL__?.()?.view?.chip ?? null);
  check(/^Duel \d–\d · Bravo$/.test(chip ?? ''), `the duel's chip, for the Online tab's party line and the players chip (${chip})`);
  // Alpha fires; Bravo shields now and then; a picture from each side with a bolt in the air
  const until = Date.now() + 150000;
  let result = null;
  // (a Vinculum each, on 3, slow: each side pictured with its own in the air, as software draws a frame a second or so)
  const flying = (p) => p.evaluate(() => window.__HOGWARTS__.world.grimoire.duelists.state().bolts > 0);
  const picture = async (who, p) => {
    if (!out) return;
    await waitFor(() => flying(p), 5000, `${who} draws the bolt`).catch(() => {});
    await p.screenshot({ path: `${out}/duel-${who}.png` });
  };
  for (let i = 0; Date.now() < until; i++) {
    await a.evaluate((k) => window.__HOGWARTS__.cast(k === 0 ? 'alohomora' : k % 3 === 2 ? 'leviosa' : 'stupefy'), i);
    if (i === 0) await picture('Alpha', a);
    if (i === 2) {
      await b.evaluate(() => window.__HOGWARTS__.cast('alohomora'));
      await picture('Bravo', b);
    } else if (i % 4 === 1) await b.evaluate(() => window.__HOGWARTS__.cast('protego'));
    await a.waitForTimeout(1300);
    const [va, vb] = [await duel(a), await duel(b)];
    if (va?.result && vb?.result) {
      result = { a: va.result, b: vb.result };
      break;
    }
  }
  check(Boolean(result), `the duel came to an end for both (${JSON.stringify(result)})`);
  if (result) {
    check(result.a.won !== result.b.won, 'one won and one lost');
    check(result.a.score === result.b.score.split('–').reverse().join('–'), `the same score, mirrored (${result.a.score} and ${result.b.score})`);
    const rec = await Promise.all([a, b].map((p) => p.evaluate(() => window.__HOGWARTS__.world.grimoire.view().players)));
    check(rec[0].won + rec[0].lost === 1 && rec[1].won + rec[1].lost === 1, `each spellbook has it in its record (${JSON.stringify(rec)})`);
    if (out) {
      await a.waitForTimeout(500);
      await a.screenshot({ path: `${out}/duel-over-Alpha.png` });
    }
  }
  return { near: near?.d ?? null, result };
}
