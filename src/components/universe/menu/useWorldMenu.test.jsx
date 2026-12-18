import { afterEach, describe, expect, it } from 'vitest';
import { letGo } from '../../../runtime/look';
import { mountHudDom } from '../../../runtime/hud/fixtures/domHarness';
import { useWorldMenu } from './useWorldMenu';

let dom;
afterEach(async () => {
  await dom?.done();
  dom = null;
});

function Harness({ enabled = true, lockEscape = true, out }) {
  const menu = useWorldMenu({ enabled, lockEscape });
  out.current = menu;
  return <div data-open={menu.open ? '1' : '0'} />;
}

describe('useWorldMenu single-press Escape under pointer lock', () => {
  it('opens the world menu in one press when pointer lock drops unasked', () => {
    dom = mountHudDom();
    const canvas = dom.doc.createElement('canvas');
    dom.doc.body.appendChild(canvas);
    const out = { current: null };

    dom.render(<Harness out={out} />);
    expect(out.current.open).toBe(false);

    // lock pointer
    dom.doc.pointerLockElement = canvas;
    dom.fireDoc('pointerlockchange');
    expect(out.current.open).toBe(false);

    // browser releases pointer lock on Escape (no keydown dispatched)
    dom.doc.pointerLockElement = null;
    dom.fireDoc('pointerlockchange');
    expect(out.current.open).toBe(true);
  });

  it('does not open the menu on a programmatic letGo release', () => {
    dom = mountHudDom();
    const canvas = dom.doc.createElement('canvas');
    dom.doc.body.appendChild(canvas);
    const out = { current: null };

    dom.render(<Harness out={out} />);
    dom.doc.pointerLockElement = canvas;
    dom.fireDoc('pointerlockchange');

    dom.act(() => letGo(dom.doc));
    expect(out.current.open).toBe(false);
  });

  it('stands aside when disabled, lockEscape is false, busy or another modal is open', () => {
    dom = mountHudDom();
    const canvas = dom.doc.createElement('canvas');
    dom.doc.body.appendChild(canvas);
    const out = { current: null };

    // lockEscape: false
    dom.render(<Harness lockEscape={false} out={out} />);
    dom.doc.pointerLockElement = canvas;
    dom.fireDoc('pointerlockchange');
    dom.doc.pointerLockElement = null;
    dom.fireDoc('pointerlockchange');
    expect(out.current.open).toBe(false);

    // busy (html[data-playing])
    dom.render(<Harness lockEscape={true} out={out} />);
    dom.doc.documentElement.dataset.playing = 'cybertron';
    dom.doc.pointerLockElement = canvas;
    dom.fireDoc('pointerlockchange');
    dom.doc.pointerLockElement = null;
    dom.fireDoc('pointerlockchange');
    expect(out.current.open).toBe(false);
    delete dom.doc.documentElement.dataset.playing;

    // another modal up
    const modal = dom.doc.createElement('div');
    modal.setAttribute('aria-modal', 'true');
    dom.doc.body.appendChild(modal);
    dom.doc.pointerLockElement = canvas;
    dom.fireDoc('pointerlockchange');
    dom.doc.pointerLockElement = null;
    dom.fireDoc('pointerlockchange');
    expect(out.current.open).toBe(false);
  });
});
