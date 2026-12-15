/* global window, document */
// The party in two browsers (online-check.mjs --party): Alpha and Bravo on
// the universe map; Alpha opens the party's dialog from the online corner,
// starts a party and invites Bravo; Bravo says yes from the dialog; each
// sends a line of chat the other reads (sealed: the relay carries only
// blobs); Alpha says a quick-chat line, seen over Alpha's tag on Bravo's
// map, which is the ally green for a party mate; then in Bree, Bravo's chip
// counts Alpha as on their side and Alpha's quip floats over the ghost
// (the shot, OUT, is the evidence of that: it's drawn in the 3D).

import { waitInFrames } from './game-wait.mjs';

const press = (loc) => loc.evaluate((el) => el.click(), null, { timeout: 120000 });

// the dialog, opened from the corner's Party button (the door a visitor
// takes), on the tab asked for
async function openDialog(page, tab) {
  if (!(await page.locator('.party-dialog').count())) {
    const pill = page.locator('.universe-online-pill').first();
    if ((await pill.getAttribute('aria-expanded')) !== 'true') await press(pill);
    await press(page.locator('.universe-online-party .universe-online-act'));
    await page.locator('.party-dialog').waitFor({ timeout: 60000 });
  }
  if (tab) await press(page.locator('.party-dialog [role="tab"]', { hasText: new RegExp(`^${tab}`) }));
}
const closeDialog = async (page) => {
  if (await page.locator('.party-dialog').count()) await page.keyboard.press('Escape');
  await page.locator('.party-dialog').waitFor({ state: 'detached', timeout: 30000 }).catch(() => {});
};
// what a page's dialog lists as the party: name, present, leader
const membersOf = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.party-dialog .party-row[data-you], .party-dialog .party-row[data-mate]')].map((r) => ({
      name: r.querySelector('.party-name')?.firstChild?.textContent?.trim() ?? '',
      here: !r.hasAttribute('data-away'),
      leader: Boolean(r.querySelector('.chip')),
    })),
  );
const linesOf = (page) => page.evaluate(() => [...document.querySelectorAll('.party-dialog .party-line')].map((l) => l.textContent.replace(/\s+/g, ' ').trim()));

// Alpha set `dist` units off Bravo's nose, both held still, so Bravo's tag
// for Alpha is drawn near. Bravo is put back where it came in (`from`): the
// dialog's steps take minutes drawing in software, and a ship left flying
// all that while can end up nose to a planet, with Alpha set inside it and
// its tag hidden behind it.
const placeAlpha = async (a, b, dist, from) => {
  if (from) await b.evaluate((from) => Object.assign(window.__universeDebug.state.ship, from), from);
  const at = await b.evaluate(() => ({ ...window.__universeDebug.state.ship }));
  await b.evaluate(() => Object.assign(window.__universeDebug.state.ship, { speed: 0, pitch: 0 }));
  await a.evaluate(
    ([at, dist]) => Object.assign(window.__universeDebug.state.ship, { x: at.x - Math.sin(at.heading) * dist, y: at.y, z: at.z - Math.cos(at.heading) * dist, heading: at.heading, pitch: 0, speed: 0 }),
    [at, dist],
  );
};
// A wait's timeout, with what it last saw put after it, so a red run says
// why: what the wait itself last read (the members each dialog listed,
// Bravo's chip), then on each side the party kept (partyStore.js's tp-party:
// per key, its members by name, who leads and at what epoch; [] for none
// kept), the online corner and the dialog's words. What's read for it can
// fail too (a page gone), and then the timeout is said as it was. A wait
// that passes says how long it took (`secs`), so the green runs show how
// near their limit they came.
const saying = (a, b, last = () => ({})) => async (e) => {
  const read = async () => ({ ...(await last()), kept: await bothSides(a, b, kept), corner: await bothSides(a, b, corner), dialog: await bothSides(a, b, dialogText), view: { Alpha: await viewOf(a, 'Bravo'), Bravo: await viewOf(b, 'Alpha') } });
  const seen = await read().catch((err) => `unread: ${err.message.split('\n')[0]}`);
  throw new Error(`${e.message.split('\n')[0]}; last seen ${JSON.stringify(seen)}`);
};
// one page's client's row for the other pilot, as it holds it (client.js's
// peers): what a word from them meets as it comes in. So a dump says whether
// the side that didn't hear was holding them blocked, saw their hello name
// another party or none, or had gone without a word from them a while; and
// what that page dropped, and why (client.js's stats(): the room's stale and
// off-cell events, the party chat's lines unshown).
export const viewOf = (page, who) =>
  page
    .evaluate((who) => {
      const net = window.__universeDebug?.net?.();
      if (!net) return 'no client';
      const p = [...net.peers.values()].find((q) => q.name === who);
      if (!p) return 'not in peers';
      return { blocked: p.blocked, ally: p.ally, mate: p.mate, pt: p.pt?.slice(0, 8) ?? null, pe: p.pe ?? null, heardMsAgo: Math.round(window.performance.now() - p.seen), poses: p.snaps.length, where: p.where, dropped: net.stats?.() ?? null };
    }, who)
    .catch((err) => `unread: ${err.message.split('\n')[0]}`);
const kept = (page) =>
  page.evaluate(() => {
    try {
      // (runtime/saves.js keeps a registered key as { v, data })
      const raw = JSON.parse(window.localStorage.getItem('tp-party') ?? 'null');
      const keys = (raw && 'v' in raw ? raw.data : raw)?.keys ?? {};
      return Object.values(keys).map(({ party: p }) => ({ members: p?.members?.map((m) => m.name) ?? null, leader: p?.members?.find((m) => m.id === p.leader)?.name ?? null, epoch: p?.epoch ?? null }));
    } catch {
      return 'unreadable';
    }
  });
const corner = (page) => page.evaluate(() => document.querySelector('.universe-online-pill')?.textContent.replace(/\s+/g, ' ').trim() ?? null);
const dialogText = (page) => page.evaluate(() => document.querySelector('.party-dialog')?.textContent.replace(/\s+/g, ' ').trim().slice(0, 400) ?? null);
const bothSides = async (a, b, read) => ({ Alpha: await read(a), Bravo: await read(b) });
const secs = (t) => `${((Date.now() - t) / 1000).toFixed(0)} s`;
const tagFor = (page, who) =>
  page.evaluate((who) => {
    const tag = [...document.querySelectorAll('.universe-tag[data-on]')].find((t) => t.querySelector('b')?.textContent === who);
    if (!tag) return null;
    const q = tag.querySelector('.quip-bubble');
    return { relation: tag.dataset.relation ?? null, quip: q && !q.hidden ? q.textContent : null };
  }, who);

export async function partyCheck({ a, b, base, check, waitFor, chipText, start, out, relays }) {
  const shot = async (page, name) => out && page.screenshot({ path: `${out}/party-${name}.png`, timeout: 120000 }).catch(() => {});
  await Promise.all([a.goto(base + '/universe'), b.goto(base + '/universe')]);
  for (const p of [a, b]) await p.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship, null, { timeout: 240000 });
  // (in both pages' frames, the old 120 s a floor: ./game-wait.mjs, as the universe check's)
  await waitInFrames([a, b], () => a.evaluate(() => [...(window.__universeDebug.net()?.peers.values() ?? [])].some((p) => p.name === 'Bravo' && p.snaps.length)), 60, 'Alpha hears Bravo on the map', { floorMs: 120000 });
  console.log('ok   Alpha hears Bravo on the map');
  // (both held still where they came in, for the quip over the tag later)
  const from = await b.evaluate(() => {
    const s = window.__universeDebug.state;
    s.auto = null;
    Object.assign(s.ship, { speed: 0, pitch: 0 });
    return { x: s.ship.x, y: s.ship.y, z: s.ship.z, heading: s.ship.heading, pitch: 0, speed: 0 };
  });
  await a.evaluate(() => Object.assign(window.__universeDebug.state.ship, { speed: 0, pitch: 0 }));

  // Alpha starts a party and invites Bravo, from the dialog
  await openDialog(a, 'Party');
  await press(a.locator('.party-dialog button', { hasText: /^Start a party$/ }));
  const invite = a.locator('.party-dialog button[aria-label="Invite Bravo to your party"]');
  await invite.waitFor({ timeout: 60000 });
  await shot(a, 'invite');
  await press(invite);
  // Bravo hears the invite (the corner's dot) and says yes in the dialog
  await openDialog(b, 'Party');
  const yes = b.locator('.party-dialog button[aria-label="Join Alpha’s party"]');
  await yes.waitFor({ timeout: 60000 }).catch(saying(a, b));
  await shot(b, 'invited');
  await press(yes);
  const both = (m) => m.length === 2 && m.every((x) => x.here) && m.find((x) => x.name === 'Alpha')?.leader;
  let members = null;
  const joined = Date.now();
  const seen = await waitFor(async () => {
    const [x, y] = [await membersOf(a), await membersOf(b)];
    members = { Alpha: x, Bravo: y };
    return both(x) && both(y) ? [x, y] : null;
  }, 60000, 'both in one party, Alpha leading').catch(saying(a, b, () => ({ members })));
  check(true, `one party, both online, Alpha leads, ${secs(joined)} after the yes (of 60 s): ${JSON.stringify(seen[0])}`);
  await shot(a, 'members');

  // a line each way, read on the other side
  for (const [from, to, text] of [
    [a, b, 'Meet at the Prancing Pony'],
    [b, a, 'On my way, save me a seat'],
  ]) {
    await openDialog(from, 'Chat');
    const field = from.locator('.party-dialog .party-say .party-input');
    await field.fill(text);
    await press(from.locator('.party-dialog .party-say button[type="submit"]'));
    await openDialog(to, 'Chat');
    const got = await waitFor(async () => (await linesOf(to)).find((l) => l.includes(text)) ?? null, 60000, `the line “${text}” read on the other side`).catch(saying(a, b));
    check(Boolean(got), `chat: ${JSON.stringify(got)}`);
  }
  await shot(b, 'chat');
  // (and what crossed the relay: the chat sealed, no line of it in the clear)
  if (relays) {
    const carried = relays.contents();
    check(carried.some((c) => c.includes('psay')) && !carried.some((c) => /Prancing|save me a seat/.test(c)), `the relay carried sealed lines only (${carried.length} events)`);
  }

  // a quip from Alpha, over Alpha's tag on Bravo's map, in the ally green
  await closeDialog(b);
  await openDialog(a, 'Quick chat');
  // (said again every so often till it's seen: a line shows for six
  // seconds, and in software the tag may take longer than that to come up)
  const say = () => press(a.locator('.party-dialog .party-quips button', { hasText: /^On my way$/ }));
  await placeAlpha(a, b, 60, from);
  await say();
  let saidAt = Date.now();
  const tag = await waitFor(async () => {
    await placeAlpha(a, b, 60, from);
    const t = await tagFor(b, 'Alpha');
    if (!t?.quip && Date.now() - saidAt > 5000) {
      await say();
      saidAt = Date.now();
    }
    return t?.quip ? t : null;
  }, 120000, 'Alpha’s quip over the tag on Bravo’s map');
  check(tag.quip === 'On my way' && tag.relation === 'ally', `the tag on Bravo’s map: ${JSON.stringify(tag)}`);
  await shot(b, 'quip-map');
  await closeDialog(a);

  // in Bree: the chip counts the party mate on your side, and a quip over the ghost
  const w = '/middle-earth/bree';
  const into = Date.now();
  await Promise.all([a.goto(base + w), b.goto(base + w)]);
  let chipSeen = null;
  const chip = await waitFor(async () => {
    await Promise.all([start(a), start(b)]);
    const t = await chipText(b);
    chipSeen = t;
    return t && /ally|allies/i.test(t) ? t : null;
    // (a town warms its whole scene before it shows, nodes/stage.js's prepare: in software that is its 20 s
    // wait in each of two browsers on a runner's two cores, so the town is given five minutes, not two and a half)
  }, 300000, `${w}: Bravo’s chip counts Alpha on their side`).catch(saying(a, b, async () => ({ chip: { Bravo: chipSeen, Alpha: await chipText(a) } })));
  check(/your ally$|1 ally$/.test(chip), `${w}: Bravo’s chip ${JSON.stringify(chip)}, ${secs(into)} after both went (of 300 s)`);
  const said = await a.evaluate(() => window.dispatchEvent(new CustomEvent('tp:party', { detail: { tab: 'quick' } })));
  await a.locator('.party-dialog').waitFor({ timeout: 60000 });
  check(said, 'the dialog opens over a world (tp:party)');
  await press(a.locator('.party-dialog .party-quips button', { hasText: /^Hello$/ }));
  await closeDialog(a);
  // (the bubble is a sprite in Bree's 3D, which the shot shows; a mate's
  // quip is also a line in the online corner's feed, which is read here)
  const heard = await waitFor(() => b.evaluate(() => document.body.textContent.includes('Alpha: Hello')), 30000, 'Bravo hears Alpha’s Hello').catch(() => false);
  check(heard, `${w}: Bravo hears Alpha’s quip in Bree`);
  await b.waitForTimeout(1500);
  await shot(b, 'quip-bree');
  return { members: seen[0].length, chip };
}
