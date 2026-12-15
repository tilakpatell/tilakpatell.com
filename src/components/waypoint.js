// Reading offsetParent inside a skipped section forces the browser to lay
// the whole section out. Keep each stop relative to its section so a demo
// arriving higher up the feed can move it without waking the section.
export function waypointReader() {
  const skipped = new WeakSet();
  const positions = new WeakMap();
  function read(stop) {
    const section = stop.closest('section');
    const box = section?.getBoundingClientRect();
    if (box && skipped.has(section)) {
      const was = positions.get(stop);
      if (was?.section === section && was.width === box.width && was.height === box.height) {
        return was.point && { ...was.point, left: box.left + was.point.left, top: box.top + was.point.top };
      }
    }
    const r = stop.offsetParent === null ? null : stop.getBoundingClientRect();
    if (box) {
      const point = r && { left: r.left - box.left, top: r.top - box.top, width: r.width, height: r.height };
      positions.set(stop, { section, width: box.width, height: box.height, point });
    }
    return r;
  }
  read.visibility = ({ target, skipped: hidden }) => {
    if (hidden) skipped.add(target);
    else skipped.delete(target);
  };
  return read;
}
