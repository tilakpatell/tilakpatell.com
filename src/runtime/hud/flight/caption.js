// The voice line as a caption, in a fight (the combat UI's design, §4.7): who speaks and their line, written into the
// comms' caption element through its ref, so a crew's line makes no React commit in a fight (the HUD's cost; the
// manager's ruling, #3001 7799858325). The comms' own box is aria-live, so the caption is still read out.
//
//   fightNow(el): whether the faces are away on the map that shares a page with `el` (the writer's data-away,
//     presence.js's AWAY): the caption's time. One attribute read, a line at a time, never a frame's.
//   writeCaption(caption, { name, color, text } | null): written and shown, or hidden.

export function fightNow(el) {
  const map = el?.closest?.('.universe-page, .galaxy-page')?.querySelector?.('.universe-map');
  const away = map?.getAttribute?.('data-away') ?? '';
  return ` ${away} `.includes(' faces ');
}

export function writeCaption(caption, said) {
  if (!caption) return;
  if (!said) {
    caption.hidden = true;
    return;
  }
  const who = caption.querySelector('.universe-caption-who');
  const line = caption.querySelector('.universe-caption-said');
  caption.style.setProperty('--who', said.color ?? '');
  if (who) who.textContent = said.name ?? '';
  if (line) line.textContent = said.text ?? '';
  caption.hidden = false;
}
