# -*- coding: utf-8 -*-
"""把新立面贴图替换进底图：擦掉旧画法，贴上新图，输出预览。

用法：
    python scripts/replace-sprites.py            # 只生成预览 _crop/replace-preview.png
    python scripts/replace-sprites.py --write    # 写回 assets/map/base-map.jpg（旧图备份为 base-map-old.jpg）
"""
import os
import sys
from collections import deque

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))

import importlib.util

spec = importlib.util.spec_from_file_location("trace", os.path.join(ROOT, "scripts", "trace-colliders.py"))
trace = importlib.util.module_from_spec(spec)
spec.loader.exec_module(trace)

MAP = os.path.join(ROOT, "assets", "map", "base-map.jpg")
# 干净底图：优先用备份的原始底图，避免反复替换在同一张图上叠擦
ORIGINAL = os.path.join(os.path.dirname(ROOT), "backups", "base-map-old-d146f30.jpg")
PREVIEW = os.path.join(ROOT, "_crop", "replace-preview.png")

# 建筑 id -> 新贴图路径（优先用 2.5D 处理版）
REPLACE = {
    "dahuitang": os.path.join(ROOT, "assets", "source", "new-hall-25d.png"),
    "tiananmen": os.path.join(ROOT, "assets", "source", "new-tiananmen-25d.png"),
}


def cutout_alpha(path, white=238):
    """白底转透明：四边泛洪，只吃与边缘连通的近白。

    输入已经是带 alpha 的 PNG 时直接沿用它的透明通道（不要再转 RGB，否则透明处会变黑）。
    """
    im = Image.open(path)
    if im.mode in ("RGBA", "LA"):
        rgba = im.convert("RGBA")
        alpha = np.asarray(rgba)[:, :, 3]
        if (alpha == 0).mean() > 0.02:
            return rgba.crop(rgba.getbbox())

    arr = np.asarray(im.convert("RGB"))
    h, w, _ = arr.shape
    near_white = (arr >= white).all(axis=2)

    bg = np.zeros((h, w), dtype=bool)
    queue = deque()
    for x in range(w):
        for y in (0, h - 1):
            if near_white[y, x] and not bg[y, x]:
                bg[y, x] = True
                queue.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if near_white[y, x] and not bg[y, x]:
                bg[y, x] = True
                queue.append((x, y))
    while queue:
        x, y = queue.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < w and 0 <= ny < h and near_white[ny, nx] and not bg[ny, nx]:
                bg[ny, nx] = True
                queue.append((nx, ny))

    alpha = np.where(bg, 0, 255).astype(np.uint8)
    rgba = np.dstack([arr, alpha]).astype(np.uint8)
    out = Image.fromarray(rgba, "RGBA")
    bbox = out.getbbox()
    return out.crop(bbox)


def erase_building(canvas, mask, background):
    """把旧建筑像素换成背景色（用同一套分割逻辑，不会误伤旁边路面）。"""
    arr = np.asarray(canvas).astype(np.int16)
    # 轻微外扩 1px，盖住描边抗锯齿
    grown = mask.copy()
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            grown |= np.roll(np.roll(mask, dy, axis=0), dx, axis=1)
    arr[grown] = background.astype(np.int16)
    return Image.fromarray(arr.astype(np.uint8), "RGB")


def ground_shadow(width, height, alpha=52):
    """柔和的接地阴影。"""
    from PIL import ImageDraw, ImageFilter

    pad = 30
    layer = Image.new("RGBA", (width + pad * 2, height + pad * 2), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    draw.ellipse((pad, pad, pad + width, pad + height), fill=(70, 56, 38, alpha))
    return layer.filter(ImageFilter.GaussianBlur(9))


def main():
    write = "--write" in sys.argv
    source = ORIGINAL if os.path.exists(ORIGINAL) else MAP
    print("底图来源:", os.path.relpath(source, ROOT))
    canvas = Image.open(source).convert("RGB")
    img = np.asarray(canvas, dtype=np.int16)

    for bid, sprite_path in REPLACE.items():
        entry = next(b for b in trace.BUILDINGS if b[0] == bid)
        _, name, x, y, w, h, _gap = entry

        # 擦除范围比放置框宽一圈：老画法的旗子、华表会伸出建筑主体之外
        ex, ey, ew, eh = x - 52, y - 8, w + 104, h + 16
        mask, (ox, oy) = trace.building_mask(img, ex, ey, ew, eh, None)
        ys, xs = np.nonzero(mask)
        if len(xs) == 0:
            print("!! %s 没找到旧建筑像素" % name)
            continue

        # 背景色取盒边中位色
        x0, y0 = max(0, ex - trace.PAD), max(0, ey - trace.PAD)
        x1, y1 = min(img.shape[1], ex + ew + trace.PAD), min(img.shape[0], ey + eh + trace.PAD)
        background = trace.background_color(img[y0:y1, x0:x1, :])

        full_mask = np.zeros((img.shape[0], img.shape[1]), dtype=bool)
        full_mask[oy:oy + mask.shape[0], ox:ox + mask.shape[1]] = mask
        canvas = erase_building(canvas, full_mask, background)

        sprite = cutout_alpha(sprite_path)
        # 按旧框贴：宽度对齐列宽，高度取旧画法的 92%（2.5D 画法比立面图更高，
        # 留一点余量避免竖向拉得太长）
        target_w = w
        target_h = round(h * 0.92)
        sprite = sprite.resize((target_w, target_h), Image.LANCZOS)

        px = x
        py = (y + h) - target_h + 1  # 底边对齐旧建筑底边

        # 接地阴影：底图其余建筑都有，新贴图不带，补一枚免得看着浮空
        shadow = ground_shadow(target_w, max(18, round(target_h * 0.2)))
        canvas.paste(shadow, (px + (target_w - shadow.width) // 2, py + target_h - shadow.height // 2),
                     shadow)

        canvas.paste(sprite, (px, py), sprite)
        print("%-6s 放置 (%d,%d) %dx%d（旧框 %d,%d %dx%d）"
              % (name, px, py, target_w, target_h, x, y, w, h))

    os.makedirs(os.path.dirname(PREVIEW), exist_ok=True)
    canvas.save(PREVIEW)
    print("预览:", PREVIEW)

    if write:
        backup = os.path.join(ROOT, "_crop", "base-map-old.jpg")
        os.makedirs(os.path.dirname(backup), exist_ok=True)
        if not os.path.exists(backup):
            Image.open(MAP).convert("RGB").save(backup, quality=95)
            print("旧底图已备份:", backup)
        canvas.save(MAP, quality=95)
        print("已写回:", MAP)


if __name__ == "__main__":
    main()
