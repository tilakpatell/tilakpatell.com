import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import FoodIcon from './foodicons';

// An ingredient's or a topping's picture (./foodicons.jsx) painted on a
// round tag, the HUD's cream in its chocolate outline, for the 3D: the tag
// a katori on the worktop wears (../bins.js). The picture is the HUD's own
// svg, drawn once into a canvas.
//
// foodTag(id, colour?, px = 128) → Promise<canvas> (null where there's no document)
// tagCanvas(px) → the blank tag, at once; paintTag(id, colour, canvas) →
//   Promise<drawn>, the picture painted into it

const svgOf = (id, colour, px) => {
  const box = document.createElement('div');
  const root = createRoot(box);
  flushSync(() => root.render(<FoodIcon id={id} size={px} colour={colour} />));
  const svg = box.innerHTML.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  root.unmount();
  return svg;
};

// (the round tag itself: cream in its outline, the picture to come)
export function tagCanvas(px = 128) {
  const c = document.createElement('canvas');
  c.width = px;
  c.height = px;
  const g = c.getContext('2d');
  g.fillStyle = '#fff8e7';
  g.strokeStyle = '#3b1d10';
  g.lineWidth = 8;
  g.beginPath();
  g.arc(px / 2, px / 2, px / 2 - 5, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  return c;
}

// the picture painted into a tag (`into`, ./tagCanvas's): whether it drew
export function paintTag(id, colour, into) {
  const px = into.width;
  const g = into.getContext('2d');
  const img = new Image();
  return new Promise((done) => {
    img.onload = () => {
      const s = px * 0.68;
      g.drawImage(img, (px - s) / 2, (px - s) / 2, s, s);
      done(true);
    };
    img.onerror = () => done(false);
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgOf(id, colour, px))}`;
  });
}

export function foodTag(id, colour = null, px = 128) {
  if (typeof document === 'undefined') return Promise.resolve(null);
  const c = tagCanvas(px);
  return paintTag(id, colour, c).then(() => c);
}
