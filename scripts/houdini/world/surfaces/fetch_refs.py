"""Fetch the reference photographs the surfaces are judged beside, from
Wikimedia Commons, with their author and licence written down.

    python fetch_refs.py [--planet tatooine]

The recipe's `refs` maps a surface to Commons file titles. Each photograph
goes to the shared folder's surfaces/refs/ (outside git), its credit into
surfaces/refs/credits.json: title, page, author, licence. Only freely
licensed files are kept (CC0, public domain, CC BY, CC BY-SA).
"""
import argparse
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import SHARED, recipe

UA = {'User-Agent': 'terrain-tool/1.0'}
FREE = ('CC0', 'Public domain', 'CC BY', 'CC BY-SA')


def get(url):
    for attempt in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
                return r.read()
        except Exception as e:                       # Commons limits bursts: wait and try again
            time.sleep(10 * (attempt + 1))
            last = e
    raise last


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--planet', default='tatooine')
    a = ap.parse_args()
    out = os.path.join(SHARED, 'surfaces', 'refs')
    os.makedirs(out, exist_ok=True)
    cpath = os.path.join(out, 'credits.json')
    credits = json.load(open(cpath, encoding='utf-8')) if os.path.exists(cpath) else {}
    for surface, titles in recipe(a.planet).get('refs', {}).items():
        for title in titles:
            name = re.sub(r'[^A-Za-z0-9._-]+', '-', title.replace('File:', ''))
            if name in credits and os.path.exists(os.path.join(out, name)):
                continue
            q = urllib.parse.urlencode({'action': 'query', 'format': 'json', 'titles': title, 'prop': 'imageinfo',
                                        'iiprop': 'url|extmetadata', 'iiextmetadatafilter': 'LicenseShortName|Artist'})
            info = json.loads(get('https://commons.wikimedia.org/w/api.php?' + q))
            page = next(iter(info['query']['pages'].values()))
            ii = page['imageinfo'][0]
            meta = ii.get('extmetadata', {})
            lic = meta.get('LicenseShortName', {}).get('value', '')
            if not lic.startswith(FREE):
                print(f'skipped (licence {lic!r}): {title}')
                continue
            with open(os.path.join(out, name), 'wb') as f:
                f.write(get(ii['url']))
            credits[name] = {'surface': surface, 'title': title, 'page': ii['descriptionurl'], 'licence': lic,
                             'author': re.sub('<[^>]+>', '', meta.get('Artist', {}).get('value', '')).strip()}
            print('got', name, lic, flush=True)
            time.sleep(3)
    with open(cpath, 'w', encoding='utf-8') as f:
        json.dump(credits, f, indent=1)


if __name__ == '__main__':
    main()
