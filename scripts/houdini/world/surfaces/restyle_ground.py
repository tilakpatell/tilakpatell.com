"""A new version of published ground patches with only the material changed:
the data files are hard-linked from the old version (never copied, never
changed), the mesh and material made again by ground_usd.py, then published.

    hython restyle_ground.py surfaces/ground-v2 v002 v003 ground walk wall
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ground_usd  # noqa: E402
import publish_ground  # noqa: E402

KEEP = ('height.npy', 'albedo.png', 'rough.png', 'which.png', 'which_b.png', 'surfaces.npy', 'ground.json', 'repeat.json', 'repeat.png', 'preview.png')


def main():
    root = os.path.join(ground_usd.SHARED, *sys.argv[1].split('/'))
    old, new = sys.argv[2], sys.argv[3]
    for shot in sys.argv[4:]:
        a, b = os.path.join(root, shot, old), os.path.join(root, shot, new)
        if os.path.exists(b):
            raise SystemExit(f'{b} is there already: a published version is never changed')
        os.makedirs(b)
        for f in os.listdir(a):
            if f in KEEP or f.startswith('st_'):
                os.link(os.path.join(a, f), os.path.join(b, f))
        ground_usd.make(b)
        publish_ground.publish(root, new, shot)


if __name__ == '__main__':
    main()
