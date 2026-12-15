import { useRef } from 'react';
import { padTurn } from '../../lib/footCamera';

// The look pad, beside the move stick on a touch screen, on foot: a thumb
// dragged on it turns you and tilts the view as the mouse does on a desk
// (lib/footCamera.js's padTurn, radians a pixel). One finger at a time, as
// the Stick; `onLook(dx, dy)` takes radians (+ right, + down), the same as
// runtime/look.js's onTurn, so a world hands it the same function.
export default function LookPad({ onLook, className = '', label = 'Look' }) {
  const drag = useRef(null);
  const down = (e) => {
    if (drag.current) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const [yaw, pitch] = padTurn(e.clientX - d.x, e.clientY - d.y);
    d.x = e.clientX;
    d.y = e.clientY;
    if (yaw || pitch) onLook(yaw, pitch);
  };
  const up = (e) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
  };
  return (
    <div className={`hud-lookpad ${className}`.trim()} role="presentation" aria-label={label} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onContextMenu={(e) => e.preventDefault()}>
      <span aria-hidden="true">{label}</span>
    </div>
  );
}
