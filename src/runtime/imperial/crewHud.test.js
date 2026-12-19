import { describe, expect, it } from 'vitest';
import { createCrewMember } from './crewAi.js';
import { getCrewPrompts, HOLD_SECONDS } from './crewDialogue.js';
import { FIGHT_WORDS, FORCE_COOLDOWN, LOCK_BADGE, createCrewHud, crewHudModel, subtitleModel, subtitleSeconds } from './crewHud.js';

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
const focusedOf = (npc) => ({ id: npc.id, name: npc.name, title: 'Bridge watch', mood: npc.mood, meters: npc.meters });

describe('the crew HUD model', () => {
  it('is empty with nobody held', () => {
    expect(crewHudModel()).toEqual({ now: 0, fight: 'calm', lockOn: null, subtitle: null });
  });

  it('says the lock-on is held, and lists the four keys in order with their holds', () => {
    const npc = officer();
    const m = crewHudModel({ focused: focusedOf(npc), prompts: getCrewPrompts(npc, { who: 'vader', forceReady: true }) });
    expect(m.lockOn).toMatchObject({ active: true, badge: LOCK_BADGE, name: npc.name, title: 'Bridge watch' });
    expect(m.lockOn.hint).toMatch(/Force/);
    expect(m.lockOn.prompts.map((p) => `${p.key}${p.hold ? '…' : ''}`)).toEqual(['G', 'R…', 'F', 'Q…']);
    expect(m.lockOn.readout).toMatch(/^Fear \d+ · Morale \d+ · Loyalty \d+$/);
  });

  it('winds the held key’s ring, and only a held key’s', () => {
    const npc = officer();
    const prompts = getCrewPrompts(npc, { who: 'vader', forceReady: true });
    const half = crewHudModel({ focused: focusedOf(npc), prompts, hold: { key: 'R', t: HOLD_SECONDS / 2 } });
    expect(half.lockOn.prompts[1].progress).toBeCloseTo(0.5);
    const tap = crewHudModel({ focused: focusedOf(npc), prompts, hold: { key: 'G', t: 1 } });
    expect(tap.lockOn.prompts[0].progress).toBe(0);
  });

  it('dims the Force acts while the Force rests, the ring showing what is left', () => {
    const npc = officer();
    const prompts = getCrewPrompts(npc, { who: 'vader', forceReady: true });
    const m = crewHudModel({ focused: focusedOf(npc), prompts, now: 3, force: { readyAt: 3 + FORCE_COOLDOWN / 2 } });
    const q = m.lockOn.prompts.find((p) => p.key === 'Q');
    expect(q.cooling).toBe(true);
    expect(q.cooldown).toBeCloseTo(0.5);
    expect(m.lockOn.prompts.find((p) => p.key === 'G').cooling).toBe(false);
  });

  it('in a fight or on red alert keeps one key, six words at most and no help', () => {
    const npc = officer();
    const prompts = getCrewPrompts(npc, { who: 'vader', forceReady: true });
    const calm = crewHudModel({ focused: focusedOf(npc), prompts, fight: 'calm' });
    expect(calm.lockOn.prompts).toHaveLength(4);
    expect(calm.lockOn.hint).toBeTruthy();
    for (const fight of ['fight', 'critical']) {
      const m = crewHudModel({ focused: focusedOf(npc), prompts: prompts.map((p) => ({ ...p, label: 'one two three four five six seven' })), fight });
      expect(m.lockOn.prompts).toHaveLength(1);
      expect(m.lockOn.prompts[0].label.split(' ')).toHaveLength(FIGHT_WORDS);
      expect(m.lockOn).toMatchObject({ hint: null, readout: '', title: '', pressed: true, badge: LOCK_BADGE });
    }
    const resting = crewHudModel({ focused: focusedOf(npc), prompts: getCrewPrompts(npc, { who: 'vader', forceReady: false }).reverse(), fight: 'fight' });
    expect(resting.lockOn.prompts[0].cooling).toBe(false);
  });

  it('in a fight shows the reply as the crew’s caption alone', () => {
    const d = { speaker: 'BR-744', playerLine: 'Report.', line: 'Shields holding, my lord.', at: 0 };
    expect(subtitleModel(d, 1, 'critical')).toMatchObject({ caption: true, playerLine: null, line: 'Shields holding, my lord.' });
    expect(subtitleModel(d, 1, 'calm')).toMatchObject({ caption: false, playerLine: 'Report.' });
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
  it('draws the lock-on with house key caps and a ring, and no box or blur', () => {
    const doc = fakeDoc();
    const container = doc.createElement('div');
    const hud = createCrewHud(container, { doc });
    const npc = officer();
    hud.update(crewHudModel({ focused: focusedOf(npc), prompts: getCrewPrompts(npc, { who: 'vader', forceReady: true }) }));
    const keys = hud.root.all('kbd');
    expect(keys.map((k) => k.textContent)).toEqual(['G', 'R', 'F', 'Q']);
    expect(keys.every((k) => k.className === 'hud-cap')).toBe(true);
    expect(hud.root.all('circle').length).toBe(8);
    const styles = hud.root.all().map((n) => JSON.stringify(n.style)).join(' ');
    expect(styles).not.toMatch(/backdrop|blur|boxShadow|textShadow|background/i);
    expect(hud.root.all('p').some((p) => p.textContent === LOCK_BADGE)).toBe(true);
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
