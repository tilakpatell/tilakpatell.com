// The home stations' names on the screen (the arriving design, J3): homeMarks.js's list, written into the buttons it
// holds by the scene's frame (numbers through refs: the HUD's rule), never through React state. A name in the frame
// stands over its station; one out of it stands at the frame's edge, its tick turned to its bearing. A press on a
// name flies there, as E on it does. Drawn here, in the stations' lane, with the sight's tokens (arriving.css), until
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
    b.style.transform = `translate(${Math.round(((m.x + 1) / 2) * w)}px, ${Math.round(((1 - m.y) / 2) * h)}px)`;
    setVar(b.style, '--bearing', `${Math.round(m.bearing)}deg`);
    flag(b, 'edge', m.edge);
    flag(b, 'aimed', m.aimed ? '' : null);
    flag(b, 'picked', m.picked ? '' : null);
    b.hidden = false;
  }
  for (let i = marks.length; i < kids.length; i++) kids[i].hidden = true;
}

function flag(el, key, value) {
  if (value == null) delete el.dataset[key];
  else el.dataset[key] = value;
}
const setVar = (style, k, v) => (style.setProperty ? style.setProperty(k, v) : (style[k] = v));
