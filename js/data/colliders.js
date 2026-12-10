/**
 * 建筑碰撞体：从底图自动描出的轮廓多边形（世界坐标，与 base-map.jpg 1:1）。
 *
 * 由 scripts/trace-colliders.py 生成：盒内以边缘中位色为背景，色差超阈值的像素算建筑；
 * 城门先沿券门挖出走廊，轮廓自然断成左右两墩；再逐块描边界并做 RDP 简化。
 *
 * 字段：id / name / bbox[x,y,w,h]（AABB，用于快速剔除）/ polygons（凹多边形的点串）
 * 手调：改 scripts/trace-colliders.py 里的 BUILDINGS 或 THRESHOLD 后重新 --write。
 */
export const COLLIDERS = [];
