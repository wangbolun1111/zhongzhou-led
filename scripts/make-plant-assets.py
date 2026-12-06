# -*- coding: utf-8 -*-
"""把植物素材缩成 LED 延展带能用的尺寸，输出到 assets/ui/plants/。"""
import os

from PIL import Image

SRC = r"C:\伦\小游戏\植物 草皮 小物件\植物 草皮 小物件"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "ui", "plants")
os.makedirs(OUT, exist_ok=True)

# 源文件 -> (输出名, 最长边)
ITEMS = [
    ("树 (1).png", "tree-1", 420),
    ("树 (2).png", "tree-2", 420),
    ("树 (3).png", "tree-3", 420),
    ("树 (4).png", "tree-4", 420),
    ("树 (5).png", "tree-5", 420),
    ("树 (6).png", "tree-6", 420),
    ("灌木 (1).png", "shrub-1", 300),
    ("灌木 (2).png", "shrub-2", 300),
    ("草 (1).png", "grass-1", 220),
    ("草 (2).png", "grass-2", 220),
    ("草皮 (1).png", "turf-1", 560),
    ("草皮 (2).png", "turf-2", 560),
    ("草皮 (3).png", "turf-3", 560),
    ("草皮 (4).png", "turf-4", 560),
    ("草皮 (5).png", "turf-5", 560),
    ("石头.png", "stone", 180),
    ("落叶.png", "leaf", 200),
    ("小物件 (1).png", "prop-1", 200),
    ("小物件 (2).png", "prop-2", 200),
    ("纯地砖.png", "ground", 768),
]

total = 0
for name, out, size in ITEMS:
    path = os.path.join(SRC, name)
    if not os.path.exists(path):
        print("缺:", name)
        continue
    im = Image.open(path)
    if im.mode != "RGBA":
        im = im.convert("RGBA")
    im.thumbnail((size, size), Image.LANCZOS)
    dest = os.path.join(OUT, out + ".png")
    im.save(dest, optimize=True)
    kb = os.path.getsize(dest) / 1024
    total += kb
    print("%-12s -> %-10s %4dx%-4d %6.0f KB" % (name, out + ".png", im.width, im.height, kb))

print("\n合计 %.1f MB" % (total / 1024))
