"""Photographs to judge models beside, from Wikimedia Commons, with their credits.

    python -I refs.py <out dir> "<search words>" [--max 8] [--width 2560]

Takes only files whose licence is CC0, public domain, CC BY or CC BY-SA, and
writes `credits.json` beside them: title, author, licence, page. Photographs
are for judging frames; they are never committed or shipped.
"""

import argparse
import json
import os
import re
import urllib.parse
import urllib.request

API = "https://commons.wikimedia.org/w/api.php"
UA = "tilakpatell.com-refs/1.0 (reference photographs for a model turntable)"
OK = re.compile(r"^(cc0|public domain|pd|cc by(-sa)?( \d\.\d)?)", re.I)


def call(params):
    url = API + "?" + urllib.parse.urlencode({**params, "format": "json"})
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=60) as r:
        return json.loads(r.read())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("out")
    ap.add_argument("words")
    ap.add_argument("--max", type=int, default=8)
    ap.add_argument("--width", type=int, default=2560)
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    cpath = os.path.join(a.out, "credits.json")
    credits = json.load(open(cpath)) if os.path.exists(cpath) else {}
    res = call({"action": "query", "generator": "search", "gsrsearch": f"filetype:bitmap {a.words}", "gsrnamespace": 6,
                "gsrlimit": 40, "prop": "imageinfo", "iiprop": "url|extmetadata|size", "iiurlwidth": a.width})
    got = 0
    for page in sorted(res.get("query", {}).get("pages", {}).values(), key=lambda p: p.get("index", 0)):
        info = (page.get("imageinfo") or [{}])[0]
        meta = info.get("extmetadata", {})
        lic = meta.get("LicenseShortName", {}).get("value", "")
        if not OK.match(lic) or info.get("width", 0) < 1600:
            continue
        name = re.sub(r"[^A-Za-z0-9._-]+", "-", page["title"].split(":", 1)[1])[:90]
        if not name.lower().endswith((".jpg", ".jpeg", ".png")):
            continue
        path = os.path.join(a.out, name)
        if not os.path.exists(path):
            req = urllib.request.Request(info.get("thumburl") or info["url"], headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=120) as r, open(path, "wb") as f:
                f.write(r.read())
        author = re.sub(r"<[^>]+>", "", meta.get("Artist", {}).get("value", "")).strip()
        credits[name] = {"title": page["title"], "author": author, "licence": lic, "page": info.get("descriptionurl"), "search": a.words}
        print(name, "|", lic, "|", author[:40])
        got += 1
        if got >= a.max:
            break
    with open(cpath, "w") as f:
        json.dump(credits, f, indent=1, ensure_ascii=False)


main()
