# -*- coding: utf-8 -*-
"""把平视立面图转成 2.5D 俯视观感，并与底图其它建筑对齐。

真正意义上的 2.5D 需要「屋顶上表面」的信息，立面图里并不存在，
所以这里做的是观感近似：
  1. 顶部透视收窄（keystone），模拟向下俯视的透视；
  2. 竖向拉长到旧画法的比例（立面图比 2.5D 画法扁）；
  3. 补一枚柔和接地阴影，避免贴上去像浮在空中。

用法：
    python scripts/elevate-25d.py            # 生成对比图 _crop/25d-compare.png
    python scripts/elevate-25d.py --write    # 覆盖 assets/source/*-25d.png
"""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PREVIEW = os.path.join(ROOT, "_crop", "25d-compare.png")

# 源图 -> 输出名
SOURCES = {
    "new-hall": os.path.join(ROOT, "assets", "source", "new-hall.jpg"),
    "new-tiananmen": os.path.join(ROOT, "assets", "source", "new-tiananmen.jpg"),
}

# 竖向拉长比例：立面图 -> 2.5D 画法
HEIGHT_STRETCH = 1.0
# 顶部相对底部的收窄量（占宽度比例）
TOP_INSET = 0.045


def cutout_alpha(path, white=238):
    """白底转透明：四边泛洪，只吃与边缘连通的近白。"""
    from collections import deque

    arr = np.asarray(Image.open(path).convert("RGB"))
    h, w, _ = arr.shape
    near_white = (arr >= white).all(axis=2)
    bg = np.zeros((h, w), dtype=bool)
    queue = deque()

    def push(x, y):
        if 0 <= x < w and 0 <= y < h and near_white[y, x] and not bg[y, x]:
            bg[y, x] = True
            queue.append((x, y))

    for x in range(w):
        push(x, 0)
        push(x, h - 1)
    for y in range(h):
        push(0, y)
        push(w - 1, y)
    while queue:
        x, y = queue.popleft()
        push(x + 1, y)
        push(x - 1, y)
        push(x, y + 1)
        push(x, y - 1)

    alpha = np.where(bg, 0, 255).astype(np.uint8)
    out = Image.fromarray(np.dstack([arr, alpha]).astype(np.uint8), "RGBA")
    return out.crop(out.getbbox())


def find_coeffs(dest, src):
    """求 PIL PERSPECTIVE 需要的系数（输出坐标 -> 输入坐标）。"""
    matrix = []
    for (dx, dy), (sx, sy) in zip(dest, src):
        matrix.append([dx, dy, 1, 0, 0, 0, -sx * dx, -sx * dy])
        matrix.append([0, 0, 0, dx, dy, 1, -sy * dx, -sy * dy])
    a = np.array(matrix, dtype=float)
    b = np.array(src, dtype=float).reshape(8)
    return np.linalg.solve(a, b)


def elevate(sprite, stretch=HEIGHT_STRETCH, top_inset=TOP_INSET):
    """立面 -> 2.5D 观感：顶部收窄 + 竖向拉长。"""
    w, h = sprite.size
    # 先做 keystone：输出矩形四角映射回输入四角
    inset = w * top_inset
    src = [(0, 0), (w, 0), (w, h), (0, h)]
    dest = [(inset, 0), (w - inset, 0), (w, h), (0, h)]
    coeffs = find_coeffs(dest, src)
    warped = sprite.transform((w, h), Image.PERSPECTIVE, coeffs, Image.BICUBIC)

    # 透视会带出边缘空洞，裁掉透明边再拉长
    bbox = warped.getbbox()
    if bbox:
        warped = warped.crop(bbox)

    target_h = int(round(warped.height * stretch))
    return warped.resize((warped.width, target_h), Image.LANCZOS)


def contact_shadow(width, height, alpha=54):
    """接地阴影：椭圆 + 高斯模糊。"""
    pad = 26
    size = (width + pad * 2, height // 3 + pad * 2)
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    draw.ellipse(
        (pad, pad, pad + width, pad + height // 3),
        fill=(72, 58, 40, alpha),
    )
    return layer.filter(ImageFilter.GaussianBlur(10))


def main():
    tiles = []
    for name, path in SOURCES.items():
        flat = cutout_alpha(path)
        iso = elevate(flat)

        # 对比：原图 / 2.5D
        top = flat.resize((int(flat.width * 0.32), int(flat.height * 0.32)), Image.LANCZOS)
        bottom = iso.resize((int(iso.width * 0.32), int(iso.height * 0.32)), Image.LANCZOS)
        tile = Image.new("RGB", (max(top.width, bottom.width) + 40,
                                 top.height + bottom.height + 60), (246, 236, 217))
        tile.paste(top, (20, 20), top)
        tile.paste(bottom, (20, top.height + 40), bottom)
        tiles.append(tile)

        print("%-14s %dx%d -> %dx%d" % (name, flat.width, flat.height, iso.width, iso.height))

        if "--write" in sys.argv:
            out = os.path.join(ROOT, "assets", "source", name + "-25d.png")
            iso.save(out)
            print("  写入", out)

    width = sum(t.width for t in tiles) + 20 * (len(tiles) + 1)
    height = max(t.height for t in tiles) + 40
    sheet = Image.new("RGB", (width, height), (246, 236, 217))
    x = 20
    for t in tiles:
        sheet.paste(t, (x, 20))
        x += t.width + 20
    os.makedirs(os.path.dirname(PREVIEW), exist_ok=True)
    sheet.save(PREVIEW)
    print("对比图:", PREVIEW)


if __name__ == "__main__":
    main()
