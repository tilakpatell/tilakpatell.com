# usage: python3 glbshrink.py in.glb out.glb [maxTexture=1024] [jpegQuality=86]
import sys, json, struct, io
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]; MAX = int(sys.argv[3]) if len(sys.argv) > 3 else 1024; Q = int(sys.argv[4]) if len(sys.argv) > 4 else 86
d = open(src, 'rb').read(); jl = struct.unpack_from('<I', d, 12)[0]; J = json.loads(d[20:20 + jl]); B = d[20 + jl + 8:]
views = J['bufferViews']; chunks = [bytes(B[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]) for v in views]
normals = {t['normalTexture']['index'] for m in J.get('materials', []) if (t := m) and 'normalTexture' in m}
src_of = {i: t.get('source') for i, t in enumerate(J.get('textures', []))}; nimg = {src_of[i] for i in normals}
for i, im in enumerate(J.get('images', [])):
    if 'bufferView' not in im: continue
    img = Image.open(io.BytesIO(chunks[im['bufferView']])); w, h = img.size; k = min(1, MAX / max(w, h))
    if k < 1: img = img.resize((int(w * k), int(h * k)), Image.LANCZOS)
    out = io.BytesIO()
    if img.mode in ('RGBA', 'LA') and img.getextrema()[-1][0] < 250: img.save(out, 'PNG', optimize=True); im['mimeType'] = 'image/png'
    else: img.convert('RGB').save(out, 'JPEG', quality=92 if i in nimg else Q); im['mimeType'] = 'image/jpeg'
    print('image', i, (w, h), '->', img.size, len(chunks[im['bufferView']]), '->', out.tell()); chunks[im['bufferView']] = out.getvalue()
buf = bytearray()
for v, c in zip(views, chunks):
    while len(buf) % 4: buf.append(0)
    v['byteOffset'] = len(buf); v['byteLength'] = len(c); buf += c
while len(buf) % 4: buf.append(0)
J['buffers'] = [{'byteLength': len(buf)}]; js = json.dumps(J, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
open(dst, 'wb').write(b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(buf)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(buf)) + b'BIN\x00' + bytes(buf))
print('out', 12 + 16 + len(js) + len(buf))
