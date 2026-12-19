"""Find and fetch reference photographs from Wikimedia Commons, with credits.

    python commons.py search "Category:Ong Jemel" [--limit 30]
    python commons.py fetch "File:Some photo.jpg" --shot ground --to REFS_DIR [--width 2400]

Only files whose licence is public domain, CC0, CC BY or CC BY-SA are taken;
the title, author, licence and page go into REFS_DIR/credits.json. Pictures
only: nothing is run from what is fetched.
"""
import argparse
import json
import os
import re
import sys
import urllib.parse
import urllib.request

API = 'https://commons.wikimedia.org/w/api.php'
UA = 'worldmaking-refs/1.0 (reference photographs for a rendering comparison)'
FREE = re.compile(r'^(cc0|public domain|pd|cc by(-sa)? [0-9.]+)', re.I)


def api(**params):
    params.update(format='json')
    req = urllib.request.Request(API + '?' + urllib.parse.urlencode(params), headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def strip(html):
    return re.sub(r'<[^>]+>', '', html or '').strip()


def info(titles, width=2400):
    d = api(action='query', titles='|'.join(titles), prop='imageinfo', iiprop='url|extmetadata|size', iiurlwidth=width)
    out = []
    for p in d['query']['pages'].values():
        if 'imageinfo' not in p:
            continue
        ii = p['imageinfo'][0]
        md = ii.get('extmetadata', {})
        out.append(dict(title=p['title'], licence=strip(md.get('LicenseShortName', {}).get('value')),
                        author=strip(md.get('Artist', {}).get('value')), page=ii.get('descriptionurl'),
                        url=ii.get('thumburl') or ii.get('url'), size=[ii.get('width'), ii.get('height')],
                        description=strip(md.get('ImageDescription', {}).get('value'))[:200]))
    return out


def search(cat, limit=30):
    if cat.startswith('Category:'):
        d = api(action='query', list='categorymembers', cmtitle=cat, cmtype='file', cmlimit=limit)
        titles = [m['title'] for m in d['query']['categorymembers']]
    else:
        d = api(action='query', list='search', srsearch=cat, srnamespace=6, srlimit=limit)
        titles = [m['title'] for m in d['query']['search']]
    res = []
    for i in range(0, len(titles), 20):
        res += info(titles[i:i + 20])
    return res


def safe_name(title):
    base = title.split(':', 1)[1]
    stem, ext = os.path.splitext(base)
    return re.sub(r'[^A-Za-z0-9]+', '-', stem).strip('-')[:80] + ext.lower()


def fetch(title, shot, to, width=2400):
    meta = info([title], width)
    if not meta:
        raise SystemExit(f'not found: {title}')
    m = meta[0]
    if not FREE.match(m['licence'] or ''):
        raise SystemExit(f'not a free licence: {m["licence"]} ({title})')
    folder = os.path.join(to, shot)
    os.makedirs(folder, exist_ok=True)
    name = safe_name(title)
    req = urllib.request.Request(m['url'], headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=120) as r, open(os.path.join(folder, name), 'wb') as f:
        f.write(r.read())
    cred_path = os.path.join(to, 'credits.json')
    creds = json.load(open(cred_path, encoding='utf-8')) if os.path.exists(cred_path) else {}
    creds[f'{shot}/{name}'] = dict(title=m['title'], licence=m['licence'], author=m['author'], page=m['page'], source='Wikimedia Commons')
    json.dump(creds, open(cred_path, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    return name, m


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest='cmd', required=True)
    s = sub.add_parser('search')
    s.add_argument('query')
    s.add_argument('--limit', type=int, default=30)
    f = sub.add_parser('fetch')
    f.add_argument('title')
    f.add_argument('--shot', required=True)
    f.add_argument('--to', required=True)
    f.add_argument('--width', type=int, default=2400)
    a = ap.parse_args()
    if a.cmd == 'search':
        for m in search(a.query, a.limit):
            ok = 'ok ' if FREE.match(m['licence'] or '') else 'no '
            print(f"{ok}{m['size'][0]}x{m['size'][1]} {m['licence']:14s} {m['title']} | {m['description'][:90]}")
    else:
        name, m = fetch(a.title, a.shot, a.to, a.width)
        print(name, m['licence'], m['author'])


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
