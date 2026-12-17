// Every sheet works by the keys alone (the stations' journey, J12: comment 7800143205 on #3001). The list of things to
// do is the kit's QuestList, a dialog that is not modal: it takes the focus to its Close as it opens, and a Tab from
// there left it for the page's chrome (the audit, 17 December: Tab reached none of it, “Esc Menu”, “Universe”,
// “Classic site” instead). While it is open, Tab and Shift+Tab go round its own controls; from outside it, Tab goes
// in. Esc and its key still shut it. Pure: HomeDo.jsx hands it the list's controls and what has the focus.
//
// nextFocus(controls, active, back) → the control to focus next, or null where the list has none

export function nextFocus(controls, active, back = false) {
  if (!controls.length) return null;
  const i = controls.indexOf(active);
  if (i < 0) return back ? controls.at(-1) : controls[0];
  return controls[(i + (back ? -1 : 1) + controls.length) % controls.length];
}
