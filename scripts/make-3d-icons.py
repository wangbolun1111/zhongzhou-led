# -*- coding: utf-8 -*-
"""把 5 张高清 3D 建筑图标缩成卡片尺寸（透明底，裁掉留白）。"""
import os

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "assets", "source", "icons3d")
OUT = os.path.join(ROOT, "assets", "ui", "icons3d")
os.makedirs(OUT, exist_ok=True)

MAP = {
    "天坛.png": "tiantan",
    "先农坛.png": "xiannongtan",
    "正阳门.png": "zhengyangmen",
    "正阳门箭楼.png": "jianlou",
    "永定门.png": "yongdingmen",
}

SIZE = 192

for name, pid in MAP.items():
    path = os.path.join(SRC, name)
    if not os.path.exists(path):
        print("缺:", path)
        continue
    im = Image.open(path).convert("RGBA")
    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)
    im.thumbnail((SIZE, SIZE), Image.LANCZOS)
    # 统一画布，保证卡片里大小一致
    canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    canvas.paste(im, ((SIZE - im.width) // 2, (SIZE - im.height) // 2), im)
    out = os.path.join(OUT, "%s.png" % pid)
    canvas.save(out, optimize=True)
    print("%-14s -> %s  %.0f KB" % (name, os.path.relpath(out, ROOT), os.path.getsize(out) / 1024))
