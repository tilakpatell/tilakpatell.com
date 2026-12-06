// The universe's light face for the menu every world has on foot: its state
// (useWorldMenu: open or shut, the tab, the Escape rule) and the way in from
// a world's own HUD Menu (WorldMenuItem), without the menu itself
// (WorldMenu, menu.js's), whose Crew tab draws the Wardrobe's toon preview.
// For a world that wears one art and must not reach another's (the art-mix
// rule, docs/health/RULES.md): it keeps the state and the item, and its page,
// outside the world's folder, mounts the menu.
export { useWorldMenu } from '../menu/useWorldMenu';
export { WorldMenuItem } from '../menu/WorldMenuItem';
