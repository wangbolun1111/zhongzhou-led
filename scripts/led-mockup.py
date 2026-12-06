# -*- coding: utf-8 -*-
"""LED 大屏（2752×688）排版示意图。

中间：地图 1:1 切片；
两侧：把底图里的建筑抹掉后，取最外侧的纯植被列，镜像错位平铺延展。
"""
import importlib.util
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAP = os.path.join(ROOT, "assets", "map", "base-map.jpg")
OUT = os.path.join(ROOT, "_test", "led-mockup-2752x688.png")
PREVIEW = os.path.join(ROOT, "_test", "led-mockup-preview.png")

W, H = 2752, 688
MAP_W = 1024
SIDE = (W - MAP_W) // 2
SLICE_Y = 620
BAND = 300
BASE = (246, 236, 217)

spec = importlib.util.spec_from_file_location(
    "trace", os.path.join(ROOT, "scripts", "trace-colliders.py"))
trace = importlib.util.module_from_spec(spec)
spec.loader.exec_module(trace)


def strip_buildings():
    """把 18 座建筑从底图里抹成地面色，得到一张"纯环境"底图。"""
    src = Image.open(MAP).convert("RGB")
    arr = np.asarray(src, dtype=np.int16)
    clean = arr.copy()

    for bid, name, x, y, w, h, gap in trace.BUILDINGS:
        mask, (ox, oy) = trace.building_mask(arr, x, y, w, h, gap)
        if not mask.any():
            continue
        hh, ww = mask.shape
        region = clean[oy:oy + hh, ox:ox + ww]
        # 用该建筑盒边缘的中位色填回去（就是地面色）
        ring = np.concatenate([
            arr[max(0, oy - 1):oy + 1, ox:ox + ww].reshape(-1, 3),
            arr[oy + hh - 1:oy + hh + 1, ox:ox + ww].reshape(-1, 3),
        ]) if hh > 2 else arr[oy:oy + hh, ox:ox + ww].reshape(-1, 3)
        fill = np.median(ring, axis=0)
        grown = mask.copy()
        for dx in (-2, -1, 0, 1, 2):
            for dy in (-2, -1, 0, 1, 2):
                grown |= np.roll(np.roll(mask, dy, axis=0), dx, axis=1)
        # 外扩后再裁回原尺寸，避免越界
        grown = grown[:hh, :ww]
        region[grown] = fill.astype(np.int16)

    out = Image.fromarray(clean.astype(np.uint8), "RGB")
    out.save(os.path.join(ROOT, "_test", "base-map-ambient.jpg"), quality=92)
    return out


def tile_band(strip, width, seed, flip_start=False):
    mirror = strip.transpose(Image.FLIP_LEFT_RIGHT)
    out = Image.new("RGB", (width, H), BASE)
    x = 0
    i = 0
    while x < width:
        use_mirror = (i % 2 == 0) != flip_start
        piece = mirror if use_mirror else strip
        offset = (i * 113) % H
        shifted = Image.new("RGB", (BAND, H), BASE)
        shifted.paste(piece.crop((0, 0, BAND, H - offset)), (0, offset))
        shifted.paste(piece.crop((0, H - offset, BAND, H)), (0, 0))
        take = min(BAND, width - x)
        out.paste(shifted.crop((0, 0, take, H)), (x, 0))
        x += take
        i += 1
    return out


def main():
    clean = strip_buildings()
    arr = np.asarray(clean)

    top = SLICE_Y - H // 2
    left_strip = clean.crop((0, top, BAND, top + H))
    right_strip = clean.crop((MAP_W - BAND, top, MAP_W, top + H))

    canvas = Image.new("RGB", (W, H), BASE)
    canvas.paste(tile_band(left_strip, SIDE, 1), (0, 0))
    canvas.paste(tile_band(right_strip, SIDE, 2, True), (SIDE + MAP_W, 0))

    map_img = Image.open(MAP).convert("RGB")
    canvas.paste(map_img.crop((0, SLICE_Y, MAP_W, SLICE_Y + H)), (SIDE, 0))

    # 两侧轻微失焦 + 压暗，中间成为焦点
    for box in [(0, 0, SIDE, H), (SIDE + MAP_W, 0, W, H)]:
        part = canvas.crop(box).filter(ImageFilter.GaussianBlur(2.2))
        canvas.paste(Image.blend(part, Image.new("RGB", part.size, (40, 30, 18)), 0.30), (box[0], box[1]))

    fade = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    fd = ImageDraw.Draw(fade)
    for i in range(150):
        a = int(150 * (1 - i / 150) ** 1.4)
        fd.rectangle([SIDE - 150 + i, 0, SIDE - 149 + i, H], fill=BASE + (a,))
        fd.rectangle([SIDE + MAP_W + 149 - i, 0, SIDE + MAP_W + 150 - i, H], fill=BASE + (a,))
    canvas = Image.alpha_composite(canvas.convert("RGBA"), fade).convert("RGB")

    draw = ImageDraw.Draw(canvas)
    try:
        font = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", 24)
        small = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", 18)
    except Exception:
        font = small = ImageFont.load_default()

    def label(x, y, text, f=font, color=(150, 45, 30)):
        draw.text((x + 1, y + 1), text, font=f, fill=(255, 255, 255))
        draw.text((x, y), text, font=f, fill=color)

    draw.rectangle([1, 1, W - 2, H - 2], outline=(160, 45, 25), width=3)
    draw.rectangle([SIDE, 0, SIDE + MAP_W - 1, H - 1], outline=(0, 120, 200), width=3)

    draw.line([SIDE, 62, SIDE, 22], fill=(0, 120, 200), width=3)
    draw.line([SIDE + MAP_W, 62, SIDE + MAP_W, 22], fill=(0, 120, 200), width=3)
    draw.line([SIDE, 34, SIDE + MAP_W, 34], fill=(0, 120, 200), width=3)
    label(SIDE + 290, 40, "地图区 1024 px = 1.90 m", small, (0, 100, 170))

    draw.line([18, 88, 18, 58], fill=(160, 45, 25), width=3)
    draw.line([SIDE - 18, 88, SIDE - 18, 58], fill=(160, 45, 25), width=3)
    draw.line([18, 72, SIDE - 18, 72], fill=(160, 45, 25), width=3)
    label(150, 96, "左延展 864 px = 1.61 m", small)

    draw.line([SIDE + MAP_W + 18, 88, SIDE + MAP_W + 18, 58], fill=(160, 45, 25), width=3)
    draw.line([W - 18, 88, W - 18, 58], fill=(160, 45, 25), width=3)
    draw.line([SIDE + MAP_W + 18, 72, W - 18, 72], fill=(160, 45, 25), width=3)
    label(SIDE + MAP_W + 150, 96, "右延展 864 px = 1.61 m", small)

    draw.line([96, 4, 96, H - 4], fill=(160, 45, 25), width=2)
    label(104, H - 40, "总高 688 px = 1.30 m", small)

    canvas.save(OUT)
    canvas.resize((1376, 344), Image.LANCZOS).save(PREVIEW)
    print("saved", OUT)


main()
