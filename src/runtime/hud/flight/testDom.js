// For the tests only: just enough of a page for React's own client renderer to
// mount, update and unmount a tree in Node, so a test can count how often a
// part renders (the HUD's cost, combat UI: a steady fight should make no React
// commit, and a part drawn once and written through refs must stay drawn once).
// The repository has no browser-like test environment; this is no browser:
// it has no layout, no style and no events, only nodes, their attributes and
// their text.
//
//   const page = testPage(); → { render(el), act(fn), host, done() }
//     render(el): mounted, or updated, under one root; act(fn): a state change
//     settled; host: the root's element ({ attrs, childNodes, textContent });
//     done(): unmounted, and the globals it set put back.
import { act } from 'react';
import { createRoot } from 'react-dom/client';

const HTML = 'http://www.w3.org/1999/xhtml';

class FakeNode {
  constructor(doc, type, name) {
    this.ownerDocument = doc;
    this.nodeType = type;
    this.nodeName = name;
    this.tagName = name;
    this.namespaceURI = HTML;
    this.childNodes = [];
    this.parentNode = null;
    this.attrs = {};
    this.style = { setProperty() {}, removeProperty() {} };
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
    return Boolean(this.parentNode);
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
    this.childNodes.splice(this.childNodes.indexOf(c), 1);
    c.parentNode = null;
    return c;
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
  }
  removeAttribute(k) {
    delete this.attrs[k];
  }
  getAttribute(k) {
    return this.attrs[k] ?? null;
  }
  hasAttribute(k) {
    return k in this.attrs;
  }
  addEventListener() {}
  removeEventListener() {}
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
}

export function testPage() {
  const doc = { nodeType: 9, addEventListener() {}, removeEventListener() {} };
  doc.createElement = (n) => new FakeNode(doc, 1, String(n).toUpperCase());
  doc.createElementNS = (ns, n) => Object.assign(new FakeNode(doc, 1, n), { namespaceURI: ns });
  doc.createTextNode = (t) => Object.assign(new FakeNode(doc, 3, '#text'), { text: String(t) });
  doc.documentElement = doc.createElement('html');
  doc.body = doc.documentElement.appendChild(doc.createElement('body'));
  doc.activeElement = doc.body;
  doc.defaultView = globalThis;
  const names = ['document', 'window', 'HTMLIFrameElement', 'IS_REACT_ACT_ENVIRONMENT'];
  const had = names.map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  Object.assign(globalThis, { document: doc, window: globalThis, HTMLIFrameElement: class {}, IS_REACT_ACT_ENVIRONMENT: true });
  const host = doc.body.appendChild(doc.createElement('div'));
  const root = createRoot(host);
  return {
    host,
    render: (el) => act(() => root.render(el)),
    act: (fn) => act(fn),
    done: async () => {
      await act(() => root.unmount());
      for (const [k, d] of had) {
        if (d) Object.defineProperty(globalThis, k, d);
        else delete globalThis[k];
      }
    },
  };
}
