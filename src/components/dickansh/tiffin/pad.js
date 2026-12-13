import { edges } from '../../games/pad';

// A station uses the same grab/carry/drop gestures as the mouse. Prime held
// buttons on entry or after a modal so an old press cannot pick anything up.
export function stationPad(state, pad, dt, active) {
  if (!active || !pad) {
    return { state: { ...state, before: null, armed: false, held: false }, actions: state.held ? [['cancel']] : [] };
  }
  if (!state.armed) return { state: { ...state, before: pad, armed: true }, actions: [] };
  const press = edges(pad, state.before);
  const x = Math.max(0, Math.min(1, state.x + (pad.lx || pad.rx || 0) * Math.min(dt, 50) * 0.00065));
  const y = Math.max(0, Math.min(1, state.y + (pad.ly || pad.ry || 0) * Math.min(dt, 50) * 0.00065));
  const actions = [];
  if (x !== state.x || y !== state.y) actions.push([state.held ? 'move' : 'hover', x, y]);
  if (press.a) actions.push(['grab', x, y]);
  if (state.held && !pad.a) actions.push(['drop', x, y]);
  if (press.lb) actions.push(['previous']);
  if (press.rb) actions.push(['next']);
  if (press.x) actions.push(['ticket']);
  if (press.y) actions.push(['bell']);
  if (press.b) actions.push(['leave']);
  if (press.back) actions.push(['scrap']);
  return { state: { ...state, x, y, before: pad }, actions };
}

export const newStationPad = () => ({ x: 0.5, y: 0.5, before: null, armed: false, held: false });
