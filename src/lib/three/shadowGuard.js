// A shadow map that is gone is not updated. three's node renderer frees a
// light's shadow node whenever a material is built while the light casts
// no shadow (AnalyticLightNode.setup → ShadowNode.dispose, its map set to
// null), and gives the light a new one when it casts again. A shader built
// before that still lists the old node among what it updates each draw, and
// keeps it for as long as its object is not built again: one hidden while
// the shadow was off (another room, a far cell, a level's mesh that came in
// on that frame). Drawn again, three r186 asked the freed node for its
// map's version and threw, "Cannot read properties of null (reading
// 'depthTexture')", inside the frame, and the runtime failed the world.
// three r187 no longer asks: it draws the freed node's shadow pass with no
// map to draw into (updateShadow's setRenderTarget( null ): the canvas, or
// whatever the frame had), and a VSM light's blur reads the map's depth and
// throws. With this the freed node is passed by, and the object draws with
// the shadow it had until its shader is next built.
//
// The sun's cascades do not come to that at all: light/sun.js keeps their
// maps until the sun itself goes. This is for every other light that casts.
//
//   guardShadowNodes(ShadowNode) (three's class; once, for good)

const guarded = new WeakSet();

export function guardShadowNodes(ShadowNode) {
  const proto = ShadowNode?.prototype;
  if (!proto || typeof proto.updateBefore !== 'function' || guarded.has(proto)) return;
  guarded.add(proto);
  const updateBefore = proto.updateBefore;
  proto.updateBefore = function (frame) {
    if (this.shadowMap === null) return undefined;
    return updateBefore.call(this, frame);
  };
}
