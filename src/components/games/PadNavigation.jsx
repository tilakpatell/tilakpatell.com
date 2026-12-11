import { useEffect, useRef, useState } from 'react';
import { edges, readPad } from './pad';
import { navDirection, nextFocus } from './padFocusNavigation';
import PadKeyboard from './PadKeyboard.jsx';
import { isTextField } from './padText';
import './padNavigation.css';

const SELECTOR = 'a[href], button, input, select, textarea, summary, [tabindex]';
const INTERVAL = 50;
const REPEAT_DELAY = 380;
const REPEAT_EVERY = 140;

function controls(root) {
  return [...root.querySelectorAll(SELECTOR)].filter((el) => {
    if (el.disabled || (el.tabIndex < 0 && el.getAttribute('role') !== 'tab' && !el.matches('.hud-screen-cell')) || el.closest('[inert], [aria-hidden="true"]') || !el.getClientRects().length) return false;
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
export default function PadNavigation({ pageControls }) {
  const [keyboardField, setKeyboardField] = useState(null);
  const keyboardOpen = useRef(false);
  keyboardOpen.current = Boolean(keyboardField);
  const allowed = useRef(pageControls);
  allowed.current = pageControls;
  useEffect(() => {
    let timer = null;
    let before = null;
    let direction = null;
    let due = 0;
    const reset = () => { before = null; direction = null; due = 0; };
    const tick = () => {
      if (document.hidden) { reset(); return; }
      const pad = readPad();
      if (!pad) { reset(); return; }
      const pressed = before ? edges(pad, before) : {};
      before = pad;
      const dialogs = [...document.querySelectorAll('[aria-modal="true"], dialog[open], #guide-panel, [data-pad-menu], .world-gate[role="dialog"], .world-unfit, .loading-veil:not(.is-done):has(.loading-veil-skip), .hogwarts-list[role="dialog"], .surface-board[role="dialog"], .surface-heroes[role="dialog"], .mode-menu[role="dialog"], .assault-card[role="dialog"], .assault-spawn[role="dialog"], .chase-result[role="dialog"]')].filter((el) => el.getClientRects().length);
      const modal = dialogs.at(-1);
      if (modal?.matches('.stall-dialog') || (!modal && (!allowed.current || document.activeElement?.closest('.mw-stage, .gb[role="application"]')))) { direction = null; return; }
      const root = modal ?? document;
      const list = controls(root);
      const active = document.activeElement;
      const now = performance.now();
      const next = navDirection(pad);
      const move = next && (next !== direction || now >= due);
      if (move) {
        due = now + (next === direction ? REPEAT_EVERY : REPEAT_DELAY);
        if ((next === 'left' || next === 'right') && (active?.matches('input[type="range"], select'))) adjust(active, next === 'right' ? 1 : -1);
        else {
          const index = nextFocus(list.map((el) => el.getBoundingClientRect()), list.indexOf(active), next);
          if (index >= 0) list[index].focus();
        }
      }
      direction = next;
      if (Math.abs(pad.ry || 0) > 0.3) scrollTarget(root, active).scrollBy?.(0, pad.ry * 24);
      if (pressed.a && list.includes(active) && isTextField(active) && !active.readOnly) setKeyboardField(active);
      else if (pressed.a && list.includes(active) && !active.matches('[data-keys]') && !active.matches('input:not([type="checkbox"]):not([type="radio"]), select, textarea, [contenteditable="true"]')) active.click?.();
      if (pressed.b && keyboardOpen.current) setKeyboardField(null);
      else if (pressed.b && modal) {
        modal.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
      }
      if (move || pressed.a || pressed.b) document.documentElement.dataset.padNavigation = '';
    };
    const start = () => {
      if (timer !== null) return;
      reset();
      // Seed the reading so the button that opened a page cannot also press it.
      before = readPad();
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
    window.addEventListener('gamepaddisconnected', disconnect);
    window.addEventListener('keydown', otherInput);
    window.addEventListener('keydown', closeKeyboard, true);
    window.addEventListener('pointerdown', otherInput);
    if (readPad()) start();
    return () => {
      clearInterval(timer);
      window.removeEventListener('gamepadconnected', start);
      window.removeEventListener('gamepaddisconnected', disconnect);
      window.removeEventListener('keydown', otherInput);
      window.removeEventListener('keydown', closeKeyboard, true);
      window.removeEventListener('pointerdown', otherInput);
      delete document.documentElement.dataset.padNavigation;
    };
  }, []);
  return keyboardField ? <PadKeyboard field={keyboardField} onClose={() => setKeyboardField(null)} /> : null;
}
