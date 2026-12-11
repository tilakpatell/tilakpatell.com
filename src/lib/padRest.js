// A world may resume from a dialog, focus change, or a different controller.
// Only buttons pressed after it receives a neutral reading belong to it.
export function createPadRest() {
  let wait = true, index;
  return (pad, covered) => {
    if (covered || !pad || index !== pad.index) wait = true;
    index = pad?.index;
    if (covered || !pad) return null;
    if (wait) {
      if (pad.lx || pad.ly || pad.rx || pad.ry || pad.ltv > 0.15 || pad.rtv > 0.15 || Object.values(pad).some(v => v === true)) return null;
      wait = false;
    }
    return pad;
  };
}
