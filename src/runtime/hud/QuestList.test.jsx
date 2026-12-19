import { afterEach, describe, expect, it, vi } from 'vitest';
import QuestList from './QuestList';
import { mountHudDom } from './fixtures/domHarness';

let dom;
afterEach(async () => {
  await dom?.done();
  dom = null;
});

const QUESTS = [{ id: 'a', name: 'Find the gate', open: true, where: 'Square' }];

describe('QuestList focus and Escape behaviour', () => {
  it('moves focus to Close on open and restores focus to the trigger when closed while focus is still inside', () => {
    dom = mountHudDom();
    const opener = dom.doc.createElement('button');
    dom.doc.body.appendChild(opener);
    opener.focus();

    const onClose = vi.fn();
    dom.render(<QuestList quests={QUESTS} onClose={onClose} />);
    const closeBtn = dom.host.querySelector('.hud-list .hud-btn');
    expect(dom.doc.activeElement).toBe(closeBtn);

    // unmount while focus is still on the Close button inside QuestList
    dom.render(null);
    expect(dom.doc.activeElement).toBe(opener);
  });

  it('does not steal focus back if focus moved elsewhere before unmount', () => {
    dom = mountHudDom();
    const opener = dom.doc.createElement('button');
    const other = dom.doc.createElement('button');
    dom.doc.body.appendChild(opener);
    dom.doc.body.appendChild(other);
    opener.focus();

    dom.render(<QuestList quests={QUESTS} onClose={() => {}} />);
    other.focus();
    dom.render(null);
    expect(dom.doc.activeElement).toBe(other);
  });

  it('closes unconditionally on Escape even when padMenu is false', () => {
    dom = mountHudDom();
    const onClose = vi.fn();
    dom.render(<QuestList quests={QUESTS} onClose={onClose} padMenu={false} />);
    const closeBtn = dom.host.querySelector('.hud-list .hud-btn');

    const ev = dom.keyDown(closeBtn, 'Escape');
    expect(ev.defaultPrevented).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stands aside when a modal dialog sits above it on window Escape', () => {
    dom = mountHudDom();
    const modal = dom.doc.createElement('div');
    modal.setAttribute('aria-modal', 'true');
    dom.doc.body.appendChild(modal);

    const onClose = vi.fn();
    dom.render(<QuestList quests={QUESTS} onClose={onClose} />);
    dom.keyDown(dom.doc.body, 'Escape');
    expect(onClose).not.toHaveBeenCalled();
  });
});
