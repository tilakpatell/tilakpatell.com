// The runtime's public surface: runtime() is the one runtime of the page
// visit, made the first time a world asks and kept across routes; useWorld
// puts a module on it from a page; WorldHost is the box it draws in;
// fromScene wraps a scene module written for lib/three/useScene; rt.install
// (installer()) fetches a world's pack into the cache. The settings panel's
// quality and sharpness reach the world that's up through window events
// ('tp:quality', 'tp:sharpness').
//
// Nothing here imports three.js: the backends and the loaders come in
// through browser.js on the first mount, so a page that never draws a
// world never downloads them.

import { localSaves, universeStore, worldStore } from './local';
import './runtime.css';

export { usePrepareProgress, useWorld } from './useWorld';
export { default as WorldHost } from './WorldHost';
export { fromScene } from './module';
export { localSaves, universeStore, worldStore };
export { installer } from './install';
export { createLook, defaultMode, senseLook, SPIKE, RELOCK, TP_LOOK, PROMPT as LOOK_PROMPT } from './look';
export { createDebug } from './debug';
export { peekRuntime, runtime } from './instance';
