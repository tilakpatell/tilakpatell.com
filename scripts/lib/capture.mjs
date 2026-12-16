// What a picture or a film handed to the owner must meet, and the film’s
// encoding (the owner, 2026-12-15: “everything is ultra-high-res 4K quality
// shots, videos and films”). A picture is drawn at the size asked for: the
// canvas’s final buffer and the scene’s own target are both read from the
// page and a capture fails if either is smaller, so a small frame is never
// brought up and called 4K. A film is frames stepped at a fixed timestep,
// each checked to be the size asked for before ffmpeg sees it, encoded H.264
// with BT.709 said in the stream, and read back with ffprobe. Pure, but
// `encode` and `probe`, which run ffmpeg and ffprobe.
//
//   FOUR_K: [3840, 2160];  sizeOf('3840x2160') → [w, h]
//   sizeFaults({ want, buffer, scene }) → [why]: buffer the canvas’s drawing buffer, scene the target the
//     scene is drawn into before the finish, each [w, h]; a pixel of rounding is let by
//   frameFaults([{ file, width, height }], want) → [why]: every frame exactly the size
//   filmArgs({ pattern, fps, out, crf? }) → ffmpeg’s arguments
//   probeFaults(ffprobe’s JSON, { size, fps, frames }) → [why]
//   encode({ pattern, fps, out, crf? }), probe(file) → ffprobe’s JSON (frames counted)
//   jpegUnder(sharp, picture, limit = 1,000,000) → Promise<{ data, quality }>: a JPEG of a picture under `limit`
//     bytes, its quality stepped down from 92 and its size never (docs/health/RULES.md, “Evidence is pictures on
//     the bucket”: what is committed under docs/ is under 1 MB)

import { execFileSync } from 'node:child_process';

export const FOUR_K = Object.freeze([3840, 2160]);

export function sizeOf(text) {
  const m = /^(\d+)x(\d+)$/.exec(String(text));
  if (!m) throw new Error(`a size is <width>x<height>, not ${text}`);
  return [Number(m[1]), Number(m[2])];
}

const SLACK = 1; // a pixel: a ratio a hair under, rounded (lib/three/renderer.js’s fitRatio)
const under = (got, want) => got[0] < want[0] - SLACK || got[1] < want[1] - SLACK;
const says = (s) => `${Math.round(s[0])} x ${Math.round(s[1])}`;

export function sizeFaults({ want, buffer, scene }) {
  const faults = [];
  const ok = (s) => Array.isArray(s) && s.length === 2 && s.every((n) => Number.isFinite(n) && n > 0);
  if (!ok(buffer)) faults.push('the final buffer’s size could not be read');
  else if (under(buffer, want)) faults.push(`the final buffer is ${says(buffer)}, under ${says(want)}`);
  if (!ok(scene)) faults.push('the scene’s target’s size could not be read');
  else if (under(scene, want)) faults.push(`the scene’s target is ${says(scene)}, under ${says(want)}`);
  return faults;
}

export function frameFaults(frames, want) {
  if (!frames.length) return ['no frames to encode'];
  return frames.filter((f) => f.width !== want[0] || f.height !== want[1]).map((f) => `${f.file} is ${f.width} x ${f.height}, not ${want[0]} x ${want[1]}`);
}

export function filmArgs({ pattern, fps, out, crf = 17 }) {
  return ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', pattern, '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf), '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', out];
}

export function probeFaults(json, { size, fps, frames }) {
  const v = (json?.streams ?? []).find((s) => s.codec_name);
  if (!v) return ['no video stream'];
  const faults = [];
  if (v.codec_name !== 'h264') faults.push(`codec is ${v.codec_name}, not h264`);
  if (v.width !== size[0] || v.height !== size[1]) faults.push(`the film is ${v.width} x ${v.height}, not ${size[0]} x ${size[1]}`);
  for (const k of ['color_space', 'color_primaries', 'color_transfer']) if (v[k] !== 'bt709') faults.push(`${k} is ${v[k] ?? 'unsaid'}, not bt709`);
  const [n, d = 1] = String(v.r_frame_rate ?? '').split('/').map(Number);
  if (!(Math.abs(n / d - fps) < 1e-6)) faults.push(`the rate is ${v.r_frame_rate}, not ${fps}`);
  const count = Number(v.nb_read_frames ?? v.nb_frames);
  if (count !== frames) faults.push(`${count} frames, not ${frames}`);
  return faults;
}

export function encode(o) {
  execFileSync('ffmpeg', filmArgs(o), { stdio: 'inherit' });
}

export function probe(file) {
  return JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries', 'stream=codec_name,width,height,pix_fmt,color_space,color_primaries,color_transfer,color_range,r_frame_rate,nb_read_frames,duration', '-of', 'json', file], { encoding: 'utf8' }));
}

export async function jpegUnder(sharp, picture, limit = 1000000) {
  for (let quality = 92; ; quality -= 4) {
    const data = await sharp(picture).jpeg({ quality, mozjpeg: true, chromaSubsampling: quality >= 80 ? '4:4:4' : '4:2:0' }).toBuffer();
    if (data.length < limit || quality <= 24) return { data, quality };
  }
}
