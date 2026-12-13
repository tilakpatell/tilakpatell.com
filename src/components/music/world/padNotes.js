// Three face buttons play neighbouring notes; the bumpers choose the group.
// B remains the panel's back button. Empty slots at the end do nothing.
const KEYS = {
  sitar: '1234567890-=qwertyuiop[]',
  jaltarang: '1234567890-=qwertyuiop[]',
  harmonium: 'zsxdcvgbhnjmq2w3er5t6y7ui',
  tabla: 'ghjkl;uio sdf'.replaceAll(' ', ''),
};
export const MUSIC_BUTTONS = ['a', 'x', 'y'];
export function musicKey(instrument, bank, button) {
  const i = MUSIC_BUTTONS.indexOf(button);
  return i < 0 ? '' : KEYS[instrument]?.[bank * 3 + i] ?? '';
}
export function musicBank(instrument, bank, by) {
  const size = KEYS[instrument]?.length ?? 0;
  return Math.min(Math.max(0, Math.ceil(size / 3) - 1), Math.max(0, bank + by));
}
