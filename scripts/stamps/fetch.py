"""Fetch each landform stamp's window of real elevation and resample it to a
square grid in metres (scripts/stamps/recipes.json says which place, which
source, how wide). Writes <out>/<id>.f32 (little-endian float32, row 0 the
north edge) and <out>/<id>.json ({w, h, cellM}). build.mjs cleans these.

  python3 -I scripts/stamps/fetch.py --out <dir> [--cell 256] [ids...]

Sources (credits in src/astra/CREDITS.md):
  copernicus-glo90  Copernicus DEM GLO-90, 1 degree COG tiles, AWS open data
  copernicus-glo30  Copernicus DEM GLO-30, the same at 1 arc second (30 m)
  mola-megdr128     MGS MOLA MEGDR, 128 pixels a degree, PDS Geosciences
  lola-gdr64        LRO LOLA GDR, 64 pixels a degree, PDS Geosciences
The downloads are untrusted data: kept under <out>/raw, only decoded here.
"""
import io, json, math, os, sys, urllib.request
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
RADIUS = {'earth': 6371000.0, 'mars': 3389500.0, 'moon': 1737400.0}


def get(url, out, rng=None):
    os.makedirs(os.path.dirname(out), exist_ok=True)
    if os.path.exists(out):
        return open(out, 'rb').read()
    req = urllib.request.Request(url, headers={'User-Agent': 'landform-stamps/1'})
    if rng:
        req.add_header('Range', 'bytes=%d-%d' % rng)
    try:
        data = urllib.request.urlopen(req, timeout=300).read()
    except urllib.error.HTTPError as e:
        if e.code in (403, 404):
            return None
        raise
    open(out, 'wb').write(data)
    return data


def copernicus(lat, lon, raw, arcsec=30):
    """A sampler of heights at arrays of lat, lon from GLO-90 (arcsec 30) or GLO-30 (10) tiles."""
    tiles = {}

    def tile(la, lo):
        key = (la, lo)
        if key not in tiles:
            name = 'Copernicus_DSM_COG_%d_%s%02d_00_%s%03d_00_DEM' % (arcsec, 'N' if la >= 0 else 'S', abs(la), 'E' if lo >= 0 else 'W', abs(lo))
            bucket = 'copernicus-dem-90m' if arcsec == 30 else 'copernicus-dem-30m'
            data = get('https://%s.s3.amazonaws.com/%s/%s.tif' % (bucket, name, name), os.path.join(raw, name + '.tif'))
            tiles[key] = None if data is None else np.array(Image.open(io.BytesIO(data)), dtype=np.float64)
        return tiles[key]

    out = np.zeros(lat.shape)
    la0, lo0 = np.floor(lat).astype(int), np.floor(lon).astype(int)
    for la, lo in sorted(set(zip(la0.ravel().tolist(), lo0.ravel().tolist()))):
        t = tile(la, lo)
        m = (la0 == la) & (lo0 == lo)
        if t is None:
            continue  # the sea: no tile
        h, w = t.shape
        x = (lon[m] - lo) * w
        y = (la + 1 - lat[m]) * h
        out[m] = bilinear(t, x - 0.5, y - 0.5)
    return out


def bilinear(t, x, y):
    h, w = t.shape
    x = np.clip(x, 0, w - 1.001)
    y = np.clip(y, 0, h - 1.001)
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - i, y - j
    return (t[j, i] * (1 - fx) + t[j, i + 1] * fx) * (1 - fy) + (t[j + 1, i] * (1 - fx) + t[j + 1, i + 1] * fx) * fy


def equirect(url, raw, name, lines, samples, dtype, scale, row_of, col_of, lat, lon):
    """Range-read only the rows the window needs from a raw equirectangular image."""
    r = row_of(lat)
    r0, r1 = int(math.floor(r.min())) - 2, int(math.ceil(r.max())) + 2
    r0, r1 = max(r0, 0), min(r1, lines - 1)
    size = np.dtype(dtype).itemsize
    data = get(url, os.path.join(raw, '%s-%d-%d.img' % (name, r0, r1)), (r0 * samples * size, (r1 + 1) * samples * size - 1))
    t = np.frombuffer(data, dtype=dtype).reshape(r1 - r0 + 1, samples).astype(np.float64) * scale
    return bilinear(t, col_of(lon) % samples, r - r0)


def window(rec, cell):
    """Latitudes and longitudes of a cell x cell grid over the recipe's footprint."""
    R = RADIUS[rec['body']]
    half = rec['footprintKm'] * 500.0
    s = (np.arange(cell) + 0.5) / cell * 2 * half - half
    x, y = np.meshgrid(s, -s)  # row 0 is the north edge
    lat = rec['lat'] + np.degrees(y / R)
    lon = rec['lon'] + np.degrees(x / (R * np.cos(np.radians(rec['lat']))))
    return lat, lon


def fetch(rec, out, cell):
    raw = os.path.join(out, 'raw')
    lat, lon = window(rec, cell)
    src = rec['source']
    if src == 'copernicus-glo90':
        h = copernicus(lat, lon, raw)
    elif src == 'copernicus-glo30':
        h = copernicus(lat, lon, raw, 10)
    elif src == 'mola-megdr128':
        lo = lon % 360
        tlat = 44 if rec['lat'] >= 0 else 0
        tlon = int(lo.min() // 90) * 90
        name = 'megt%02d%s%03dhb' % (abs(tlat), 'n' if tlat >= 0 else 's', tlon)
        h = equirect('https://pds-geosciences.wustl.edu/mgs/mgs-m-mola-5-megdr-l3-v1/mgsl_300x/meg128/%s.img' % name, raw, name,
                     5632, 11520, '>i2', 1.0, lambda a: (tlat - a) * 128 - 0.5, lambda b: (b % 360 - tlon) * 128 - 0.5, lat, lon)
    elif src == 'lola-gdr64':
        h = equirect('https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/cylindrical/img/ldem_64.img', raw, 'ldem_64',
                     11520, 23040, '<i2', 0.5, lambda a: 5759.5 - a * 64, lambda b: (b % 360 - 180) * 64 + 11519.5, lat, lon)
    else:
        raise SystemExit('unknown source ' + src)
    cellM = rec['footprintKm'] * 1000.0 / cell
    h.astype('<f4').tofile(os.path.join(out, rec['id'] + '.f32'))
    json.dump({'w': cell, 'h': cell, 'cellM': cellM}, open(os.path.join(out, rec['id'] + '.json'), 'w'))
    print('%-14s %s  %d x %d of %.0f m  %.0f..%.0f m' % (rec['id'], src, cell, cell, cellM, h.min(), h.max()))


def main(argv):
    out, cell, ids = None, 1024, []
    it = iter(argv)
    for a in it:
        if a == '--out': out = next(it)
        elif a == '--cell': cell = int(next(it))
        else: ids.append(a)
    if not out:
        raise SystemExit(__doc__)
    recipes = json.load(open(os.path.join(HERE, 'recipes.json')))['stamps']
    for rec in recipes:
        if not ids or rec['id'] in ids:
            fetch(rec, out, cell)


if __name__ == '__main__':
    main(sys.argv[1:])
