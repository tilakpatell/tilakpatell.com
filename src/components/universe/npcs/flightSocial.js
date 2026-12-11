import { createDesktopSocial } from '../../../lib/ai/desktopSocial';
import { createSocialFocus } from '../../../lib/ai/socialFocus';

// The pilot can put down one control and use the other without a second
// conversation firing, or a held button carrying over to a different person.
export function createFlightSocial() {
  const controller = createSocialFocus();
  const desktop = createDesktopSocial();
  let desktopOwns = false;
  return {
    attach: (win) => desktop.attach(win),
    reset() {
      desktopOwns = false;
      controller.reset();
      desktop.reset();
    },
    step(pad, candidate, eligible) {
      const fromPad = controller.step(pad, candidate, eligible && !desktopOwns && !desktop.held && !desktop.pending);
      const fromDesk = desktop.step(candidate, eligible && !fromPad.owns);
      desktopOwns = fromDesk.owns;
      return desktopOwns ? { ...fromDesk, desktop: true } : fromPad;
    },
  };
}

export function contactPrompt(name, { pad, focused, desktop, talk = 'Talk', hail = false }) {
  if (!focused) {
    const trigger = pad?.family === 'playstation' ? 'L2' : 'LT';
    const hold = pad ? `${trigger}, left Alt or right mouse` : 'left Alt or right mouse';
    return `${name} · Hold ${hold} to ${hail ? 'hail' : 'speak'}`;
  }
  if (desktop) return `${name} · 1 / Click ${talk} · 2 / Wheel up Greet · 3 / Wheel down Challenge`;
  return pad?.family === 'playstation' ? `${name} · × ${talk} · □ Greet · △ Challenge` : `${name} · A ${talk} · X Greet · Y Challenge`;
}
