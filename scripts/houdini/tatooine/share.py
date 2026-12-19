"""The land as the other parts read it (PLAN.md, "Masks the land gives to everyone"):
a tile's height and its sixteen masks, float32, in the shared folder's
`land/<tile>/`, with `meta.json` and `heights.json` beside them.

    python finish.py DIR --out OUT --id ID --tile mouth          writes OUT/share/
    hython usd_tile.py OUT/share                                   adds land.usd
    python share.py OUT/share C:/Users/tilak/tatooine-master/land/mouth

Every raster has row 0 at the north edge and column 0 at the west, corner-
aligned: sample (r, c) stands at x = x0 + c * cell, z = z0 + size - r * cell
(x east, z north, metres from the region's centre). Each is written twice:
`<name>.npy` for numpy and `<name>.exr` (32-bit float, channel `Y`; the wind
`X` and `Z`) for Houdini and Karma.

The folder is published whole: copied beside the old one under a new name,
then renamed over it, the last two kept in `old/`.
"""
import json
import os
import shutil
import struct
import time
import zlib

import numpy as np
from scipy.ndimage import gaussian_filter, maximum_filter, minimum_filter

from terrain_lib import smoothstep

NAMES = ('rock', 'talus', 'gravel', 'sand', 'silt', 'pavement', 'salt', 'ledge', 'flow', 'deposit',
         'varnish', 'fresh', 'shelter', 'bed', 'block', 'wind')
NOTES = {
    'height': 'metres, the region datum (the same as every other tile and the region)',
    'rock': 'bare rock in place, 0..1',
    'talus': 'scree and rubble aprons under walls, 0..1',
    'gravel': 'loose gravel: the reg, bars, fan surfaces, 0..1',
    'sand': 'blown sand at least a few centimetres deep, 0..1',
    'silt': 'fine silt and clay left in the lows of washes and fans, 0..1',
    'pavement': 'desert pavement: old, packed, stone-armoured surfaces, 0..1',
    'salt': 'salt crust, 0..1',
    'ledge': 'the flat top of a hard bed standing out of a wall, 0..1',
    'flow': 'log drained area, 0..1 over the tile',
    'deposit': 'alluvium laid by water: washes, canyon floors, fans, 0..1',
    'varnish': 'age of an exposed face or stone, dark desert varnish at 1, 0..1',
    'fresh': 'rock broken recently (scars where blocks fell), 0..1',
    'shelter': 'shelter from the prevailing wind, 0 open to 1 still',
    'bed': 'index of the rock bed at the surface (meta.json beds), 0 where no rock',
    'block': 'size of fallen blocks, metres (0 where none)',
    'wind': 'near-ground wind, metres a second: X east, Z north (.npy is [2, n, n])',
}


def write_exr(path, channels):
    """Named 32-bit float channels, ZIP scanlines; row 0 the first row."""
    names = sorted(channels)
    stack = [np.ascontiguousarray(channels[k], dtype='<f4') for k in names]
    rows, cols = stack[0].shape

    def attr(name, typ, data):
        return name.encode() + b'\0' + typ.encode() + b'\0' + struct.pack('<i', len(data)) + data

    chlist = b''.join(k.encode() + b'\0' + struct.pack('<iB3xii', 2, 0, 1, 1) for k in names) + b'\0'
    box = struct.pack('<iiii', 0, 0, cols - 1, rows - 1)
    head = (struct.pack('<ii', 20000630, 2) + attr('channels', 'chlist', chlist) + attr('compression', 'compression', b'\x03')
            + attr('dataWindow', 'box2i', box) + attr('displayWindow', 'box2i', box) + attr('lineOrder', 'lineOrder', b'\0')
            + attr('pixelAspectRatio', 'float', struct.pack('<f', 1)) + attr('screenWindowCenter', 'v2f', struct.pack('<ff', 0, 0))
            + attr('screenWindowWidth', 'float', struct.pack('<f', 1)) + b'\0')
    chunks = []
    for y in range(0, rows, 16):
        raw = np.frombuffer(b''.join(a[r].tobytes() for r in range(y, min(y + 16, rows)) for a in stack), np.uint8)
        d = np.concatenate([raw[0::2], raw[1::2]]).astype(np.int16)
        d[1:] = (d[1:] - d[:-1] + 128) & 255
        chunks.append((y, zlib.compress(d.astype(np.uint8).tobytes(), 4)))
    at = len(head) + 8 * len(chunks)
    table = []
    for _, c in chunks:
        table.append(at)
        at += 8 + len(c)
    with open(path, 'wb') as f:
        f.write(head + struct.pack(f'<{len(table)}Q', *table))
        for y, c in chunks:
            f.write(struct.pack('<ii', y, len(c)) + c)


def masks(f, cell, wind_ms):
    """The sixteen from what finish.py knows. `f` holds, rows south first: h (metres), sl (slope, degrees), hard (0..1),
    rock (rock in the land's plan, 0..1), bedrock, talus, deposit, salt, flow, sandM (depth, m), wash, thread,
    strata (bed index + 1), vx, vz (unit direction), speed (0..1), crack (joint depth, m, optional);
    and from walls.py when it made the land (optional): allu_<open, age, thread, bar, swale, levee, boulderM> (alluvium.py), hardTop, talusW, blockW (m), ledgeW, freshW, channel, bar, terrace."""
    h, sl, hard = f['h'], f['sl'], f['hard']
    px = lambda m: max(1.0, m / cell)
    out = {}
    out['rock'] = np.clip(f['bedrock'], 0, 1)
    if 'hardTop' in f:                      # a hard bed's top is bare rock, with thin soil in its hollows
        soil = smoothstep(0.02, 0.3, gaussian_filter(h, px(8)) - h)
        out['rock'] = np.maximum(out['rock'], f['hardTop'] * (1 - 0.8 * soil))
    out['talus'] = np.clip(np.maximum(f['talus'], f['talusW']) if 'talusW' in f else f['talus'], 0, 1)
    out['salt'] = np.clip(f['salt'], 0, 1)
    out['deposit'] = np.clip(f['deposit'], 0, 1)
    out['flow'] = np.clip(f['flow'], 0, 1)
    out['sand'] = smoothstep(0.02, 0.35, f['sandM']) * (1 - out['rock'])
    # silt: the lows of the floors and fans, where the last water stood
    low = gaussian_filter(h, px(6)) - h
    out['silt'] = out['deposit'] * smoothstep(0.02, 0.25, low) * (1 - smoothstep(4, 10, sl)) * (1 - out['sand'])
    allu = 'allu_open' in f
    if allu:                                # the fans' swales and dead threads, where the last water stood
        out['silt'] = np.maximum(out['silt'], 0.85 * f['allu_swale'] * (1 - smoothstep(4, 10, sl)) * (1 - out['sand']) * (1 - out['rock']))
    loose = np.clip(1 - out['rock'] - out['talus'] - out['salt'], 0, 1)
    out['gravel'] = np.clip(loose - out['sand'] - out['silt'], 0, 1)
    # pavement: flat gravel off the active threads, armoured over a long time
    active = np.maximum(f['wash'] * smoothstep(0.2, 0.8, f['thread']), smoothstep(0.55, 0.8, out['flow']))
    if 'channel' in f:
        active = np.maximum(active, np.maximum(f['channel'], f['bar']))
    if allu:                                # the fans' active threads and bars stay loose
        active = np.maximum(active, np.maximum(f['allu_thread'], f['allu_bar']) * (1 - f['allu_age']))
    out['pavement'] = out['gravel'] * (1 - smoothstep(3, 8, sl)) * (1 - active)
    if allu:                                # on a fan pavement is age: none on the active belt, some on the young lobes, closed on the old surfaces
        out['pavement'] = np.where(f['allu_open'] > 0.5, out['pavement'] * smoothstep(0.25, 0.85, f['allu_age']), out['pavement'])
    if 'terrace' in f:                      # the old floors left standing are armoured longest
        out['pavement'] = np.maximum(out['pavement'], out['gravel'] * f['terrace'] * (1 - smoothstep(6, 12, sl)))
    # ledge: a hard bed's flat top with a cliff close by
    cliff = maximum_filter(smoothstep(55, 70, sl), size=int(2 * px(12)) + 1)
    out['ledge'] = smoothstep(0.5, 0.75, hard) * (1 - smoothstep(22, 38, sl)) * cliff * np.maximum(out['rock'], smoothstep(0.3, 0.6, f['rock']))
    # fresh scars: the steepest faces, where joints open
    joint = smoothstep(0.2, 1.2, f['crack']) if 'crack' in f else np.zeros_like(h)
    out['fresh'] = out['rock'] * smoothstep(68, 84, sl) * np.clip(0.35 + 0.65 * joint, 0, 1)
    if 'freshW' in f:
        out['fresh'] = np.maximum(out['fresh'], np.clip(f['freshW'], 0, 1))
    if 'ledgeW' in f:
        out['ledge'] = np.maximum(out['ledge'], np.clip(f['ledgeW'], 0, 1))
    # varnish: everything exposed long enough darkens; bare faces by age, pavement stones most of all
    out['varnish'] = np.clip(np.maximum(out['rock'] * (1 - out['fresh']) * (0.45 + 0.4 * smoothstep(0.5, 0.9, hard)),
                                        out['pavement'] * (0.55 + 0.4 * f['allu_age'] if allu else 0.9)), 0, 1)
    out['shelter'] = np.clip(1 - f['speed'], 0, 1)
    out['bed'] = f['strata'].astype(np.float32)
    # blocks: as thick as the hard bed that feeds the apron, coarser toward its toe
    top, foot = maximum_filter(h, size=int(2 * px(40)) + 1), minimum_filter(h, size=int(2 * px(40)) + 1)
    down = 1 - np.clip((h - foot) / np.maximum(top - foot, 1e-3), 0, 1)
    feed = maximum_filter(hard * out['rock'], size=int(2 * px(30)) + 1)
    out['block'] = out['talus'] * (0.15 + 2.6 * feed * (0.25 + 0.75 * down))
    if 'blockW' in f:                       # walls.py knows the size of what fell: a share of the bed's blocks, fine at the top, coarse at the toe
        out['block'] = np.where(f['blockW'] > 0, f['blockW'], out['block'])
    if allu:                                # boulder trains on the levees beside the fans' threads
        out['block'] = np.maximum(out['block'], f['allu_boulderM'] * (1 - out['sand']))
    out['wind'] = np.stack([f['vx'] * f['speed'] * wind_ms, f['vz'] * f['speed'] * wind_ms])
    return {k: v.astype(np.float32) for k, v in out.items()}


def publish(src, dest):
    """Copy `src` beside `dest` under a new name, then rename it over; keep the last two in `old/`."""
    parent, name = os.path.split(dest.rstrip('/\\'))
    stamp = time.strftime('%Y%m%d-%H%M%S')
    new = os.path.join(parent, f'.{name}-{stamp}')
    shutil.copytree(src, new)
    old = os.path.join(parent, 'old')
    if os.path.exists(dest):
        os.makedirs(old, exist_ok=True)
        os.replace(dest, os.path.join(old, f'{name}-{stamp}'))
        for d in sorted(d for d in os.listdir(old) if d.startswith(name + '-'))[:-2]:
            shutil.rmtree(os.path.join(old, d), ignore_errors=True)
    os.replace(new, dest)


def share(dest, tile, h, f, cell, x0, z0, meta, wind_ms):
    """Write a tile's shared set into `dest` (a local folder; `publish` puts it in the shared one):
    `h` and every field rows south first (finish.py's frame). Returns the masks."""
    m = masks(dict(f, h=h), cell, wind_ms)
    n = h.shape[0]
    size = (n - 1) * cell
    up = lambda q: np.ascontiguousarray(q[..., ::-1, :])

    def write(d):
        np.save(os.path.join(d, 'height.npy'), up(h))
        write_exr(os.path.join(d, 'height.exr'), {'Y': up(h)})
        for k, v in m.items():
            np.save(os.path.join(d, f'{k}.npy'), up(v))
            write_exr(os.path.join(d, f'{k}.exr'), {'X': up(v[0]), 'Z': up(v[1])} if k == 'wind' else {'Y': up(v)})
        json.dump({'note': 'heights (metres, the region datum) for the cameras: rows north first, corner-aligned; x0, z0 the south-west corner',
                   'tiles': [{'name': tile, 'file': 'height.npy', 'x0': x0, 'z0': z0, 'size': size, 'samples': n}]},
                  open(os.path.join(d, 'heights.json'), 'w'), indent=1)
        info = dict(meta, tile=tile, samples=n, cell=cell, size=size,
                    window={'x0': x0, 'z0': z0, 'size': size, 'centre': [x0 + size / 2, z0 + size / 2]},
                    rows='row 0 is the north edge, column 0 the west edge; corner-aligned',
                    frame='x east, z north, metres from the region centre; USD (x, y, z) = (east, up, -north)',
                    files={k: [f'{k}.npy', f'{k}.exr'] for k in ('height',) + NAMES}, notes=NOTES, windMs=wind_ms,
                    stats={k: {'mean': round(float(v.mean()), 4), 'max': round(float(v.max()), 4)} for k, v in m.items() if k != 'wind'})
        json.dump(info, open(os.path.join(d, 'meta.json'), 'w'), indent=1)
    os.makedirs(dest, exist_ok=True)
    write(dest)
    return m


if __name__ == '__main__':
    import sys
    publish(sys.argv[1], sys.argv[2])
    print(f'published {sys.argv[1]} to {sys.argv[2]}')
