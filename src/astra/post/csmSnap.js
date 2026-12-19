// An orthographic shadow camera held to its own texel grid, so a shadow's edge does not crawl as the
// camera moves. The grid is anchored to the world's origin along the light's right and up: the box's
// left and bottom edges are moved down to whole texels of it, its size kept, so a world point falls at
// the same place inside its texel wherever the box has been moved (by less than a texel at a time the
// box does not move at all). The box must keep one size (a cascade's is fitted by its radius, not by
// the view's turn), and the grid turns with the light, as it must.
//
// three's own CSMShadowNode already snaps its cascades' centres this way (in its updateBefore); this is
// for the shadow cameras that are fitted by hand.
//
//   texelSize(span, mapSize) → world units a texel
//   snapOrthoBounds({ left, right, top, bottom, position, lightMatrixWorldInverse, mapSize })
//     → { left, right, top, bottom, texelX, texelY }: only the matrix's rotation is read (column-major
//     `elements`, as three's), `position` the camera's in the world, `mapSize` a number or { width, height }
//   snapCascadeCamera(shadowCamera, mapSize) → the bounds, set on the camera and its projection remade

const sizeOf = (mapSize) => (typeof mapSize === 'number' ? [mapSize, mapSize] : [mapSize.width ?? mapSize.x, mapSize.height ?? mapSize.y]);

export const texelSize = (span, mapSize) => span / mapSize;

// (a hair over, so an edge already on the grid is not moved down a texel by its last bit)
const down = (value, texel) => Math.floor(value / texel + 1e-6) * texel;

export function snapOrthoBounds({ left, right, top, bottom, position, lightMatrixWorldInverse, mapSize }) {
  const m = lightMatrixWorldInverse.elements;
  const x = m[0] * position.x + m[4] * position.y + m[8] * position.z;
  const y = m[1] * position.x + m[5] * position.y + m[9] * position.z;
  const [w, h] = sizeOf(mapSize);
  const spanX = right - left, spanY = top - bottom;
  const texelX = texelSize(spanX, w), texelY = texelSize(spanY, h);
  const l = down(x + left, texelX) - x, b = down(y + bottom, texelY) - y;
  return { left: l, right: l + spanX, top: b + spanY, bottom: b, texelX, texelY };
}

export function snapCascadeCamera(shadowCamera, mapSize) {
  shadowCamera.updateMatrixWorld();
  const e = shadowCamera.matrixWorld.elements;
  const out = snapOrthoBounds({
    left: shadowCamera.left,
    right: shadowCamera.right,
    top: shadowCamera.top,
    bottom: shadowCamera.bottom,
    position: { x: e[12], y: e[13], z: e[14] },
    lightMatrixWorldInverse: shadowCamera.matrixWorldInverse,
    mapSize,
  });
  Object.assign(shadowCamera, { left: out.left, right: out.right, top: out.top, bottom: out.bottom });
  shadowCamera.updateProjectionMatrix();
  return out;
}
