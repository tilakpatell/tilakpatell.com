import { useLayoutEffect, useRef, useState } from 'react';
import { IconTour } from '../../icons';

// A separate document owns the full-size ship. It starts on the first
// press, and leaving removes its WebGL context, controls and audio together.
export default function FalconExplorer({ room }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef(null);
  const dialog = useRef(null);
  const frame = useRef(null);

  useLayoutEffect(() => {
    if (!open) return undefined;
    const button = trigger.current;
    const panel = dialog.current;
    const viewer = frame.current;
    const showroom = room.current;
    const receive = (event) => {
      if (event.origin !== window.location.origin || event.source !== viewer.contentWindow) return;
      if (event.data?.type === 'falcon:close') setOpen(false);
    };
    window.addEventListener('message', receive);
    showroom?.cover(true);
    panel.showModal();
    viewer.focus();
    return () => {
      window.removeEventListener('message', receive);
      panel.close();
      showroom?.cover(false);
      button.focus({ preventScroll: true });
    };
  }, [open, room]);

  return (
    <>
      <button type="button" className="yard-explore" ref={trigger} onClick={() => setOpen(true)} aria-haspopup="dialog">
        <IconTour aria-hidden="true" />
        Explore Falcon
      </button>
      {open && (
        <dialog className="yard-explorer" ref={dialog} aria-label="Millennium Falcon explorer" aria-modal="true" onCancel={() => setOpen(false)}>
          <iframe ref={frame} src="/falcon/index.html" title="Millennium Falcon exterior, cockpit and main hold" allowFullScreen />
        </dialog>
      )}
    </>
  );
}
