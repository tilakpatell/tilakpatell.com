// Simple Rick's line: a wafer is five layers, wafer and cream in turn. The
// dispenser swings back and forth over the belt; drop to lay the next
// layer on the one below. Whatever hangs over the edge is cut off, so the
// stack narrows (the arcade game Stacker's rule), and a layer that misses
// altogether spoils the wafer. The dispenser speeds up a layer at a time.
// Three good wafers (the top layer still most of the width) out of six.
// Widths are in wafer widths: a whole layer is 1.

// layers a wafer, good wafers wanted, wafers a shift, how wide a good
// wafer's top must be, the dispenser's swings a second (and how much
// quicker each layer), how far it swings each way, the narrowest overlap
// that still sticks, and how near square a drop is laid square
export const LINE = { layers: 5, need: 3, wafers: 6, good: 0.6, speed: 0.45, speedUp: 0.06, travel: 0.75, miss: 0.02, snap: 0.06 };

const TRAY = { x: 0, w: 1 };

// (a shift's seed starts the dispenser somewhere along its swing; none, in the middle)
const phaseOf = (seed) => (seed ? (((Math.abs(Math.floor(seed)) * 2654435761) >>> 0) / 4294967296) * Math.PI * 2 : 0);
export function newLine(seed = 0) {
  const phase = phaseOf(seed);
  return { state: 'ready', layer: 0, below: { ...TRAY }, x: Math.sin(phase) * LINE.travel, w: 1, phase, stack: [], last: null, good: 0, made: 0, dropped: false, t: 0 };
}

// The dispenser, moving on.
export function stepLine(line, dt) {
  line.dropped = false;
  if (line.state !== 'ready') return;
  line.t += dt; // (the shift's time, for its best: ./shifts.js)
  line.phase += dt * (LINE.speed + line.layer * LINE.speedUp) * Math.PI * 2;
  line.x = Math.sin(line.phase) * LINE.travel;
}

// a wafer done with: on to the next, and the shift won or over?
function finish(line, events, spoilt) {
  line.made += 1;
  line.last = { stack: line.stack, spoilt };
  if (!spoilt) {
    const good = line.w >= LINE.good;
    events.push({ type: 'wafer', w: line.w });
    if (good) {
      line.good += 1;
      events.push({ type: 'good', w: line.w });
    }
  }
  line.layer = 0;
  line.below = { ...TRAY };
  line.w = 1;
  line.stack = [];
  if (line.good >= LINE.need) {
    line.state = 'won';
    events.push({ type: 'won' });
  } else if (line.made >= LINE.wafers) {
    line.state = 'out';
    events.push({ type: 'out' });
  }
}

// Drop the next layer where the dispenser is: `late` seconds after the last
// step, when the key went down (so a slow frame doesn't move it), and laid
// square on the stack if it's all but square already. One a press: a
// second drop before the dispenser has moved on does nothing.
export function dropLayer(line, late = 0) {
  if (line.state !== 'ready' || line.dropped) return [];
  line.dropped = true;
  const events = [];
  let x = late > 0 ? Math.sin(line.phase + late * (LINE.speed + line.layer * LINE.speedUp) * Math.PI * 2) * LINE.travel : line.x;
  if (Math.abs(x - line.below.x) < LINE.snap) x = line.below.x;
  const lo = Math.max(x - line.w / 2, line.below.x - line.below.w / 2);
  const hi = Math.min(x + line.w / 2, line.below.x + line.below.w / 2);
  const w = hi - lo;
  if (w < LINE.miss) {
    events.push({ type: 'spoilt', layer: line.layer, x });
    finish(line, events, true);
    return events;
  }
  const laid = { x: (lo + hi) / 2, w, cream: line.layer % 2 === 1 };
  const cut = line.w - w;
  line.stack.push(laid);
  events.push({ type: 'layer', layer: line.layer, ...laid });
  if (cut > 1e-9) events.push({ type: 'cut', w: cut, side: x > line.below.x ? 1 : -1 });
  line.below = { x: laid.x, w };
  line.w = w;
  line.layer += 1;
  if (line.layer >= LINE.layers) finish(line, events, false);
  return events;
}
