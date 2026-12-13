// The new events' players, made by the scene beside the existing events'
// (playExisting.js) and handed to its events (sceneEvents.js) in `players`:
// one import for scene.js however many there are, so the scene doesn't
// grow a line with each. Re-exports, the same names.

export { createWorkPlay } from './playWork';
export { createFarPlay } from './playFar';
export { createFightsPlay } from './playFights';
export { createHerdsPlay } from './playHerds';
export { createSignalsPlay } from './playSignals';
export { createSweepsPlay } from './playSweeps';
