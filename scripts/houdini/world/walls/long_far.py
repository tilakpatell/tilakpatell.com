"""Long walls: M/walls/kit/far.json, one row a wall, from each wall's newest meta.json:
its size, its rock, the rectangle that is rock from edge to edge, the heights of its bed lines.

    python -I long_far.py id [id ...]
"""
import json
import os
import sys

KIT = 'C:/Users/tilak/tatooine-master/walls/kit'


def main(ids):
    path = os.path.join(KIT, 'far.json')
    doc = json.load(open(path)) if os.path.exists(path) else {}
    doc.setdefault('note', 'Long walls, seen from 60 m to 2 km. Metres; each wall: x along it, y up, front +z, '
                           'origin at the middle of its foot. rock_rect = [x0, x1, y0, y1], the front is rock '
                           'from edge to edge inside it. bed_lines_y: heights of the visible beds (ledges and '
                           'overhangs), from the mid mesh. lod "mid": 8K maps, displaced; "far": 2K maps.')
    doc.setdefault('walls', {})
    for wid in ids:
        cur = json.load(open(os.path.join(KIT, wid, 'current.json')))
        meta = json.load(open(os.path.join(KIT, wid, cur['version'], 'meta.json')))
        fr = meta['frame']
        doc['walls'][wid] = dict(
            usd=f'walls/kit/{wid}/piece.usd', version=cur['version'], rock=meta['rock'], size_m=meta['size_m'],
            rock_rect=fr['rock_rect_xy'], bed_lines_y=fr['bed_lines_y'],
            triangles=dict(mid=meta['lods']['mid']['triangles'], far=meta['lods']['far']['triangles']),
            texel_m_8k=round(meta['textures']['texel_m'], 4), displacement_m=meta['lods']['mid']['displacement_m'],
            credit=dict(page=meta['credit'].get('page') or meta['credit'].get('source'),
                        author=meta['credit'].get('author'),
                        licence=meta['credit'].get('licence')))
    with open(path + '.new', 'w') as f:
        json.dump(doc, f, indent=1)
    os.replace(path + '.new', path)
    print(json.dumps(doc, indent=1))


if __name__ == '__main__':
    main(sys.argv[1:])
