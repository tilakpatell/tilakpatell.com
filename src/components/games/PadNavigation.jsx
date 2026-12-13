import { useEffect, useRef, useState } from 'react';
import { readPad } from './pad';
import { backOf, createPadNavigationState, nextFocus, restartAt, tabStep } from './padFocusNavigation';
import PadKeyboard from './PadKeyboard.jsx';
import { isTextField } from './padText';
import { activePadModal } from './padModal';
import { createControlConversation } from './padConversation';
import './padNavigation.css';

const SELECTOR = 'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable]';
const INTERVAL = 50;

function controls(root) {
  return [...root.querySelectorAll(SELECTOR)].filter((el) => {
    if (el.disabled || (el.tabIndex < 0 && !(el.isContentEditable && !el.hasAttribute('tabindex')) && el.getAttribute('role') !== 'tab' && !el.matches('.hud-screen-cell')) || el.closest('[inert], [aria-hidden="true"]') || !el.getClientRects().length) return false;
    const style = getComputedStyle(el);
    return style.visibility !== 'hidden' && style.display !== 'none';
  });
}

// React tracks value assignments; invoking the native setter makes the input
// event observable to controlled range and select fields as a user's change.
function scrollTarget(root, active) {
  for (let el = root.contains(active) ? active : root; el && el !== document; el = el.parentElement) {
    const style = getComputedStyle(el);
    if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight) return el;
    if (el === root) break;
  }
  if (root !== document) return [...root.querySelectorAll('*')].find((el) => {
    const style = getComputedStyle(el);
    return /(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight;
  }) ?? root;
  return window;
}

function adjust(el, by) {
  if (el?.tagName === 'SELECT') {
    const options = [...el.options];
    let i = el.selectedIndex;
    do { i += by; } while (i >= 0 && i < options.length && options[i].disabled);
    if (i < 0 || i >= options.length) return;
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, options[i].value);
  } else if (el?.tagName === 'INPUT' && el.type === 'range') {
    const step = el.step === 'any' ? 1 : Number(el.step) || 1;
    const min = el.min === '' ? 0 : Number(el.min);
    const max = el.max === '' ? 100 : Number(el.max);
    const value = Math.min(max, Math.max(min, Number(el.value) + by * step));
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, String(value));
  } else return;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

// A page's gameplay owns the pad unless a modal is up. The station's counter
// already has its own pad navigation and is deliberately left to that dialog.
export default function PadNavigation({ pageControls, scenePointer = false }) {
  const [keyboardField, setKeyboardField] = useState(null);
  const keyboardOpen = useRef(false);
  keyboardOpen.current = Boolean(keyboardField);
  const allowed = useRef(pageControls);
  allowed.current = pageControls;
  useEffect(() => {
    let timer = null;
    const navigation = createPadNavigationState();
    const aiming = createPadNavigationState();
    const social = createControlConversation();
    let hold = null;
    const space = (el, type) => el.dispatchEvent(new KeyboardEvent(type, { key: ' ', code: 'Space', bubbles: true, cancelable: true }));
    const release = () => {
      if (!hold) return;
      const { el } = hold;
      hold = null;
      space(el, 'keyup');
    };
    const reset = () => { release(); navigation(null, null, 0); aiming(null, null, 0); social.reset(); };
    const tick = () => {
      if (document.hidden || (document.hasFocus && !document.hasFocus())) { reset(); return; }
      const pad = readPad();
      if (!pad) { reset(); return; }
      const modal = activePadModal();
      const activeElement = document.activeElement;
      const gameOwner = activeElement?.closest('.mw-stage, .gb[role="application"]') || (activeElement?.matches('.trench-screen, .dt-screen[data-phase="running"]') ? activeElement : null);
      if (modal?.matches('.stall-dialog') || (gameOwner && (!modal || modal.contains(gameOwner))) || (!modal && !allowed.current)) { reset(); return; }
      const root = modal ?? document;
      const list = controls(root);
      const active = document.activeElement;
      if (hold && (!pad.a || hold.index !== pad.index || hold.root !== root || hold.el !== active || !list.includes(active))) release();
      const { pressed, direction: next, move, scroll } = navigation(pad, root, performance.now());
      const character = !modal && list.includes(active) && active.hasAttribute('data-pad-conversation') ? active : null;
      if (social.step(pad, character)) {
        release();
        document.documentElement.dataset.padNavigation = '';
        return;
      }
      // (a bumper on a tabbed dialog, the flight menu's: the next tab or the one before, as its arrows from the tabs)
      if (modal && (pressed.lb || pressed.rb)) {
        const strip = modal.querySelector('[role="tablist"]'); // (its own tabs, the first row: not a tab's own pages)
        const tabs = list.filter((el) => el.getAttribute('role') === 'tab' && el.closest('[role="tablist"]') === strip);
        const to = tabStep(tabs.length, tabs.findIndex((el) => el.getAttribute('aria-selected') === 'true'), pressed.rb ? 1 : -1);
        if (to >= 0) {
          tabs[to].click();
          tabs[to].focus();
        }
      }
      if (move) {
        if ((next === 'left' || next === 'right') && (active?.matches('input[type="range"], select'))) adjust(active, next === 'right' ? 1 : -1);
        else if (modal && !list.includes(active)) {
          // (focus fallen out of the dialog, a control it pressed taken away as it drew again: back in, where its tab's content starts)
          const panel = modal.querySelector('[role="tabpanel"]');
          const at = restartAt({ panelFirst: panel ? list.findIndex((el) => panel.contains(el)) : -1, selectedTab: list.findIndex((el) => el.getAttribute('role') === 'tab' && el.getAttribute('aria-selected') === 'true'), count: list.length });
          if (at >= 0) list[at].focus();
        } else {
          const index = nextFocus(list.map((el) => el.getBoundingClientRect()), list.indexOf(active), next);
          if (index >= 0) list[index].focus();
        }
      }
      const aimAt = list.includes(active) && active === document.activeElement && active.hasAttribute('data-pad-aim') ? active : null;
      const aim = aiming(aimAt ? { index: pad.index, lx: pad.rx, ly: pad.ry } : null, aimAt, performance.now());
      if (aim.move) {
        const key = { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' }[aim.direction];
        aimAt.dispatchEvent(new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true }));
      }
      if (!aimAt && Math.abs(scroll) > 0.3 && (!scenePointer || modal)) scrollTarget(root, active).scrollBy?.(0, scroll * 24);
      if (pressed.a && list.includes(active) && active.matches('[data-pad-hold]') && document.activeElement === active) {
        hold = { el: active, root, index: pad.index };
        space(active, 'keydown');
      } else if (pressed.a && list.includes(active) && isTextField(active) && !active.readOnly) setKeyboardField(active);
      else if (pressed.a && list.includes(active) && !active.matches('[data-keys]') && !active.matches('input:not([type="checkbox"]):not([type="radio"]), select, textarea, [contenteditable="true"]')) active.click?.();
      if (pressed.b && keyboardOpen.current) setKeyboardField(null);
      else if (pressed.b && modal) {
        // (a way back marked inside it, the last drawn: a record's Back over a page, a page's way to its overview; else Escape to the dialog)
        const back = backOf(list.filter((el) => el.hasAttribute('data-pad-back')));
        if (back) back.click();
        else modal.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
      }
      if (move || pressed.a || pressed.b || pressed.lb || pressed.rb) document.documentElement.dataset.padNavigation = '';
    };
    const start = () => {
      if (timer !== null) return;
      reset();
      timer = setInterval(tick, INTERVAL);
    };
    const disconnect = () => {
      if (readPad()) return;
      clearInterval(timer);
      timer = null;
      reset();
      delete document.documentElement.dataset.padNavigation;
    };
    const otherInput = () => { delete document.documentElement.dataset.padNavigation; };
    const closeKeyboard = (e) => {
      if (!keyboardOpen.current || e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setKeyboardField(null);
    };
    window.addEventListener('gamepadconnected', start);
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', reset);
    document.addEventListener('focusout', release);
    window.addEventListener('gamepaddisconnected', disconnect);
    window.addEventListener('keydown', otherInput);
    window.addEventListener('keydown', closeKeyboard, true);
    window.addEventListener('pointerdown', otherInput);
    if (readPad()) start();
    return () => {
      clearInterval(timer);
      release();
      window.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', reset);
      document.removeEventListener('focusout', release);
      window.removeEventListener('gamepadconnected', start);
      window.removeEventListener('gamepaddisconnected', disconnect);
      window.removeEventListener('keydown', otherInput);
      window.removeEventListener('keydown', closeKeyboard, true);
      window.removeEventListener('pointerdown', otherInput);
      delete document.documentElement.dataset.padNavigation;
    };
  }, [scenePointer]);
  return keyboardField ? <PadKeyboard field={keyboardField} onClose={() => setKeyboardField(null)} /> : null;
}
