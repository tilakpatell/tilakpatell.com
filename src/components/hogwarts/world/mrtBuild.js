// A shader built for a draw into a render target with several attachments (the chain's scene pass: colour,
// normal, velocity) must be built with those outputs, and three r186 builds it by asking the renderer what
// is bound *now* (renderer.getMRT(), getRenderTarget()). Its asynchronous builds (compileAsync, and the
// frame's deferred queue) read that after a yield to the main thread, when nothing is bound any more: the
// program then wrote one colour for a pipeline with three targets, and the device refused it ("Color
// target has no corresponding fragment stage output ... targets[1]"). Only a program not yet built by a
// synchronous draw was hit: the Great Hall's hourglasses and the Common Room's firelight.
//
// three's own hook, renderer.debug.onNodeBuilderCreated, is given each builder with the render object it
// is for. Here the builder is handed a view of the renderer that answers for that render object's
// context: the MRT and the target it will be drawn into, whenever the build reads them.
//
//   pinBuildsToContext(renderer) → unpin(): the hook put back as it was

export function pinBuildsToContext(renderer) {
  const debug = renderer?.debug;
  if (!debug || !('onNodeBuilderCreated' in debug)) return () => {};
  const before = debug.onNodeBuilderCreated;
  const hook = (builder, renderObject) => {
    before?.(builder, renderObject);
    const context = renderObject?.context;
    if (!context?.mrt || !builder?.renderer) return;
    const view = Object.create(builder.renderer);
    view.getMRT = () => context.mrt;
    view.getRenderTarget = () => context.renderTarget ?? null;
    builder.renderer = view;
  };
  debug.onNodeBuilderCreated = hook;
  return () => {
    if (debug.onNodeBuilderCreated === hook) debug.onNodeBuilderCreated = before;
  };
}
