"""The nebula viewer, served from the checkout: three.js from node_modules and
the site's own loader (src/lib/three/sliceAtlas*.js), so nothing is vendored.

    python3 scripts/houdini/space/viewer/serve.py --data <bake dir> [--port 8731]

<bake dir> holds one folder per member (pillars-1, walls-1, ...), each with
meta.json and atlas-<n>.webp. Open http://127.0.0.1:8731/. POST
/save?name=<x>.png writes a full-size frame to <bake dir>/shots/ (names are
checked; nothing else is written).
"""
import argparse
import http.server
import os
import re
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
LIB = {
    "three.module.js": "node_modules/three/build/three.module.js",
    "three.core.js": "node_modules/three/build/three.core.js",
    "OrbitControls.js": "node_modules/three/examples/jsm/controls/OrbitControls.js",
    "sliceAtlas.js": "src/lib/three/sliceAtlas.js",
    "sliceAtlas.worker.js": "src/lib/three/sliceAtlas.worker.js",
    "sliceAtlasLayout.js": "src/lib/three/sliceAtlasLayout.js",
}
TYPES = {".js": "text/javascript", ".html": "text/html", ".json": "application/json", ".webp": "image/webp", ".png": "image/png"}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--port", type=int, default=8731)
    args = ap.parse_args()
    data = os.path.abspath(args.data)

    class Handler(http.server.BaseHTTPRequestHandler):
        def file(self, path):
            if not path or not os.path.isfile(path):
                return self.send_error(404)
            with open(path, "rb") as f:
                body = f.read()
            self.send_response(200)
            self.send_header("Content-Type", TYPES.get(os.path.splitext(path)[1], "application/octet-stream"))
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            path = urllib.parse.urlparse(self.path).path
            if path in ("/", "/index.html"):
                return self.file(os.path.join(HERE, "index.html"))
            if path.startswith("/lib/") and path[5:] in LIB:
                return self.file(os.path.join(ROOT, LIB[path[5:]]))
            if path.startswith("/data/"):
                rel = os.path.normpath(path[6:])
                if rel.startswith("..") or os.path.isabs(rel):
                    return self.send_error(403)
                return self.file(os.path.join(data, rel))
            self.send_error(404)

        def do_POST(self):
            url = urllib.parse.urlparse(self.path)
            name = urllib.parse.parse_qs(url.query).get("name", [""])[0]
            if url.path != "/save" or not re.fullmatch(r"[a-z0-9_-]{1,64}\.png", name):
                return self.send_error(400)
            os.makedirs(os.path.join(data, "shots"), exist_ok=True)
            with open(os.path.join(data, "shots", name), "wb") as f:
                f.write(self.rfile.read(int(self.headers["Content-Length"])))
            self.send_response(204)
            self.end_headers()

        def log_message(self, *a):
            pass

    print("http://127.0.0.1:%d/" % args.port, flush=True)
    http.server.ThreadingHTTPServer(("127.0.0.1", args.port), Handler).serve_forever()


main()
