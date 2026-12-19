// The private bucket `assets`: the game's web-ready files (models, textures, maps, clips, physics),
// copied 1:1 from `bf2017-assets` on 2026-12-17 and sorted by what each is (characters/, ships/,
// props/, maps/, weapons/, effects/, ui/, movies/, data/), with "bf2017", "bf2" and "2017" taken out
// of the names. `assets/index.json` holds the same old → new map this file computes.
//
// A script that reads the drop keeps naming files by their old path (`web/models/objects/…`,
// `characters/library/v1/bf2017/…`), so a GLB's relative texture URIs still resolve, and asks
// assetUrl for the place to fetch it. Paths the copy left out (anything outside web/ and
// characters/, and the drop's placeholders, test ranges and files waiting to be deleted) throw:
// they are only in bf2017-assets, which the bf2-web side keeps reading.
//
//   assetKey(oldPath) → the key in `assets`, or null when the copy left it out
//   assetUrl(base, oldPath) → the S3 URL of that key (throws when there is none)
//   assetPrefix(oldFolder) → the folder in `assets` that holds an old folder's files
import { objectUrl } from './bf2017-paths.mjs';

export const ASSETS = 'assets';

const SKIP = /\/(tobedeleted_tempintransition|testranges|placeholders)\//;
const SEASON = /^(s\d|a\d)/;

const clean = (key) =>
  key
    .split('/')
    .filter((s) => s !== 'bf2017')
    .map((s) =>
      s === 'bf2-web'
        ? 'engine'
        : !/bf2|2017/i.test(s)
          ? s
          : s
              .replace(/(^|[_.-])(bf2017|bf2|2017)(?=[_.-]|$)/gi, '$1')
              .replace(/^[_-]+|[_-]+(?=\.)/g, '')
              .replace(/[_-]{2,}/g, '_'),
    )
    .join('/');

function textureOrModel(kind, sub, rest) {
  const r = (cat, ...parts) => clean([cat, ...parts].filter(Boolean).join('/'));
  if (sub === 'gameplay') return rest[0] === 'vehicles' ? r('ships', kind, ...rest.slice(1)) : r('weapons', kind, ...rest);
  if (sub === 'characters') return r('characters', kind, ...rest);
  if (sub === 'objects') return r('props', kind, ...rest);
  if (SEASON.test(sub) && rest[0] === 'gameplay' && rest[1] === 'vehicles') return r('ships', kind, sub, ...rest.slice(2));
  if (SEASON.test(sub) && rest[0] === 'characters') return r('characters', kind, sub, ...rest.slice(1));
  if (SEASON.test(sub) && rest[0] === 'gameplay') return r('weapons', kind, sub, ...rest.slice(1));
  if (['levels', 'paintball', 'addons', 'media'].includes(sub) || SEASON.test(sub)) return r('maps', kind, sub, ...rest);
  if (['fx', 'effects', 'shaders', 'lighting', 'systems'].includes(sub)) return r('effects', kind, sub, ...rest);
  if (sub === 'ui') return r('ui', kind, ...rest);
  if (sub === 'cinematics') return r('movies', kind, ...rest);
  return r('misc', kind, sub, ...rest);
}

export function assetKey(path) {
  const key = String(path).replace(/^\/+/, '');
  if (SKIP.test(key)) return null;
  const p = key.split('/');
  if (p[0] === 'characters') return clean(['characters', 'library', ...p.slice(1)].join('/').replace('characters/library/library/', 'characters/library/'));
  if (p[0] !== 'web') return null;
  const [, kind, sub, ...rest] = p;
  const r = (cat, ...parts) => clean([cat, ...parts].filter(Boolean).join('/'));
  if (kind === 'models' || kind === 'textures') return textureOrModel(kind, sub, rest);
  if (['maps', 'terrain', 'hdr'].includes(kind)) return r('maps', kind, sub, ...rest);
  if (/^anim/.test(kind)) return r('characters', 'animations', kind, sub, ...rest);
  if (kind === 'movies') return r('movies', sub, ...rest);
  if (kind === 'fonts' || kind === 'svg') return r('ui', kind, sub, ...rest);
  return r('data', kind, sub, ...rest);
}

export function assetUrl(base, path) {
  const key = assetKey(path);
  if (!key) throw new Error(`${path}: not in the assets bucket (the copy left it out; it is only in bf2017-assets)`);
  return objectUrl(base, ASSETS, key);
}

// An old folder's place in `assets`, for a listing: the key of a file inside it, less the file.
export function assetPrefix(folder) {
  const key = assetKey(`${String(folder).replace(/\/+$/, '')}/x`);
  if (!key) throw new Error(`${folder}: not in the assets bucket`);
  return key.slice(0, -1);
}
