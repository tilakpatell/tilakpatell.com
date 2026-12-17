// The home stations' names on the screen (the arriving design, J3 as corrected: only the one or two the owner's rule
// names, homeMarks.js): its list written into the buttons the page holds by the scene's frame (numbers through refs:
// the HUD's rule), never through React state. A name in the frame stands over its station; the place the ship is
// going to, out of the frame, stands at its edge with its tick turned to its bearing. A press on a name flies there. Drawn here, in the stations' lane, with the sight's tokens (arriving.css), until
// the combat UI's kit draws every mark by one hand (the design's section 4, item 4): then this file goes.

// root: the element the page holds; marks: homeMarks()'s rows (none: all hidden); w, h: the frame in CSS pixels
export function paintHomeNames(root, marks, { w, h, onPick = null }) {
  const kids = root.children;
  for (let i = 0; i < marks.length; i++) {
    const m = marks[i];
    let b = kids[i];
    if (!b) {
      b = root.ownerDocument.createElement('button');
      b.setAttribute('type', 'button');
      b.className = 'home-name';
      b.appendChild(root.ownerDocument.createElement('span')).className = 'home-name-tick';
      b.appendChild(root.ownerDocument.createElement('span')).className = 'home-name-word';
      b.addEventListener('click', () => b.pick?.());
      root.appendChild(b);
    }
    b.pick = onPick ? () => onPick(b.dataset.id) : null;
    b.dataset.id = m.id;
    const word = b.children[b.children.length - 1];
    if (word.textContent !== m.name) word.textContent = m.name;
    const [x, y] = m.at ?? edgeAt(m.bearing);
    b.style.transform = `translate(${Math.round(((x + 1) / 2) * w)}px, ${Math.round(((1 - y) / 2) * h)}px)`;
    setVar(b.style, '--bearing', `${Math.round(m.bearing ?? 0)}deg`);
    flag(b, 'edge', m.at ? null : 'out');
    flag(b, 'aimed', m.aimed ? '' : null);
    flag(b, 'picked', m.picked ? '' : null);
    b.hidden = false;
  }
  for (let i = marks.length; i < kids.length; i++) kids[i].hidden = true;
}

const EDGE = 0.92; // (the edge's inset: a name stays on the screen)
function edgeAt(bearing) {
  const r = ((bearing ?? 180) * Math.PI) / 180;
  const x = Math.sin(r);
  const y = Math.cos(r);
  const k = EDGE / Math.max(Math.abs(x), Math.abs(y));
  return [x * k, y * k];
}

function flag(el, key, value) {
  if (value == null) delete el.dataset[key];
  else el.dataset[key] = value;
}
const setVar = (style, k, v) => (style.setProperty ? style.setProperty(k, v) : (style[k] = v));
