// A transparent canvas never participates in DOM hit testing. Intercept a
// pointer click only where one of the parked hull's visible meshes is hit.
export function boardOnHull(T, canvas, camera, model, isParked, board) {
  if (!board) return () => {};
  const doc = canvas.ownerDocument,
    ray = new T.Raycaster(),
    point = new T.Vector2();
  function click(event) {
    if (
      !isParked() ||
      event.defaultPrevented ||
      !event.detail ||
      event.button !== 0 ||
      event.metaKey ||
      event.altKey ||
      event.ctrlKey ||
      event.shiftKey
    )
      return;
    if (event.target.closest?.('dialog,[aria-modal="true"],.home-landed')) return;
    const r = canvas.getBoundingClientRect();
    point.set((2 * (event.clientX - r.left)) / r.width - 1, 1 - (2 * (event.clientY - r.top)) / r.height);
    ray.setFromCamera(point, camera);
    const meshes = [];
    model.traverseVisible((o) => {
      if (o.isMesh && o.material?.visible !== false) meshes.push(o);
    });
    if (!ray.intersectObjects(meshes, false).length) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    board();
  }
  doc.addEventListener('click', click, true);
  return () => doc.removeEventListener('click', click, true);
}
