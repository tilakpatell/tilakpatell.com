// Lightweight DOM harness for testing interactive React 19 HUD components
// (focus, keyboard events, clicks, pointer lock) in Node without jsdom.
import { act } from 'react';
import { createRoot } from 'react-dom/client';

const HTML = 'http://www.w3.org/1999/xhtml';

function splitTop(str, sep) {
  const out = [''];
  let depth = 0;
  for (const ch of str) {
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    if (depth === 0 && ch === sep) out.push('');
    else out[out.length - 1] += ch;
  }
  return out.map((s) => s.trim()).filter(Boolean);
}

function matchesSimple(el, part) {
  if (!el || el.nodeType !== 1) return false;
  let rest = part;
  while (rest.length) {
    if (rest.startsWith(':not(')) {
      let depth = 0;
      let end = 4;
      for (; end < rest.length; end++) {
        if (rest[end] === '(') depth++;
        else if (rest[end] === ')' && !--depth) break;
      }
      const inner = rest.slice(5, end);
      if (matchesSelector(el, inner)) return false;
      rest = rest.slice(end + 1);
      continue;
    }
    if (rest[0] === '.') {
      const m = rest.match(/^\.([\w-]+)/);
      if (!m) return false;
      const cls = (el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean);
      if (!cls.includes(m[1])) return false;
      rest = rest.slice(m[0].length);
      continue;
    }
    if (rest[0] === '#') {
      const m = rest.match(/^#([\w-]+)/);
      if (!m || el.getAttribute('id') !== m[1]) return false;
      rest = rest.slice(m[0].length);
      continue;
    }
    if (rest[0] === '[') {
      const m = rest.match(/^\[([\w-]+)(?:=['"]?([^'"\]]*)['"]?)?\]/);
      if (!m) return false;
      const [, attr, val] = m;
      if (attr === 'disabled') {
        if (!el.disabled && !el.hasAttribute('disabled')) return false;
      } else if (!el.hasAttribute(attr)) return false;
      if (val !== undefined && el.getAttribute(attr) !== val) return false;
      rest = rest.slice(m[0].length);
      continue;
    }
    const m = rest.match(/^([a-zA-Z][\w-]*|\*)/);
    if (!m) return false;
    if (m[1] !== '*' && el.tagName.toLowerCase() !== m[1].toLowerCase()) return false;
    rest = rest.slice(m[0].length);
  }
  return true;
}

function matchesSelector(el, selector) {
  return splitTop(selector, ',').some((branch) => {
    const parts = splitTop(branch, ' ');
    let cur = el;
    if (!matchesSimple(cur, parts.at(-1))) return false;
    for (let i = parts.length - 2; i >= 0; i--) {
      cur = cur.parentNode;
      while (cur && cur.nodeType === 1 && !matchesSimple(cur, parts[i])) cur = cur.parentNode;
      if (!cur || cur.nodeType !== 1) return false;
    }
    return true;
  });
}

function makeDataset(el) {
  return new Proxy(
    {},
    {
      get(_, prop) {
        if (typeof prop !== 'string') return undefined;
        const attr = `data-${prop.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
        return el.hasAttribute(attr) ? el.getAttribute(attr) : undefined;
      },
      set(_, prop, val) {
        const attr = `data-${String(prop).replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
        el.setAttribute(attr, String(val));
        return true;
      },
      deleteProperty(_, prop) {
        const attr = `data-${String(prop).replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
        el.removeAttribute(attr);
        return true;
      },
      has(_, prop) {
        if (typeof prop !== 'string') return false;
        const attr = `data-${prop.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
        return el.hasAttribute(attr);
      },
      ownKeys() {
        return Object.keys(el.attrs)
          .filter((k) => k.startsWith('data-'))
          .map((k) => k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase()));
      },
      getOwnPropertyDescriptor(_, prop) {
        const attr = `data-${String(prop).replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
        if (!el.hasAttribute(attr)) return undefined;
        return { configurable: true, enumerable: true, value: el.getAttribute(attr) };
      },
    },
  );
}

class FakeTarget {
  constructor() {
    this._listeners = new Map();
  }
  addEventListener(type, fn, opts) {
    const capture = typeof opts === 'boolean' ? opts : Boolean(opts?.capture);
    const list = this._listeners.get(type) ?? [];
    if (!list.some((l) => l.fn === fn && l.capture === capture)) list.push({ fn, capture });
    this._listeners.set(type, list);
  }
  removeEventListener(type, fn, opts) {
    const capture = typeof opts === 'boolean' ? opts : Boolean(opts?.capture);
    const list = this._listeners.get(type);
    if (!list) return;
    this._listeners.set(
      type,
      list.filter((l) => !(l.fn === fn && l.capture === capture)),
    );
  }
  _fire(type, event, capture) {
    const list = [...(this._listeners.get(type) ?? [])];
    for (const entry of list) {
      if (entry.capture !== capture) continue;
      if (event._immediateStopped) break;
      event.currentTarget = this;
      entry.fn.call(this, event);
    }
  }
}

class FakeNode extends FakeTarget {
  constructor(doc, type, name) {
    super();
    this.ownerDocument = doc;
    this.nodeType = type;
    this.nodeName = name;
    this.tagName = name;
    this.namespaceURI = HTML;
    this.childNodes = [];
    this.parentNode = null;
    this.attrs = {};
    this.style = { setProperty() {}, removeProperty() {} };
    this.disabled = false;
    this.value = '';
    this.checked = false;
    this.dataset = makeDataset(this);
  }
  get children() {
    return this.childNodes.filter((c) => c.nodeType === 1);
  }
  get parentElement() {
    return this.parentNode?.nodeType === 1 ? this.parentNode : null;
  }
  get firstChild() {
    return this.childNodes[0] ?? null;
  }
  get lastChild() {
    return this.childNodes.at(-1) ?? null;
  }
  get nextSibling() {
    const p = this.parentNode;
    return p ? (p.childNodes[p.childNodes.indexOf(this) + 1] ?? null) : null;
  }
  get isConnected() {
    let cur = this;
    while (cur.parentNode) cur = cur.parentNode;
    return cur === this.ownerDocument?.documentElement || cur === this.ownerDocument;
  }
  get className() {
    return this.attrs.class ?? '';
  }
  set className(v) {
    this.attrs.class = String(v);
  }
  get id() {
    return this.attrs.id ?? '';
  }
  set id(v) {
    this.attrs.id = String(v);
  }
  get tabIndex() {
    return this.hasAttribute('tabindex') ? Number(this.getAttribute('tabindex')) : /^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(this.tagName) ? 0 : -1;
  }
  set tabIndex(v) {
    this.setAttribute('tabindex', String(v));
  }
  appendChild(c) {
    c.parentNode?.removeChild(c);
    this.childNodes.push(c);
    c.parentNode = this;
    return c;
  }
  insertBefore(c, ref) {
    if (!ref) return this.appendChild(c);
    c.parentNode?.removeChild(c);
    this.childNodes.splice(this.childNodes.indexOf(ref), 0, c);
    c.parentNode = this;
    return c;
  }
  removeChild(c) {
    const i = this.childNodes.indexOf(c);
    if (i >= 0) this.childNodes.splice(i, 1);
    c.parentNode = null;
    return c;
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
    if (k === 'disabled') this.disabled = true;
  }
  removeAttribute(k) {
    delete this.attrs[k];
    if (k === 'disabled') this.disabled = false;
  }
  getAttribute(k) {
    return k in this.attrs ? this.attrs[k] : null;
  }
  hasAttribute(k) {
    return k in this.attrs;
  }
  contains(node) {
    for (let cur = node; cur; cur = cur.parentNode) if (cur === this) return true;
    return false;
  }
  matches(sel) {
    return matchesSelector(this, sel);
  }
  closest(sel) {
    for (let cur = this; cur && cur.nodeType === 1; cur = cur.parentNode) {
      if (matchesSelector(cur, sel)) return cur;
    }
    return null;
  }
  querySelectorAll(sel) {
    const out = [];
    const walk = (n) => {
      for (const c of n.childNodes) {
        if (c.nodeType === 1) {
          if (matchesSelector(c, sel)) out.push(c);
          walk(c);
        }
      }
    };
    walk(this);
    return out;
  }
  querySelector(sel) {
    return this.querySelectorAll(sel)[0] ?? null;
  }
  focus() {
    const doc = this.ownerDocument;
    if (!doc) return;
    const prev = doc.activeElement;
    if (prev === this) return;
    doc.activeElement = this;
    if (prev && prev !== doc.body) {
      dispatch(doc, prev, makeEvent('focusout', { bubbles: true, relatedTarget: this }));
      dispatch(doc, prev, makeEvent('blur', { bubbles: false, relatedTarget: this }));
    }
    dispatch(doc, this, makeEvent('focusin', { bubbles: true, relatedTarget: prev }));
    dispatch(doc, this, makeEvent('focus', { bubbles: false, relatedTarget: prev }));
  }
  blur() {
    const doc = this.ownerDocument;
    if (!doc || doc.activeElement !== this) return;
    doc.activeElement = doc.body;
    dispatch(doc, this, makeEvent('focusout', { bubbles: true, relatedTarget: null }));
    dispatch(doc, this, makeEvent('blur', { bubbles: false, relatedTarget: null }));
  }
  select() {
    this.focus();
  }
  set textContent(v) {
    this.childNodes = [];
    this.text = String(v);
  }
  get textContent() {
    return this.text ?? this.childNodes.map((c) => c.textContent).join('');
  }
  set nodeValue(v) {
    this.text = String(v);
  }
  get nodeValue() {
    return this.text ?? null;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 100, height: 36, right: 100, bottom: 36 };
  }
}

export function makeEvent(type, props = {}) {
  const ev = {
    type,
    bubbles: true,
    cancelable: true,
    defaultPrevented: false,
    _stopped: false,
    _immediateStopped: false,
    target: null,
    currentTarget: null,
    preventDefault() {
      this.defaultPrevented = true;
    },
    stopPropagation() {
      this._stopped = true;
    },
    stopImmediatePropagation() {
      this._stopped = true;
      this._immediateStopped = true;
    },
    ...props,
  };
  return ev;
}

function dispatch(doc, target, ev) {
  ev.target = target;
  const chain = [];
  for (let cur = target; cur; cur = cur.parentNode) chain.push(cur);
  if (target !== doc.defaultView && chain.at(-1) !== doc) chain.push(doc);
  if (doc.defaultView && chain.at(-1) !== doc.defaultView) chain.push(doc.defaultView);

  for (let i = chain.length - 1; i >= 0; i--) {
    if (ev._stopped) break;
    chain[i]._fire(ev.type, ev, true);
  }
  if (!ev._stopped) {
    if (ev.bubbles) {
      for (let i = 0; i < chain.length; i++) {
        if (ev._stopped) break;
        chain[i]._fire(ev.type, ev, false);
      }
    } else {
      target._fire(ev.type, ev, false);
    }
  }
  return ev;
}

export function mountHudDom() {
  const win = new FakeTarget();
  const doc = new FakeTarget();
  doc.nodeType = 9;
  doc.defaultView = win;
  doc.hidden = false;
  doc.pointerLockElement = null;
  doc.exitPointerLock = () => {
    doc.pointerLockElement = null;
    dispatch(doc, doc, makeEvent('pointerlockchange', { bubbles: false }));
  };
  doc.createElement = (n) => new FakeNode(doc, 1, String(n).toUpperCase());
  doc.createElementNS = (ns, n) => Object.assign(new FakeNode(doc, 1, n), { namespaceURI: ns });
  doc.createTextNode = (t) => Object.assign(new FakeNode(doc, 3, '#text'), { text: String(t) });
  doc.documentElement = doc.createElement('html');
  doc.documentElement.parentNode = doc;
  doc.body = doc.documentElement.appendChild(doc.createElement('body'));
  doc.activeElement = doc.body;
  doc.querySelectorAll = (sel) => doc.documentElement.querySelectorAll(sel);
  doc.querySelector = (sel) => doc.documentElement.querySelector(sel);
  const FakeIframe = class {};
  const FakeCustomEvent = class CustomEvent {
    constructor(type, init = {}) {
      Object.assign(this, makeEvent(type, { detail: init.detail ?? null }));
    }
  };
  win.document = doc;
  win.dispatchEvent = (ev) => dispatch(doc, win, ev);
  win.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  win.HTMLIFrameElement = FakeIframe;
  win.HTMLElement = FakeNode;
  win.Element = FakeNode;
  win.Node = FakeNode;
  win.CustomEvent = FakeCustomEvent;

  const globals = {
    document: doc,
    window: win,
    HTMLElement: FakeNode,
    Element: FakeNode,
    Node: FakeNode,
    HTMLIFrameElement: FakeIframe,
    CustomEvent: FakeCustomEvent,
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  const saved = Object.keys(globals).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  Object.assign(globalThis, globals);

  const host = doc.body.appendChild(doc.createElement('div'));
  const root = createRoot(host);

  return {
    win,
    doc,
    host,
    render: (el) => act(() => root.render(el)),
    act: (fn) => act(fn),
    click: (el) =>
      act(() => {
        dispatch(doc, el, makeEvent('click', { bubbles: true }));
      }),
    keyDown: (el, key, extra = {}) => {
      let ev;
      act(() => {
        ev = dispatch(doc, el, makeEvent('keydown', { key, bubbles: true, ...extra }));
      });
      return ev;
    },
    fireWindow: (type, extra = {}) =>
      act(() => {
        dispatch(doc, win, makeEvent(type, { bubbles: false, ...extra }));
      }),
    fireDoc: (type, extra = {}) =>
      act(() => {
        dispatch(doc, doc, makeEvent(type, { bubbles: false, ...extra }));
      }),
    done: async () => {
      await act(() => root.unmount());
      for (const [k, d] of saved) {
        if (d) Object.defineProperty(globalThis, k, d);
        else delete globalThis[k];
      }
    },
  };
}
