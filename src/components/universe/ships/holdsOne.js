// Whether the hull flown on the map holds the one ship (the Star Destroyer's alone). Pure and
// apart from flownHelm.js, which makes the ship and reaches three.js, so that ship.js and the
// arrival's pure half can ask without reaching it (places/weight.test.js). flownHelm.js re-exports it.
export const holdsOne = (kind) => kind === 'destroyer';
