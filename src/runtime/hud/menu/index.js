// The sheet's kit (the game UI's design, §5): the menu's parts, one drawing each, taking plain values and callbacks,
// and their pure rules. Wired into the live Cover Menu (PauseMenu, FlightMenu, GroundMenu, WorldMenu) and ControlsSheet.
import './menu.css';

export { default as Cover } from './Cover.jsx';
export { default as Sheet } from './Sheet.jsx';
export { default as Dialog, DIALOG_W } from './Dialog.jsx';
export { default as Tabs } from './Tabs.jsx';
export { default as Rail } from './Rail.jsx';
export { default as Row, Chev } from './Row.jsx';
export { Switch, Choice, Slider, Act, CHOICE_SIDE } from './fields.jsx';
export { default as List } from './List.jsx';
export { default as Legend } from './Legend.jsx';
export { default as Back } from './Back.jsx';
export { default as Cap, outlineOf, DOT } from './Cap.jsx';
export { Rule, Bar } from './Edge.jsx';
export { legendFor, LEGEND_MAX } from './legend.js';
export { windowOf, follow, WINDOW_MAX } from './window.js';
export { hold, press, release, step, HOLD_MS } from './hold.js';
export { useHold } from './useHold.js';
export { detectPadFamily, handFor, coverCaps, coverLegend } from './coverHand.js';
export { EDGES, EDGE_OF, edgeOf, ruleOf, barOf } from './edge.js';
export { scaleFor, isPad, HAND_SCALE } from './scale.js';
export { FOCUS, focusAt } from './focus.js';
export { openSheet, sideOf, sheetWidth, SHEET_W } from './sheet.js';
export { capOf, capWidth, CAP_FAMILIES } from './cap.js';
export { sheetLook, SHEET_SKIN, CUTS } from './look.js';
export { default as ControlsSheet } from './ControlsSheet.jsx';
export {
  CONTROLS_SECTIONS,
  FIGHT_LABELS,
  FIGHT_NOTES,
  HAND_LABELS,
  FAMILY_LABELS,
  PALETTE_LABELS,
  TOUCH_LABELS,
  padCapOf,
  bindingCapsOf,
  touchLabelOf,
  mouseLabelOf,
  clashMapOf,
  totalClashesOf,
  toggleActionsOf,
  paletteSwatchesOf,
  snapshotPadInputs,
  firstNewPadInput,
  inputDisplayName,
} from './controls.js';
