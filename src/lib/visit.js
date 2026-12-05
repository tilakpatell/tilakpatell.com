// The visit: whether this visitor has been before, and what the front door
// does with them (docs/superpowers/specs/2026-12-05-one-shell-design.md).
// The front door's own rules join this file in lane A; what is here already
// is the part other surfaces call.

// index.html and components/launch keep it: set once a visit has been had
export const INTRO_KEY = 'tp-intro';

// Plays the intro again from anywhere (the settings panel, ⌘K), forgetting
// nothing: components/launch hears it.
export const INTRO_EVENT = 'tp:intro';
export const replayIntro = () => window.dispatchEvent(new Event(INTRO_EVENT));
