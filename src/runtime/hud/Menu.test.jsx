import { afterEach, describe, expect, it, vi } from 'vitest';
import Menu, { MenuItem } from './Menu';
import { mountHudDom } from './fixtures/domHarness';

vi.mock('../../lib/audio', () => ({
  voicesOn: () => true,
  setVoicesOn: vi.fn(),
  onVoicesChange: () => () => {},
}));

let dom;
afterEach(async () => {
  await dom?.done();
  dom = null;
});

describe('HUD Menu keyboard and focus behaviour', () => {
  it('does not pull focus back to the trigger button when Controls opens the guide', () => {
    dom = mountHudDom();
    const opened = [];
    dom.win.addEventListener('tp:guide', () => {
      opened.push(true);
      // simulate the guide taking focus when opened
      const guideFocus = dom.doc.createElement('button');
      dom.doc.body.appendChild(guideFocus);
      guideFocus.focus();
    });

    dom.render(<Menu voices={false} renderer={false} />);
    const trigger = dom.host.querySelector('.hud-btn');
    trigger.focus();
    dom.click(trigger);

    const controlsBtn = dom.host.querySelector('[aria-keyshortcuts="?"]');
    expect(controlsBtn).toBeTruthy();
    controlsBtn.focus();
    dom.click(controlsBtn);

    expect(opened).toEqual([true]);
    expect(dom.host.querySelector('.hud-menu-list')).toBeNull();
    expect(dom.doc.activeElement).not.toBe(trigger);
  });

  it('restores focus to the trigger when an ordinary MenuItem closes the menu', () => {
    dom = mountHudDom();
    const ran = vi.fn();
    dom.render(
      <Menu voices={false} controls={false} renderer={false}>
        <MenuItem onClick={ran}>Reset camera</MenuItem>
      </Menu>,
    );
    const trigger = dom.host.querySelector('.hud-btn');
    dom.click(trigger);

    const item = dom.host.querySelector('.hud-menu-list button');
    item.focus();
    dom.click(item);

    expect(ran).toHaveBeenCalledTimes(1);
    expect(dom.host.querySelector('.hud-menu-list')).toBeNull();
    expect(dom.doc.activeElement).toBe(trigger);
  });

  it('supports ArrowDown, ArrowUp, Home and End navigation from trigger and inside the list', () => {
    dom = mountHudDom();
    dom.render(
      <Menu voices={false} renderer={false}>
        <MenuItem onClick={() => {}}>First</MenuItem>
        <MenuItem onClick={() => {}}>Second</MenuItem>
      </Menu>,
    );
    const trigger = dom.host.querySelector('.hud-btn');
    trigger.focus();

    dom.keyDown(trigger, 'ArrowDown');
    const items = dom.host.querySelectorAll('.hud-menu-list button');
    expect(items).toHaveLength(3); // First, Second, Controls
    expect(dom.doc.activeElement).toBe(items[0]);

    dom.keyDown(items[0], 'ArrowDown');
    expect(dom.doc.activeElement).toBe(items[1]);

    dom.keyDown(items[1], 'End');
    expect(dom.doc.activeElement).toBe(items[2]);

    dom.keyDown(items[2], 'ArrowDown');
    expect(dom.doc.activeElement).toBe(items[0]);

    dom.keyDown(items[0], 'ArrowUp');
    expect(dom.doc.activeElement).toBe(items[2]);

    dom.keyDown(items[2], 'Home');
    expect(dom.doc.activeElement).toBe(items[0]);
  });

  it('closes cleanly when focus moves outside the menu', () => {
    dom = mountHudDom();
    const outside = dom.doc.createElement('button');
    dom.doc.body.appendChild(outside);

    dom.render(<Menu voices={false} renderer={false} />);
    const trigger = dom.host.querySelector('.hud-btn');
    dom.click(trigger);
    expect(dom.host.querySelector('.hud-menu-list')).toBeTruthy();

    dom.act(() => outside.focus());
    expect(dom.host.querySelector('.hud-menu-list')).toBeNull();
    expect(dom.doc.activeElement).toBe(outside);
  });

  it('closes on Escape and returns focus to the trigger button', () => {
    dom = mountHudDom();
    dom.render(<Menu voices={false} renderer={false} />);
    const trigger = dom.host.querySelector('.hud-btn');
    dom.click(trigger);
    const controlsBtn = dom.host.querySelector('.hud-menu-list button');
    controlsBtn.focus();

    dom.keyDown(controlsBtn, 'Escape');
    expect(dom.host.querySelector('.hud-menu-list')).toBeNull();
    expect(dom.doc.activeElement).toBe(trigger);
  });
});
