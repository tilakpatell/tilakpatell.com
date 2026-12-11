/* global window, document */
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const base = process.env.BASE || 'http://127.0.0.1:5173';
const flat = process.env.FLAT === '1';
const games = [
  ['workshop', 'repulsor', 'Suit up'], ['lawn', 'lawn', 'Lift the hammer'],
  ['range', 'trickshot', 'Pick up the bow'], ['operations', 'widow', 'Go in'],
  ['training', 'ricochet', /Room 1,/], ['gate', 'thwip', 'Swing'],
  ['hangar', 'tesseract', 'Fly leg 1'], ['lab', 'smash', 'Hulk out'],
];
const browser = await chromium.launch({ executablePath: process.env.CHROME || chromium.executablePath(), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const failed = [];
try {
  for (const [slug, game, start] of games.filter(([, id]) => (!flat || ['widow','ricochet'].includes(id)) && (!process.env.ONLY || process.env.ONLY.split(',').includes(id)))) {
    const page = await browser.newPage({ viewport: { width: 1100, height: 780 } });
    try {
      await page.addInitScript(([game, flat]) => {
        for (const [k,v] of Object.entries({ 'tp-intro': 1, 'tp-start': 'classic', 'tp-tour': 'skipped', 'tp-worlds': 'load', 'tp-software': 'on', ['tp-hq-3d-'+game]: flat ? 'off' : 'on' })) localStorage.setItem(k, JSON.stringify(v));
        window.testPad = { connected: true, mapping: 'standard', index: 0, id: 'Xbox One Controller', axes: [0,0,0,0], buttons: Array.from({length:17},()=>({pressed:false,value:0})) };
        Object.defineProperty(navigator, 'getGamepads', {value:()=>[window.testPad]});
        window.handledKeys = [];
        window.addEventListener('keydown', e => {
          if (e.target.matches('.hq-screen') && e.defaultPrevented) window.handledKeys.push({key:e.key, user:e.isTrusted});
        });
      }, [game, flat]);
      await page.goto(base + '/?quality=low#/avengers/' + slug, {waitUntil:'domcontentloaded'});
      const button = page.getByRole('button', {name:start,exact:typeof start==='string'}).last();
      await button.waitFor({timeout:120000});
      if (!flat) await page.waitForFunction(()=>document.querySelector('.hq-canvas[data-on]'),null,{timeout:100000});
      const setButton=(n,b)=>page.evaluate(([n,b])=>{window.testPad.buttons[n]={pressed:b,value:Number(b)};},[n,b]);
      // Position focus on the named mission entrance, then start through the
      // ordinary shell and exercise the game's real keyboard and pad handlers.
      await button.focus();
      await page.waitForTimeout(350);
      await setButton(0,true);
      await page.waitForFunction(()=>Boolean(document.querySelector('.hq-full[data-pad-keys]')),null,{timeout:10000});
      await setButton(0,false);
      await page.waitForTimeout(250);
      const key = game === 'smash' ? 'ArrowUp' : ' ';
      for (const [index,id] of ['Xbox One Controller','DualSense Wireless Controller'].entries()) {
        await page.evaluate(([i,id])=>{window.testPad.index=i; window.testPad.id=id;window.handledKeys=[];window.dispatchEvent(new Event('gamepadconnected'));},[index,id]);
        await page.waitForTimeout(300);
        await setButton(0,true);
        await page.waitForFunction(key=>window.handledKeys.some(e=>e.key===key&&!e.user),key,{timeout:4500});
        if (game === 'repulsor') {
          assert.equal(await page.evaluate(() => window.__HQ__.repulsor.state.input.firing), true);
        }
        await setButton(0,false);
        await page.waitForTimeout(175);
        if (game === 'repulsor') {
          assert.equal(await page.evaluate(() => window.__HQ__.repulsor.state.input.firing), false);
        }
        await page.keyboard.press(game === 'smash' ? 'ArrowLeft' : 'ArrowRight');
        await page.waitForFunction(()=>window.handledKeys.some(e=>e.user),null,{timeout:3000});
        console.log('PASS',game,id,'mission action and keyboard handoff');
      }
      const pause = page.locator('[data-pad-pause]');
      if (await pause.count()) {
        await setButton(9,true);
        await page.waitForFunction(()=>document.querySelector('[data-pad-pause]')?.getAttribute('aria-pressed')==='true',null,{timeout:5000});
        await setButton(9,false);
        await pause.click();
        await page.waitForFunction(()=>document.querySelector('[data-pad-pause]')?.getAttribute('aria-pressed')==='false');
        console.log('PASS',game,'controller pause and mouse resume');
      }
    } catch (error) {
      failed.push(game);
      console.error('FAIL',game,error.message,await page.locator('body').innerText({timeout:2000}).then(s=>s.slice(0,1000)).catch(()=>''));
    } finally {await page.close();}
  }
} finally {await browser.close();}
assert.deepEqual(failed,[]);
