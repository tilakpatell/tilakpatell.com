"""Enlarges Darth Vader's shipped maps four times with Real-ESRGAN, on the CPU.

    python scripts/crew-paint/upscale.py <RealESRGAN_x4plus.pth> <dir of PNG maps> <out dir> <name> [<name> ...]

Both networks (RRDBNet and the compact SRVGGNet, x4) are written out here so nothing
but torch is needed; the weights file says which it is. Their weights are the published
RealESRGAN_x4plus.pth and realesr-general-x4v3.pth (BSD-3-Clause, xinntao/Real-ESRGAN).
A map already enlarged in the out dir is left as it is.
The map is worked through in overlapping tiles, so a 2048 map fits in memory.
bake.py reads <name>.x4.png where there is one, and the plain map where there is not.
"""
import os
import sys

import cv2
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F


class Dense(nn.Module):
    def __init__(self, nf=64, gc=32):
        super().__init__()
        self.conv1 = nn.Conv2d(nf, gc, 3, 1, 1)
        self.conv2 = nn.Conv2d(nf + gc, gc, 3, 1, 1)
        self.conv3 = nn.Conv2d(nf + 2 * gc, gc, 3, 1, 1)
        self.conv4 = nn.Conv2d(nf + 3 * gc, gc, 3, 1, 1)
        self.conv5 = nn.Conv2d(nf + 4 * gc, nf, 3, 1, 1)

    def forward(self, x):
        a = F.leaky_relu(self.conv1(x), 0.2)
        b = F.leaky_relu(self.conv2(torch.cat((x, a), 1)), 0.2)
        c = F.leaky_relu(self.conv3(torch.cat((x, a, b), 1)), 0.2)
        d = F.leaky_relu(self.conv4(torch.cat((x, a, b, c), 1)), 0.2)
        return self.conv5(torch.cat((x, a, b, c, d), 1)) * 0.2 + x


class RRDB(nn.Module):
    def __init__(self):
        super().__init__()
        self.rdb1, self.rdb2, self.rdb3 = Dense(), Dense(), Dense()

    def forward(self, x):
        return self.rdb3(self.rdb2(self.rdb1(x))) * 0.2 + x


class RRDBNet(nn.Module):
    def __init__(self, blocks=23, nf=64):
        super().__init__()
        self.conv_first = nn.Conv2d(3, nf, 3, 1, 1)
        self.body = nn.Sequential(*[RRDB() for _ in range(blocks)])
        self.conv_body = nn.Conv2d(nf, nf, 3, 1, 1)
        self.conv_up1 = nn.Conv2d(nf, nf, 3, 1, 1)
        self.conv_up2 = nn.Conv2d(nf, nf, 3, 1, 1)
        self.conv_hr = nn.Conv2d(nf, nf, 3, 1, 1)
        self.conv_last = nn.Conv2d(nf, 3, 3, 1, 1)

    def forward(self, x):
        f = self.conv_first(x)
        f = f + self.conv_body(self.body(f))
        f = F.leaky_relu(self.conv_up1(F.interpolate(f, scale_factor=2, mode='nearest')), 0.2)
        f = F.leaky_relu(self.conv_up2(F.interpolate(f, scale_factor=2, mode='nearest')), 0.2)
        return self.conv_last(F.leaky_relu(self.conv_hr(f), 0.2))


class Compact(nn.Module):
    """SRVGGNetCompact, the network of realesr-general-x4v3.pth: some twenty times quicker, a little softer."""

    def __init__(self, nf=64, convs=32):
        super().__init__()
        layers = [nn.Conv2d(3, nf, 3, 1, 1), nn.PReLU(nf)]
        for _ in range(convs):
            layers += [nn.Conv2d(nf, nf, 3, 1, 1), nn.PReLU(nf)]
        layers.append(nn.Conv2d(nf, 3 * 16, 3, 1, 1))
        self.body = nn.ModuleList(layers)

    def forward(self, x):
        out = x
        for layer in self.body:
            out = layer(out)
        return F.pixel_shuffle(out, 4) + F.interpolate(x, scale_factor=4, mode='nearest')


def enlarge(net, im, tile=192, pad=16):
    """im: HxWx3 float RGB in 0..1. Returns it four times the size."""
    h, w = im.shape[:2]
    out = np.zeros((h * 4, w * 4, 3), np.float32)
    src = np.pad(im, ((pad, pad), (pad, pad), (0, 0)), mode='wrap')      # the maps tile, so the edge reads its far side
    for y in range(0, h, tile):
        for x in range(0, w, tile):
            th, tw = min(tile, h - y), min(tile, w - x)
            t = torch.from_numpy(src[y:y + th + 2 * pad, x:x + tw + 2 * pad].transpose(2, 0, 1))[None]
            with torch.no_grad():
                o = net(t)[0].clamp(0, 1).numpy().transpose(1, 2, 0)
            out[y * 4:(y + th) * 4, x * 4:(x + tw) * 4] = o[pad * 4:(pad + th) * 4, pad * 4:(pad + tw) * 4]
        print(f'  row {y + tile}/{h}', flush=True)
    return out


def main():
    weights, src, out, names = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:]
    os.makedirs(out, exist_ok=True)
    state = torch.load(weights, map_location='cpu', weights_only=True)
    state = state.get('params_ema', state.get('params', state))
    net = Compact() if 'body.0.weight' in state else RRDBNet()     # (the file says which network it is)
    net.load_state_dict(state, strict=True)
    net.eval()
    for name in names:
        if os.path.exists(os.path.join(out, name + '.x4.png')):
            continue
        im = cv2.imread(os.path.join(src, name + '.png'), cv2.IMREAD_COLOR)[:, :, ::-1].astype(np.float32) / 255
        print(name, im.shape, flush=True)
        big = enlarge(net, np.ascontiguousarray(im))
        cv2.imwrite(os.path.join(out, name + '.x4.png'), (big[:, :, ::-1] * 255 + 0.5).astype(np.uint8))


if __name__ == '__main__':
    main()
