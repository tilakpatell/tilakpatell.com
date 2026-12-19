// The pad's LB chord (the hands' design: the power): B with LB held is the
// big power and X with LB held the planet's, each on its press; LB's own tap,
// the last target, acts on its release, and only when nothing was pressed
// with it (a moment late costs a target nothing). Pure: a scene hands in each
// frame's reading (games/pad.js's) and takes back what the chord says and a
// reading with LB, and B and X while LB is held, taken out, for its own
// presses (controls.js's padPresses, cargo/padAct.js) to read as before.
//
//   createChord() → { step(reading) → { says: ['prevTarget' | 'ultimate' | 'planetPower' | 'countermeasure' | 'subtarget' | 'wingOrder'], reading } }

const UNDER = { b: 'ultimate', x: 'planetPower', y: 'countermeasure', rb: 'subtarget', right: 'wingOrder' };

export function createChord() {
  let before = null;
  let used = false;
  return {
    step(now) {
      const says = [];
      if (!now) {
        before = null;
        used = false;
        return { says, reading: null };
      }
      if (now.lb) {
        for (const [button, does] of Object.entries(UNDER)) {
          if (now[button] && !before?.[button] && before?.lb) {
            says.push(does);
            used = true;
          }
        }
      } else if (before?.lb) {
        if (!used) says.push('prevTarget');
        used = false;
      }
      before = now;
      const reading = { ...now, lb: false };
      if (now.lb) for (const button of Object.keys(UNDER)) reading[button] = false;
      return { says, reading };
    },
  };
}
