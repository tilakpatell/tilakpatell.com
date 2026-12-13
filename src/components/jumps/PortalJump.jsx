import { useCallback, useEffect, useMemo, useRef } from 'react';
import { RICK_PORTAL_GLSL, RICK_PORTAL_REACH } from '../../lib/three/rickPortal';
import faceUrl from '../../lib/three/rick-portal.webp';
import JumpCanvas from './JumpCanvas';
import { portalAt } from './timing';
import tunnelUrl from './portal-tunnel.webp?inline';

// Rick's way across the map: a portal, not a jump to lightspeed. On the jump
// to lightspeed's timeline (hyperspace3d/timeline.js), so the universe map
// has the cruiser out at the place under its flash, as it does for the others:
//
//   0.00–0.45s  the portal gun fires: a green portal swirls open ahead, space
//               darkening round it
//   0.45–1.15s  the cruiser flies into it, faster and faster, until the goo
//               fills the view
//   1.15–1.30s  a lime-white flash going through; `onPeak` fires here
//   1.30–1.95s  between dimensions: a green vortex, light streaming past, the
//               next portal's eye glowing at the far end
//   1.95–2.45s  out the other side: the portal closes behind, shrinking to a
//               point over the new place; or, for a portal the ship flew
//               into on the map, its far mouth bursts open from the middle,
//               a lip of lit goo going out past the corners onto the place
//
// The map’s painted Rift face frames both ends. Canvas2D carries a transparent
// bake of that shader while WebGL links or when it is unavailable. `sound` plays the portal gun (only
// from something the visitor clicked or pressed: browsers block audio before).
// `from` (ms) starts it partway: the universe map's ship flown into a portal
// it drew in 3D goes in where the goo fills the view. The exit opens onto
// the destination and the shot was already heard in the flight scene.

// How far the mouth's lip goes by the end of the way out, in half diagonals:
// past the corners with its lumps at their deepest and its glow with it.
export const REVEAL_REACH = 1.45;

const FRAG = `
precision highp float;
uniform vec2 res;
uniform float t, clock, flash, dark, grow, open, inside, reveal, seed;
${RICK_PORTAL_GLSL}

// Between dimensions: looking down a green vortex. Depth is 1/r, so the far
// end is at the middle; the walls wind round and rush past, streaks of
// light with them, and the far end glows like the eye of a portal.
vec3 vortex(vec2 uv, float time) {
  float r = length(uv) + 1e-4;
  float a = atan(uv.y, uv.x);
  float depth = 0.32 / r;
  float twist = a + depth * 0.5 + time * 1.3;
  vec2 p = vec2(cos(twist), sin(twist)) * 1.6 + vec2(0.0, depth * 0.8 - time * 2.4);
  float n1 = rf_fbm(p + seed);
  float n2 = rf_fbm(p * 2.2 + vec2(5.0, -time * 1.1) - seed);
  float s = n1 * 0.7 + n2 * 0.3;
  vec3 arm = vec3(0.07, 0.30, 0.05);
  vec3 body = vec3(0.36, 0.74, 0.14);
  vec3 lime = vec3(0.64, 0.92, 0.24);
  vec3 c = mix(arm, body, smoothstep(0.40, 0.48, s));
  c = mix(c, lime, smoothstep(0.60, 0.67, s) * 0.85);
  // streaks of light rushing down the walls (cells round the tunnel, wrapped so there's no seam)
  float K = 9.0;
  vec2 g = vec2((a / 3.14159265 + 1.0) * K + time * 0.4, depth * 1.6 - time * 7.0);
  vec2 id = vec2(mod(floor(g.x), 2.0 * K), floor(g.y));
  vec2 f = fract(g) - 0.5;
  float streak = smoothstep(0.09, 0.02, abs(f.x)) * smoothstep(0.5, 0.15, abs(f.y)) * step(0.72, rf_hash(id + seed));
  c = mix(c, vec3(0.95, 1.0, 0.8), streak * 0.9);
  // the walls are lit from the far end: the ridges of the goo catch it
  float ridge = rf_fbm(p + vec2(0.0, 0.07) + seed) - n1;
  c += vec3(0.75, 1.0, 0.4) * max(0.0, ridge) * 3.2;
  c *= 0.78 + 0.5 * smoothstep(0.15, 0.9, r);
  // a second, finer run of sparks, quicker and nearer
  vec2 g2 = vec2((a / 3.14159265 + 1.0) * 23.0 - time * 0.7, depth * 0.9 - time * 11.0);
  vec2 f2 = fract(g2) - 0.5;
  float spark = smoothstep(0.07, 0.0, abs(f2.x)) * smoothstep(0.5, 0.0, abs(f2.y)) * step(0.86, rf_hash(vec2(mod(floor(g2.x), 46.0), floor(g2.y)) - seed));
  c += vec3(0.8, 1.0, 0.55) * spark * smoothstep(0.1, 0.5, r) * 0.8;
  // the far end: darker arms, then the next portal's eye glowing through
  float fog = exp(-depth * 0.28);
  c = mix(vec3(0.03, 0.12, 0.03), c, fog);
  vec3 core = vec3(0.90, 0.95, 0.36);
  c += core * smoothstep(0.11, 0.0, r) * 0.9;
  c += vec3(0.45, 0.95, 0.25) * smoothstep(0.3, 0.05, r) * 0.25;
  return c;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * res) / res.y;
  // space darkening round the portal as the cruiser rushes in (premultiplied black)
  vec4 col = vec4(0.0, 0.0, 0.0, dark * 0.6);
  if (grow * open > 0.0001) {
    vec2 o = uv / (grow * open * vec2(0.82, 1.0));
    float d = length(o);
    vec4 p = vec4(0.0);
    float tunnelAmount = (1.0 - smoothstep(0.76, 0.90, d)) * inside;
    if (tunnelAmount < 1.0 && d < ${RICK_PORTAL_REACH}) p = rickPortalDisplay(rickPortal(o, clock));
    if (tunnelAmount > 0.0) p = mix(p, vec4(vortex(uv, clock), 1.0), tunnelAmount);
    col = col * (1.0 - p.a) + p;
  }
  // the flash going through: lime-white
  vec3 fc = vec3(0.93, 1.0, 0.76);
  col = col * (1.0 - flash) + vec4(fc, 1.0) * flash;
  if (reveal > 0.0) {
    float edge = reveal * ${REVEAL_REACH} * 0.5 * length(vec2(res.x / res.y / 0.82, 1.0));
    vec2 q = uv / (vec2(0.82, 1.0) * max(edge, 0.0001));
    if (length(q) < ${RICK_PORTAL_REACH}) {
      vec4 lip = rickPortalDisplay(rickPortal(q, clock));
      col = col * (1.0 - lip.a) + lip;
      col *= smoothstep(0.76, 0.84, length(q));
    }
  }
  gl_FragColor = col;
}`;

// A 512 px bake of vortex() with its streaks off. It comes with the
// preloaded jump chunk, so the first crossing needs no texture request.
const tunnel = typeof Image === 'function' ? new Image() : null;
if (tunnel) tunnel.src = tunnelUrl;
const face = typeof Image === 'function' ? new Image() : null;
if (face) face.src = faceUrl;

// The bake is square in portal coordinates, with its glow out to RICK_PORTAL_REACH.
function drawFace(ctx, cx, cy, r, clock) {
  if (!face?.complete || !face.naturalWidth) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(0.82, 1);
  ctx.rotate(clock * 0.5);
  const half = r * RICK_PORTAL_REACH;
  ctx.drawImage(face, -half, -half, 2 * half, 2 * half);
  ctx.restore();
}

function drawTunnel(ctx, radius, clock, seed) {
  ctx.rotate(clock * 0.8 + seed);
  ctx.scale(radius, radius);
  ctx.drawImage(tunnel, -1, -1, 2, 2);
  // Lights travel from the eye towards the camera along the painted walls.
  // Perspective lengthens and widens each trail as it approaches.
  ctx.strokeStyle = 'rgba(230,255,178,0.85)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 20; i++) {
    const travel = (clock * 0.65 + i / 20) % 1;
    const near = 0.04 / (1 - 0.97 * travel);
    const far = 0.04 / (1.05 - 0.97 * travel);
    const angle = i * 2.4 + 0.3 / near;
    ctx.lineWidth = 0.001 + 0.009 * near;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle + 0.04) * far, Math.sin(angle + 0.04) * far);
    ctx.lineTo(Math.cos(angle) * near, Math.sin(angle) * near);
    ctx.stroke();
  }
}

// The scene has drawn the opening in 3D. This oval finishes the approach
// and the painted tunnel turns inside it. It also serves without WebGL.
function fallback(ctx, t, clock, { W, H }, u) {
  const cx = W / 2;
  const cy = H / 2;
  ctx.fillStyle = `rgba(0,0,0,${0.6 * u.dark})`;
  ctx.fillRect(0, 0, W, H);
  const r = u.grow * u.open * H;
  if (r > 0.5) drawFace(ctx, cx, cy, r, clock);
  if (u.inside > 0 && r > 0.5 && tunnel?.complete && tunnel.naturalWidth) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 0.82 * 0.83, r * 0.83, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.globalAlpha = u.inside;
    drawTunnel(ctx, Math.min(r, Math.hypot(W, H) / 2), clock, u.seed);
    ctx.restore();
  }
  if (u.reveal > 0) {
    const edge = u.reveal * REVEAL_REACH * Math.hypot(W / 0.82, H) * 0.5;
    drawFace(ctx, cx, cy, edge, clock);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(0.82, 1);
    ctx.globalCompositeOperation = 'destination-out';
    const mask = ctx.createRadialGradient(0, 0, edge * 0.76, 0, 0, edge * 0.84);
    mask.addColorStop(0, '#000');
    mask.addColorStop(1, 'transparent');
    ctx.fillStyle = mask;
    ctx.fillRect(-edge, -edge, 2 * edge, 2 * edge);
    ctx.restore();
  }
  if (u.flash > 0) {
    ctx.fillStyle = `rgba(237,255,194,${u.flash})`;
    ctx.fillRect(0, 0, W, H);
  }
}

export default function PortalJump({ onPeak, onDone, onExit: onOut, sound = false, from = 0 }) {
  const seed = useMemo(() => Math.random() * 10, []);
  const uniforms = useMemo(() => (t, clock, view) => ({ ...portalAt(t, view, from > 0), seed }), [seed, from]);
  const fireRef = useRef(null);
  const outRef = useRef(onOut);
  outRef.current = onOut;

  useEffect(() => {
    if (!sound) return undefined;
    // the portal gun firing, and again, softer, as the portal closes behind
    // (as its way out begins: onExit, after a tunnel held for the jump's
    // length; on a timer, it went off seconds early)
    let alive = true;
    const shots = [];
    const fire = (gain) =>
      import('../../lib/clips').then(async ({ playClip }) => {
        const c = await playClip('portalGun', { gain, keep: true });
        if (!alive) c?.stop();
        else if (c) shots.push(c);
      });
    if (!from) fire(1);
    fireRef.current = () => fire(0.45);
    return () => {
      alive = false;
      fireRef.current = null;
      // (as the jump to lightspeed does: a shot still going is let finish unless the sound's held back)
      import('../../lib/audio').then(({ audioContext }) => {
        if (audioContext()?.state !== 'running') shots.forEach((c) => c.stop());
      });
    };
  }, [sound, from]);
  // (and the page told, for its ship to come out of the far mouth now: jumps/styles.js's onExit)
  const onExit = useCallback(() => {
    fireRef.current?.();
    outRef.current?.();
  }, []);

  // The flight scene already drew the goo in 3D. Its tunnel is the shader's
  // too, linked ahead (warmShader), or else in the background (`soft`): the
  // painted one stands in for the frames that takes, so a crossing never
  // stops the flight to link.
  return <JumpCanvas frag={FRAG} uniforms={uniforms} fallback={fallback} onPeak={onPeak} onDone={onDone} onExit={onExit} from={from} soft={from > 0} />;
}
// (linked ahead, as the page warms its crew's jump: styles.js's warmCrewJump, jumpGL.js)
PortalJump.shader = FRAG;
