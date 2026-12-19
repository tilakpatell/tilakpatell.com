import { describe, expect, it } from 'vitest';
import { createCrewMember } from './crewAi.js';
import { getCrewPrompts, HOLD_SECONDS } from './crewDialogue.js';
import { SHOWS } from '../hud/presence.js';
import { CREW_PARTS, FIGHT_WORDS, LOCK_HINT, createCrewHud, crewHudModel, offered, subtitleModel, subtitleSeconds } from './crewHud.js';

// just enough of a document for the renderer: elements, attributes, text, children
function fakeDoc() {
  let writes = 0;
  class Node {
    constructor(tag) {
      this.tag = tag;
      this.children = [];
      this.attrs = new Map();
      this.style = {};
      this.hidden = false;
      this.className = '';
      this.parent = null;
      this._text = '';
    }
    get textContent() { return this._text; }
    set textContent(v) { writes++; this._text = v; }
    append(child) { child.parent = this; this.children.push(child); }
    remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = null; }
    setAttribute(k, v) { writes++; this.attrs.set(k, String(v)); }
    getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
    removeAttribute(k) { writes++; this.attrs.delete(k); }
    all(tag) { return [this, ...this.children.flatMap((c) => c.all(tag))].filter((n) => !tag || n.tag === tag); }
  }
  return {
    createElement: (tag) => new Node(tag),
    createElementNS: (_ns, tag) => new Node(tag),
    get writes() { return writes; },
    Node,
  };
}

const officer = () => createCrewMember({ id: 'o', archetype: 'bridge_officer' });
const focusedOf = (npc) => ({ id: npc.id, name: npc.name, title: 'Bridge Officer' });
const VADER = { who: 'vader', forceReady: true };

describe('the crew HUD model', () => {
  it('is empty with nobody held', () => {
    expect(crewHudModel()).toEqual({ now: 0, state: 'calm', lockOn: null, subtitle: null });
  });

  it('names the person and their title over the four acts in slot order, with no badge and no numbers', () => {
    const npc = officer();
    const m = crewHudModel({ focused: focusedOf(npc), prompts: getCrewPrompts(npc, VADER) });
    expect(m.lockOn).toMatchObject({ active: true, name: npc.name, title: 'Bridge Officer', who: `${npc.name} · Bridge Officer` });
    expect(m.lockOn.hint).toBe(LOCK_HINT);
    expect(m.lockOn.prompts.map((p) => `${p.slot}:${p.key}${p.hold ? '…' : ''}`)).toEqual(['answer1:G', 'answer2:R…', 'answer3:F', 'answer4:Q…']);
    const text = JSON.stringify(m);
    expect(text).not.toMatch(/lock-on|NPC|Fear \d|Morale|Loyalty/i);
    expect(m.lockOn).not.toHaveProperty('readout');
    expect(m.lockOn).not.toHaveProperty('badge');
  });

  it('winds the held act’s ring, and only a held act’s', () => {
    const npc = officer();
    const prompts = getCrewPrompts(npc, VADER);
    const half = crewHudModel({ focused: focusedOf(npc), prompts, hold: { slot: 'answer2', t: HOLD_SECONDS / 2 } });
    expect(half.lockOn.prompts[1].progress).toBeCloseTo(0.5);
    const tap = crewHudModel({ focused: focusedOf(npc), prompts, hold: { slot: 'answer1', t: 1 } });
    expect(tap.lockOn.prompts[0].progress).toBe(0);
  });

  it('dims the Force acts the one meter cannot pay for, its ring how full the meter is', () => {
    const npc = officer();
    const prompts = getCrewPrompts(npc, { who: 'vader', forceReady: false });
    const m = crewHudModel({ focused: focusedOf(npc), prompts, force: { meter: 25, max: 100 } });
    const q = m.lockOn.prompts.find((p) => p.slot === 'answer4');
    expect(q).toMatchObject({ cooling: true, meter: 0.25 });
    expect(m.lockOn.prompts.find((p) => p.slot === 'answer1')).toMatchObject({ cooling: false, meter: 0 });
    // with no meter handed in, the ring is empty: nothing is worked out here
    expect(crewHudModel({ focused: focusedOf(npc), prompts }).lockOn.prompts[3].meter).toBe(0);
  });

  it('goes by presence’s table: four acts in calm and alert, help in calm alone, one act in a fight, nothing in down', () => {
    expect(CREW_PARTS).toEqual({ title: 'faces', acts: 'faces', help: 'help', act: 'voice', line: 'voice' });
    expect(Object.values(CREW_PARTS).every((part) => Object.hasOwn(SHOWS, part))).toBe(true);
    const npc = officer();
    const prompts = getCrewPrompts(npc, VADER);
    const at = (state, list = prompts) => crewHudModel({ focused: focusedOf(npc), prompts: list, state }).lockOn;
    expect(at('calm').prompts).toHaveLength(4);
    expect(at('calm').hint).toBe(LOCK_HINT);
    expect(at('alert').prompts).toHaveLength(4);
    expect(at('alert')).toMatchObject({ hint: null, title: 'Bridge Officer' });
    const long = prompts.map((p) => ({ ...p, label: 'one two three four five six seven' }));
    for (const state of ['fight', 'critical']) {
      const m = at(state, long);
      expect(m.prompts).toHaveLength(1);
      expect(m.prompts[0].label.split(' ')).toHaveLength(FIGHT_WORDS);
      expect(m).toMatchObject({ hint: null, title: '', who: npc.name, full: false });
    }
    expect(at('down')).toBeNull();
    expect(offered(prompts, 'down')).toEqual([]);
    expect(offered(prompts, 'nonsense')).toEqual([]);
    const resting = at('fight', getCrewPrompts(npc, { who: 'vader', forceReady: false }).reverse());
    expect(resting.prompts[0].cooling).toBe(false);
  });

  it('past alert shows the reply as the crew’s caption alone, and nothing in down', () => {
    const d = { speaker: 'BR-744', playerLine: 'Report.', line: 'Shields holding, my lord.', at: 0 };
    expect(subtitleModel(d, 1, 'critical')).toMatchObject({ caption: true, playerLine: null, line: 'Shields holding, my lord.' });
    expect(subtitleModel(d, 1, 'alert')).toMatchObject({ caption: false, playerLine: 'Report.' });
    expect(subtitleModel(d, 1, 'calm')).toMatchObject({ caption: false, playerLine: 'Report.' });
    expect(subtitleModel(d, 1, 'down')).toBeNull();
    expect(subtitleModel({ ...d, line: null }, 1, 'fight')).toBeNull();
  });

  it('keeps a line up long enough to read, easing in and out', () => {
    const d = { speaker: 'Bridge Officer', playerLine: 'Report.', line: 'Shields holding, my lord.', at: 10 };
    const span = subtitleSeconds('Report. Shields holding, my lord.');
    expect(subtitleModel(d, 9)).toBeNull();
    expect(subtitleModel(d, 10.1).opacity).toBeCloseTo(0.5);
    expect(subtitleModel(d, 12).opacity).toBe(1);
    expect(subtitleModel(d, 10 + span + 0.01)).toBeNull();
  });
});

describe('the crew HUD renderer', () => {
  it('draws the person’s name and title, house key caps and a ring, and no box, blur or numbers', () => {
    const doc = fakeDoc();
    const container = doc.createElement('div');
    const hud = createCrewHud(container, { doc });
    const npc = officer();
    hud.update(crewHudModel({ focused: focusedOf(npc), prompts: getCrewPrompts(npc, VADER) }));
    const keys = hud.root.all('kbd');
    expect(keys.map((k) => k.textContent)).toEqual(['G', 'R', 'F', 'Q']);
    expect(keys.every((k) => k.className === 'hud-cap')).toBe(true);
    expect(hud.root.all('circle').length).toBe(8);
    const styles = hud.root.all().map((n) => JSON.stringify(n.style)).join(' ');
    expect(styles).not.toMatch(/backdrop|blur|boxShadow|textShadow|background/i);
    const texts = hud.root.all('p').map((p) => p.textContent);
    expect(texts).toContain(`${npc.name} · Bridge Officer`);
    expect(texts.join(' ')).not.toMatch(/lock-on|Fear|Morale|Loyalty/i);
  });

  it('writes nothing when nothing changed, and hides the cluster when the lock lets go', () => {
    const doc = fakeDoc();
    const hud = createCrewHud(doc.createElement('div'), { doc });
    const npc = officer();
    const model = crewHudModel({ focused: focusedOf(npc), prompts: getCrewPrompts(npc, { who: 'piett' }) });
    hud.update(model);
    const before = doc.writes;
    hud.update(model);
    expect(doc.writes).toBe(before);
    hud.update(crewHudModel());
    expect(hud.root.children[0].hidden).toBe(true);
  });

  it('shows the player’s words in curly quotes above the speaker’s, then removes itself', () => {
    const doc = fakeDoc();
    const container = doc.createElement('div');
    const hud = createCrewHud(container, { doc });
    hud.update(crewHudModel({ dialogue: { speaker: 'Hangar Deck Officer', playerLine: 'Your report.', line: 'Fighters racked, Admiral.', at: 0 }, now: 1 }));
    const texts = hud.root.all('p').map((p) => p.textContent);
    expect(texts).toContain('“Your report.”');
    expect(hud.root.all('span').some((s) => s.textContent === 'Fighters racked, Admiral.')).toBe(true);
    hud.dispose();
    expect(container.children).toEqual([]);
  });
});
