// Both stick buttons must be released before a new controller or the
// returning tab can begin a hold. A suspended frame never counts as time held.
export function createExitHold() {
  let index, last = null, since = null, armed = false;
  return (pad, now) => {
    if (!pad || pad.index !== index || last === null || now - last > 500) {
      armed = false;
      since = null;
    }
    index = pad?.index;
    last = now;
    if (!pad) return false;
    if (!pad.l3 && !pad.r3) armed = true;
    if (!armed || !pad.l3 || !pad.r3) {
      since = null;
      return false;
    }
    since ??= now;
    if (now - since < 1000) return false;
    armed = false;
    since = null;
    return true;
  };
}
