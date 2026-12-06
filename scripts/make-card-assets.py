# -*- coding: utf-8 -*-
"""生成资料卡用的图标与建筑主图。

- 4 个图标：去白底 → 裁边 → 缩到 256px
- 7 张建筑主图：从底图里按包围盒裁出建筑，泛洪去掉米色地面 → 透明 PNG
"""
import os
from collections import deque

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "assets", "source")
UI = os.path.join(ROOT, "assets", "ui")
HERO = os.path.join(UI, "heroes")
os.makedirs(HERO, exist_ok=True)

ICONS = {
    "puzzle": "icon-puzzle-src.png",
    "3d": "icon-3d-src.png",
    "book": "icon-book-src.png",
    "calendar": "icon-calendar-src.png",
}

# 从底图抠主图：id -> (x, y, w, h)
HEROES = {
    "yongdingmen": (360, 1382, 320, 120),
    "tiantan": (690, 1172, 165, 192),
    "zhengyangmen": (395, 1140, 245, 116),
    "gugong": (400, 420, 225, 132),
    "zhonggulou": (440, 10, 155, 246),
    "xiannongtan": (145, 1310, 215, 100),
    "jianlou": (408, 1255, 220, 126),
}


def strip_white(im, white=236, feather=1):
    # 已经是带透明通道的 PNG：直接沿用它的 alpha（转 RGB 会把透明处变成黑色）
    if im.mode in ("RGBA", "LA"):
        rgba = im.convert("RGBA")
        a = np.asarray(rgba)[:, :, 3]
        if (a == 0).mean() > 0.02:
            return rgba.crop(rgba.getbbox())
    arr = np.asarray(im.convert("RGB"))
    h, w, _ = arr.shape
    near = (arr >= white).all(axis=2)
    bg = np.zeros((h, w), bool)
    q = deque()

    def push(x, y):
        if 0 <= x < w and 0 <= y < h and near[y, x] and not bg[y, x]:
            bg[y, x] = True
            q.append((x, y))

    for x in range(w):
        push(x, 0)
        push(x, h - 1)
    for y in range(h):
        push(0, y)
        push(w - 1, y)
    while q:
        x, y = q.popleft()
        push(x + 1, y)
        push(x - 1, y)
        push(x, y + 1)
        push(x, y - 1)

    alpha = np.where(bg, 0, 255).astype(np.uint8)
    out = Image.fromarray(np.dstack([arr, alpha]).astype(np.uint8), "RGBA")
    return out.crop(out.getbbox())


def strip_ground(im, tol=32, feather=2):
    """底图里的米色地面 → 透明。从四周泛洪，只吃与边缘连通的近背景色。"""
    arr = np.asarray(im.convert("RGB")).astype(np.int16)
    h, w, _ = arr.shape
    ring = np.concatenate([arr[0, :, :], arr[h - 1, :, :], arr[:, 0, :], arr[:, w - 1, :]])
    bg_color = np.median(ring, axis=0)
    dist = np.sqrt(((arr - bg_color) ** 2).sum(axis=2))
    near = dist < tol

    bg = np.zeros((h, w), bool)
    q = deque()

    def push(x, y):
        if 0 <= x < w and 0 <= y < h and near[y, x] and not bg[y, x]:
            bg[y, x] = True
            q.append((x, y))

    for x in range(w):
        push(x, 0)
        push(x, h - 1)
    for y in range(h):
        push(0, y)
        push(w - 1, y)
    while q:
        x, y = q.popleft()
        push(x + 1, y)
        push(x - 1, y)
        push(x, y + 1)
        push(x, y - 1)

    alpha = np.where(bg, 0, 255).astype(np.uint8)
    out = Image.fromarray(np.dstack([arr.astype(np.uint8), alpha]).astype(np.uint8), "RGBA")
    return out.crop(out.getbbox())


def main():
    for key, name in ICONS.items():
        path = os.path.join(SRC, name)
        if not os.path.exists(path):
            print("缺图标:", path)
            continue
        im = strip_white(Image.open(path))
        im.thumbnail((256, 256), Image.LANCZOS)
        out = os.path.join(UI, "icon-%s.png" % key)
        im.save(out)
        print("图标", key, im.size, "->", os.path.relpath(out, ROOT))

    # 用描边脚本的分割结果抠图：只留该建筑自身，alpha 直接取掩码
    import importlib.util

    spec = importlib.util.spec_from_file_location(
        "trace", os.path.join(ROOT, "scripts", "trace-colliders.py"))
    trace = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(trace)

    base = Image.open(os.path.join(ROOT, "assets", "map", "base-map.jpg")).convert("RGB")
    arr = np.asarray(base, dtype=np.int16)

    for bid, (x, y, w, h) in HEROES.items():
        mask, (ox, oy) = trace.building_mask(arr, x, y, w, h, None)
        if not mask.any():
            print("主图", bid, "未找到")
            continue

        # 整栋都要：屋顶与墙体常被切成几个连通域，这里取并集
        ys, xs = np.nonzero(mask)
        pad = 4
        y0 = max(0, ys.min() - pad)
        y1 = min(mask.shape[0] - 1, ys.max() + pad)
        x0 = max(0, xs.min() - pad)
        x1 = min(mask.shape[1] - 1, xs.max() + pad)

        alpha = np.zeros_like(mask)
        alpha[y0:y1 + 1, x0:x1 + 1] = mask[y0:y1 + 1, x0:x1 + 1]
        # 把掩码外扩 1px，盖掉描边处的锯齿
        grown = alpha.copy()
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                grown |= np.roll(np.roll(alpha, dy, axis=0), dx, axis=1)

        sub = arr[y0 + oy:y1 + oy + 1, x0 + ox:x1 + ox + 1]
        a = grown[y0:y1 + 1, x0:x1 + 1]
        cut = Image.fromarray(
            np.dstack([sub.astype(np.uint8), np.where(a, 255, 0).astype(np.uint8)]).astype(np.uint8),
            "RGBA")
        out = os.path.join(HERO, "%s.png" % bid)
        cut.save(out)
        print("主图", bid, cut.size)


main()
