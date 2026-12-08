/* global window */
// Run against a dev server or the production build with vite preview.
// BASE=http://127.0.0.1:5173 CHROMIUM=/path/to/chromium node scripts/phone-entry-check.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { findChromium } from './lib/chromium.mjs';
import { DEVICES } from './lib/devices.mjs';

const base = process.env.BASE ?? 'http://127.0.0.1:5173';
const browser = await chromium.launch({ executablePath: findChromium() ?? undefined });
const navigation = { waitUntil: 'domcontentloaded', timeout: 120000 };
const card = (page) => page.getByRole('dialog', { name: /needs a bigger screen/i });
const homeLink = (page) => page.getByRole('link', { name: /universe of 3D worlds/i });
// Module names in dev and hashed Vite chunks in a build. Classic pages share
// some data with the map, so look for the actual route entries and 3D assets.
const worldRequest = /\/(?:src\/pages|assets)\/(?:Front|Universe|Fly|Galaxy(?:Mission|Surface)?|Battlefront|Dickansh|StreamView|Minecraft|Launch|WorldGate)(?:[-.]|$)|\/(?:models|hdri|packs|eagler|battlefront\/engine)\/|\.(?:glb|gltf|ktx2|wasm)$/i;

async function context(id, viewport) {
  const d = DEVICES.find((device) => device.id === id);
  const screen = { width: d.width, height: d.height };
  return browser.newContext({ viewport: viewport ?? screen, screen, hasTouch: Boolean(d.touch), isMobile: Boolean(d.touch), userAgent: d.ua });
}

async function phone(id) {
  const ctx = await context(id);
  try {
    const leaked = new Set();
    ctx.on('request', (request) => {
      const path = new URL(request.url()).pathname;
      if (worldRequest.test(path)) leaked.add(path);
    });
    await ctx.addInitScript(() => {
      window.sessionStorage.setItem('tp-universe-phone', 'on');
      window.localStorage.setItem('tp-start', '"universe"');
    });
    const page = await ctx.newPage();
    await page.goto(`${base}/?universe=on`, navigation);
    await homeLink(page).waitFor();
    assert.equal(new URL(page.url()).hash, '#/home');
    assert.equal(await card(page).count(), 0);

    await homeLink(page).click();
    await card(page).getByRole('button', { name: 'Keep reading' }).click();
    assert.equal(new URL(page.url()).hash, '#/home');

    // A shared or typed deep link, a nested generated flight, hidden routes and
    // the hash-query variant of the former override.
    const routes = [
      '/UnIvErSe?universe=on', '/galaxy/hoth/surface', '/dickansh', '/stream', '/battlefront/hoth',
      '/fly/e:0,0:0:0', // planet flight
    ];
    for (const route of routes) {
      await page.goto('about:blank');
      await page.goto(`${base}/?universe=on#${route}`, navigation);
      await card(page).waitFor();
      await page.waitForURL((url) => url.hash === '#/home');
      assert.equal(await page.locator('.universe-page, .fly-stage, iframe').count(), 0, route);
    }
    await card(page).getByRole('button', { name: 'Keep reading' }).click();
    await homeLink(page).waitFor();
    await page.goto(`${base}/#/worlds`, navigation);
    await page.getByRole('heading', { name: 'Worlds', exact: true }).waitFor();
    await page.evaluate(() => window.dispatchEvent(new Event('tp:cockpit')));
    await card(page).getByRole('button', { name: 'Keep reading' }).click();
    assert.equal(new URL(page.url()).hash, '#/worlds');
    assert.equal(await page.getByRole('button', { name: 'Install', exact: true }).count(), 0);
    // A world asked for in code (the terminal's command, as ⌘K's): the card,
    // the page under it kept, not swapped for the gate's redirect and back
    await page.goto(`${base}/#/terminal`, navigation);
    const prompt = page.locator('main input').first();
    await prompt.fill('whoami');
    await prompt.press('Enter');
    await page.getByText('whoami', { exact: false }).first().waitFor();
    await prompt.fill('moria');
    await prompt.press('Enter');
    await card(page).waitFor();
    assert.equal(new URL(page.url()).hash, '#/terminal');
    assert.ok(await page.getByText('Speak, friend', { exact: false }).count(), `${id}: the terminal kept its lines`);
    await card(page).getByRole('button', { name: 'Keep reading' }).click();
    assert.deepEqual([...leaked], [], `${id} requested a world entry or asset`);
    console.log(`ok   ${id}: Classic, bigger-screen card, no world entry or asset requested`);
  } finally {
    await ctx.close();
  }
}

async function supported(id, viewport) {
  const ctx = await context(id, viewport);
  try {
    // The flat map is also a Universe entry. It works without a GPU in CI.
    await ctx.addInitScript(() => {
      window.localStorage.setItem('tp-start', '"universe"');
      window.localStorage.setItem('tp-intro', '1');
      window.localStorage.setItem('tp-3d', 'off');
    });
    const page = await ctx.newPage();
    await page.goto(`${base}/#/universe`, navigation);
    await page.locator('.universe-page').waitFor();
    assert.equal(await card(page).count(), 0);
    console.log(`ok   ${id}: Universe opens at ${page.viewportSize().width}px`);
  } finally {
    await ctx.close();
  }
}

try {
  for (const id of ['phone', 'phone-small', 'phone-landscape']) await phone(id);
  await supported('tablet-portrait');
  await supported('desktop', { width: 390, height: 844 });
} finally {
  await browser.close();
}
