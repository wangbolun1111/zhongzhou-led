/**
 * 建筑碰撞：圆形玩家 vs 任意凹多边形。
 *
 * 每个建筑在 js/data/colliders.js 里是一组**描边多边形**（从底图轮廓自动描出），
 * 所以墙不再是方框，屋檐、台阶、垛口都会跟着形状走。
 *
 * 判定：先在包围盒上快速剔除，再做「点在多边形内」和「到边距离 < 半径」两步。
 * 解算：分轴推进（先 X 后 Y），撞到哪一轴就锁哪一轴，另一轴继续 → 贴着轮廓滑行。
 */

/** 把矩形条目转成多边形（保持旧接口可用：{x,y,w,h}，可带 gap 门洞）。 */
function rectToPolygons(entry) {
  const { x, y, w, h, gap } = entry;
  const rect = (rx, ry, rw, rh) => [[[rx, ry], [rx + rw, ry], [rx + rw, ry + rh], [rx, ry + rh]]];

  if (!gap) return rect(x, y, w, h);

  const leftWidth = gap.x0 - x;
  const rightWidth = x + w - gap.x1;
  const polys = [];
  if (leftWidth > 0) polys.push(...rect(x, y, leftWidth, h));
  if (rightWidth > 0) polys.push(...rect(gap.x1, y, rightWidth, h));
  return polys;
}

function makeShape(id, name, points) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [px, py] of points) {
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  return {
    id,
    name,
    points,
    minX,
    minY,
    maxX,
    maxY,
  };
}

/** 射线法判断点是否在多边形内（支持凹多边形）。 */
function pointInPolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if ((yi > y) !== (yj > y)) {
      const t = (y - yi) / (yj - yi);
      if (x < xi + t * (xj - xi)) inside = !inside;
    }
  }
  return inside;
}

/** 点到线段的最近距离平方。 */
function segmentDistanceSq(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  let t = lengthSq > 0 ? ((px - ax) * dx + (py - ay) * dy) / lengthSq : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return (px - cx) ** 2 + (py - cy) ** 2;
}

export class CollisionWorld {
  /**
   * @param {Array<{
   *   id: string, name: string,
   *   polygons?: number[][][],
   *   x?: number, y?: number, w?: number, h?: number,
   * }>} entries
   */
  constructor(entries = []) {
    /** @type {Array<{id: string, name: string, points: number[][], minX: number, minY: number, maxX: number, maxY: number}>} */
    this.shapes = [];

    for (const entry of entries) {
      const polygons = entry.polygons ?? rectToPolygons(entry);
      for (const points of polygons) {
        if (points.length >= 3) this.shapes.push(makeShape(entry.id, entry.name, points));
      }
    }
  }

  get size() {
    return this.shapes.length;
  }

  /**
   * 圆（玩家）是否与任一建筑轮廓相交。
   * @param {number} x
   * @param {number} y
   * @param {number} radius
   */
  isBlocked(x, y, radius) {
    const rSq = radius * radius;
    for (const shape of this.shapes) {
      // 包围盒快速剔除（留出半径余量）
      if (x + radius < shape.minX || x - radius > shape.maxX
        || y + radius < shape.minY || y - radius > shape.maxY) {
        continue;
      }

      if (pointInPolygon(x, y, shape.points)) return true;

      const pts = shape.points;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
        const [ax, ay] = pts[j];
        const [bx, by] = pts[i];
        if (segmentDistanceSq(x, y, ax, ay, bx, by) < rSq) return true;
      }
    }
    return false;
  }

  /**
   * 把一次位移解算成合法位置：先走 X，再走 Y，撞上就锁轴。
   *
   * 位移按半径的 35% 切步，每步从当前位置往前推。正常帧内一步只有 6~7px，
   * 分步之后即使读档、传送或掉帧也不会一步跨过整面墙。
   * @returns {{x: number, y: number, hitX: boolean, hitY: boolean}}
   */
  resolve(fromX, fromY, toX, toY, radius) {
    const stepSize = Math.max(1, radius * 0.35);
    const distance = Math.hypot(toX - fromX, toY - fromY);
    const steps = Math.max(1, Math.ceil(distance / stepSize));
    const stepX = (toX - fromX) / steps;
    const stepY = (toY - fromY) / steps;

    let x = fromX;
    let y = fromY;
    let blockedX = false;
    let blockedY = false;

    for (let i = 0; i < steps; i += 1) {
      if (!blockedX) {
        const nx = x + stepX;
        if (!this.isBlocked(nx, y, radius)) x = nx;
        else blockedX = true;
      }

      if (!blockedY) {
        const ny = y + stepY;
        if (!this.isBlocked(x, ny, radius)) y = ny;
        else blockedY = true;
      }

      if (blockedX && blockedY) break;
    }

    return { x, y, hitX: blockedX, hitY: blockedY };
  }

  /**
   * 把一个可能卡进墙里的点推到最近的可站立位置。
   * 用于读档、传送，以及早期没有碰撞的存档。
   */
  pushOut(x, y, radius) {
    if (!this.isBlocked(x, y, radius)) return { x, y };

    for (let step = 2; step <= 120; step += 2) {
      for (let i = 0; i < 24; i += 1) {
        const angle = (i / 24) * Math.PI * 2;
        const nx = x + Math.cos(angle) * step;
        const ny = y + Math.sin(angle) * step;
        if (!this.isBlocked(nx, ny, radius)) return { x: nx, y: ny };
      }
    }
    return { x, y };
  }

  /** 调试线框：把轮廓画在地图上，配合 ?debug=colliders 使用。 */
  debugDraw(ctx, camera) {
    ctx.save();
    ctx.lineWidth = 1.4 / camera.scale;
    ctx.strokeStyle = 'rgba(198, 48, 96, 0.9)';
    ctx.fillStyle = 'rgba(198, 48, 96, 0.16)';
    for (const shape of this.shapes) {
      const pts = shape.points;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}
