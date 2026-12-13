/* global window, document */
// Bob-omb Ridge, for scripts/cast-world-check.mjs: into the course, up to the
// king on his summit (he taunts), and down there in the fight (his to
// remember as the one who put you down); leave; come back, up to him again,
// and he taunts by how the last fight went (rules/remember.js's
// KING_CALLBACKS) instead of his first taunt.
export const route = '#/dot-matrix/64';
export const before = () => window.localStorage.setItem('tp-intro', '1');
// (the route opens on the giant N64's own page: the tribute is a button away)
export const enter = async (page) => {
  await page.getByRole('button', { name: /play the fan tribute/i }).first().click({ timeout: 120000 });
};
const W = () => (window.__RUNTIME__?.current?.module?.id === 'mario64' ? window.__RUNTIME__.current.world : null);
export const ready = new Function(`const w = (${W.toString()})(); return Boolean(w) && window.__RUNTIME__?.status === 'on';`);

const game = (page, fn, arg) => page.evaluate(([w, f, a]) => new Function('g', 'a', f)(new Function(`return (${w})()`)().game, a), [W.toString(), fn, arg]);
const until = (page, cond) => page.waitForFunction(([w, c]) => { const x = new Function(`return (${w})()`)(); return Boolean(x) && new Function('g', `return ${c}`)(x.game); }, [W.toString(), cond], { timeout: 600000, polling: 250 });

// to the summit, beside the king: his taunt, read off the dialog
async function summit(page) {
  await page.keyboard.press('Enter');
  await until(page, "g.mode === 'play'");
  await page.evaluate((w) => new Function(`return (${w})()`)().debug.enterCourse('bobomb'), W.toString());
  await until(page, "g.areaId === 'bobomb' && g.mode === 'play' && !document.querySelector('.m64-fade[data-on]')");
  await game(page, "const k = g.actors.find((a) => a.type === 'king'); g.mario.pos.x = k.pos.x + 700; g.mario.pos.y = k.pos.y + 50; g.mario.pos.z = k.pos.z; g.mario.vel = { x: 0, y: 0, z: 0 };");
  await until(page, "g.mode === 'dialog'");
  return game(page, 'return g.dialogs[0]?.text ?? null');
}

export async function meet(page) {
  const taunt = await summit(page);
  // past his words, and down on his summit
  for (let i = 0; i < 6; i++) {
    if ((await game(page, 'return g.mode')) === 'play') break;
    await page.keyboard.press('Enter');
    await page.waitForTimeout(600);
  }
  await game(page, 'g.mario.health = 0;');
  await until(page, "g.mode === 'dead'");
  await page.waitForTimeout(500);
  return { id: 'mario64:kingbobomb', name: `King Bob-omb, who said “${taunt}”` };
}

export async function again(page) {
  const taunt = await summit(page);
  return page.evaluate(async (said) => {
    const { KING_CALLBACKS } = await import('/src/components/mario64/rules/remember.js');
    return { said: [said], expect: KING_CALLBACKS.map((r) => r.say[0][1]) };
  }, taunt);
}
