# -*- coding: utf-8 -*-
"""从底图里描出每座建筑的轮廓，生成 js/data/colliders.js 的多边形数据。

思路：
1. 每座建筑给一个紧包围盒（人工确认过），盒内以盒边像素的中位色当作背景色；
2. 与背景色差异超过阈值的像素记为建筑；
3. 城门类先沿券门挖一条贯通的走廊，让轮廓自然断成左右两个墩；
4. 连通域分析 → 去掉噪点 → 逐块描边界 → RDP 简化 → 输出世界坐标多边形。

用法：
    python _crop/trace.py                 # 只生成预览图
    python _crop/trace.py --write         # 同时写回 js/data/colliders.js
"""
import json
import math
import os
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAP = os.path.join(ROOT, "assets", "map", "base-map.jpg")
OUT_JS = os.path.join(ROOT, "js", "data", "colliders.js")
PREVIEW = os.path.join(ROOT, "_crop", "mask-preview.png")

# id, 名称, x, y, w, h, 门洞(x0, x1) 或 None
BUILDINGS = [
    ("zhonglou", "钟楼", 455, 15, 120, 122, None),
    ("gulou", "鼓楼", 445, 145, 145, 105, None),
    ("jingshan", "景山万春亭", 445, 300, 135, 118, None),
    ("taihedian", "太和殿", 405, 425, 215, 120, None),
    ("zhongdian", "中殿", 390, 555, 250, 95, None),
    ("wumen", "午门", 325, 655, 365, 120, None),
    ("pei_left", "西配殿", 120, 600, 175, 90, None),
    ("pei_right", "东配殿", 725, 590, 180, 90, None),
    ("dahuitang", "人民大会堂", 95, 975, 240, 115, None),
    ("renminyingxiong", "人民英雄纪念碑", 480, 880, 90, 130, None),
    ("jiniantang", "毛主席纪念堂", 395, 1020, 245, 95, None),
    ("tiananmen", "天安门", 325, 655, 365, 120, None),
    ("guobo", "国家博物馆", 680, 975, 230, 115, None),
    ("zhengyangmen", "正阳门城楼", 400, 1147, 237, 107, None),
    ("jianlou", "正阳门箭楼", 414, 1260, 209, 118, None),
    ("tiantan", "天坛", 690, 1175, 160, 180, None),
    ("xiannongtan", "先农坛", 150, 1314, 204, 95, None),
    ("yongdingmen", "永定门", 366, 1388, 306, 88, None),
]

PAD = 3
THRESHOLD = 34      # 与背景色的 RGB 距离阈值
MIN_AREA = 260      # 小于这个像素数的连通域当噪点丢掉
MIN_LOOP_AREA = 320 # 小于这个面积的闭合环当噪点丢掉
RDP_EPS = 1.8       # 轮廓简化容差（像素）


def load_rgb():
    im = Image.open(MAP).convert("RGB")
    return np.asarray(im, dtype=np.int16), im.size


def background_color(region):
    """取盒子最外一圈像素的中位色作为背景。"""
    h, w, _ = region.shape
    ring = np.concatenate([
        region[0, :, :], region[h - 1, :, :],
        region[:, 0, :], region[:, w - 1, :],
    ])
    return np.median(ring, axis=0)


def building_mask(img, x, y, w, h, gap):
    x, y, w, h = int(round(x)), int(round(y)), int(round(w)), int(round(h))
    x0, y0 = max(0, x - PAD), max(0, y - PAD)
    x1, y1 = min(img.shape[1], x + w + PAD), min(img.shape[0], y + h + PAD)
    region = img[y0:y1, x0:x1, :]
    bg = background_color(region)
    dist = np.sqrt(((region - bg) ** 2).sum(axis=2))
    mask = dist > THRESHOLD

    if gap:
        gx0 = max(0, gap[0] - x0)
        gx1 = min(mask.shape[1], gap[1] - x0)
        mask[:, gx0:gx1] = False

    return mask, (x0, y0)


def components(mask):
    """4 邻域连通域，返回 [(像素坐标列表)]。"""
    h, w = mask.shape
    seen = np.zeros_like(mask, dtype=bool)
    out = []
    for sy in range(h):
        for sx in range(w):
            if not mask[sy, sx] or seen[sy, sx]:
                continue
            queue = deque([(sx, sy)])
            seen[sy, sx] = True
            pixels = []
            while queue:
                px, py = queue.popleft()
                pixels.append((px, py))
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = px + dx, py + dy
                    if 0 <= nx < w and 0 <= ny < h and mask[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        queue.append((nx, ny))
            out.append(pixels)
    return out


def trace_boundary(pixels):
    """沿像素边走向（crack following）描出闭合正交轮廓。

    每个前景像素与背景相邻的那条边，按「内部在左」统一成有向边；
    首尾相接即得到不自交的闭合折线。对角接触点会自然分成多个环。
    """
    pts = set(pixels)
    edges = {}

    def add(a, b):
        edges.setdefault(a, []).append(b)

    for (x, y) in pts:
        if (x, y - 1) not in pts:
            add((x, y), (x + 1, y))
        if (x + 1, y) not in pts:
            add((x + 1, y), (x + 1, y + 1))
        if (x, y + 1) not in pts:
            add((x + 1, y + 1), (x, y + 1))
        if (x - 1, y) not in pts:
            add((x, y + 1), (x, y))

    loops = []
    while edges:
        start = next(iter(edges))
        loop = [start]
        cur = start
        while True:
            outs = edges.get(cur)
            if not outs:
                break
            nxt = outs.pop()
            if not outs:
                del edges[cur]
            loop.append(nxt)
            cur = nxt
            if cur == start:
                break
        if len(loop) >= 4:
            loops.append(loop)
    return loops


def polygon_area(points):
    area = 0.0
    for i in range(len(points)):
        x1, y1 = points[i]
        x2, y2 = points[(i + 1) % len(points)]
        area += x1 * y2 - x2 * y1
    return area / 2.0


def rdp(points, eps):
    """Ramer–Douglas–Peucker 折线简化（闭合轮廓按最远点切成两段处理）。"""
    if len(points) < 3:
        return points

    def simplify(pts):
        if len(pts) < 3:
            return pts
        (x1, y1), (x2, y2) = pts[0], pts[-1]
        dx, dy = x2 - x1, y2 - y1
        norm = math.hypot(dx, dy) or 1e-9
        best, idx = 0.0, 0
        for i in range(1, len(pts) - 1):
            px, py = pts[i]
            d = abs(dy * (px - x1) - dx * (py - y1)) / norm
            if d > best:
                best, idx = d, i
        if best > eps:
            left = simplify(pts[:idx + 1])
            right = simplify(pts[idx:])
            return left[:-1] + right
        return [pts[0], pts[-1]]

    # 闭合轮廓：找离起点最远的点，拆成两段分别简化
    far = max(range(len(points)), key=lambda i: (points[i][0] - points[0][0]) ** 2 + (points[i][1] - points[0][1]) ** 2)
    a = simplify(points[:far + 1])
    b = simplify(points[far:] + [points[0]])
    return a[:-1] + b[:-1]


def fmt_num(v):
    return str(int(round(v))) if abs(v - round(v)) < 0.05 else "%.1f" % v


def main():
    write = "--write" in sys.argv
    img, (iw, ih) = load_rgb()
    preview = Image.open(MAP).convert("RGB")
    draw = ImageDraw.Draw(preview, "RGBA")

    data = []
    for bid, name, x, y, w, h, gap in BUILDINGS:
        mask, (ox, oy) = building_mask(img, x, y, w, h, gap)
        comps = [c for c in components(mask) if len(c) >= MIN_AREA]
        polys = []
        areas = []
        for comp in comps:
            for loop in trace_boundary(comp):
                area = polygon_area(loop)
                if area <= MIN_LOOP_AREA:  # 负数 = 洞，直接忽略；太小的当噪点
                    continue
                simple = rdp(loop, RDP_EPS)
                if len(simple) < 3 or polygon_area(simple) <= MIN_LOOP_AREA:
                    continue
                polys.append([[px + ox, py + oy] for px, py in simple])
                areas.append(area)

        if not polys:
            print("!! %s 没描出轮廓" % name)
            continue

        # 只保留面积前 3 的块（去掉零星装饰）
        order = sorted(range(len(polys)), key=lambda i: -areas[i])[:3]
        polys = [polys[i] for i in order]
        areas = [areas[i] for i in order]

        xs = [p[0] for poly in polys for p in poly]
        ys = [p[1] for poly in polys for p in poly]
        data.append({
            "id": bid,
            "name": name,
            "bbox": [min(xs), min(ys), max(xs) - min(xs), max(ys) - min(ys)],
            "polygons": [[[round(px, 1), round(py, 1)] for px, py in poly] for poly in polys],
        })

        total_pts = sum(len(p) for p in polys)
        print("%-8s %-2d 块  %-4d 点  面积 %.0f px" % (name, len(polys), total_pts, sum(areas)))
        for poly in polys:
            draw.polygon([tuple(p) for p in poly], outline=(0, 170, 255, 255), fill=(0, 170, 255, 70))
        draw.rectangle([x, y, x + w, y + h], outline=(255, 0, 128, 120))

    os.makedirs(os.path.dirname(PREVIEW), exist_ok=True)
    preview.save(PREVIEW)
    print("\n预览: %s" % PREVIEW)

    if write:
        lines = []
        for item in data:
            poly_lines = []
            for poly in item["polygons"]:
                pts = ",".join(
                    "[%s,%s]" % (fmt_num(px), fmt_num(py)) for px, py in poly
                )
                poly_lines.append("      [%s]," % pts)
            bbox = ", ".join(fmt_num(v) for v in item["bbox"])
            lines.append(
                "  {\n    id: '%s', name: '%s', bbox: [%s],\n    polygons: [\n%s\n    ],\n  },"
                % (item["id"], item["name"], bbox, "\n".join(poly_lines))
            )
        js = """/**
 * 建筑碰撞体：从底图自动描出的轮廓多边形（世界坐标，与 base-map.jpg 1:1）。
 *
 * 由 scripts/trace-colliders.py 生成：盒内以边缘中位色为背景，色差超阈值的像素算建筑；
 * 城门先沿券门挖出走廊，轮廓自然断成左右两墩；再逐块描边界并做 RDP 简化。
 *
 * 字段：id / name / bbox[x,y,w,h]（AABB，用于快速剔除）/ polygons（凹多边形的点串）
 * 手调：改 scripts/trace-colliders.py 里的 BUILDINGS 或 THRESHOLD 后重新 --write。
 */
export const COLLIDERS = [
%s
];
""" % "\n".join(lines)
        with open(OUT_JS, "w", encoding="utf-8", newline="\n") as f:
            f.write(js)
        print("已写入: %s（%d 座建筑）" % (OUT_JS, len(data)))


if __name__ == "__main__":
    main()
