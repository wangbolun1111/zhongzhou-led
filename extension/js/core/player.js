import { PLAYER } from '../config.js?v=2.5.4';

/**
 * 人物移动与四方向动画状态。
 * 移动向量可以是对角线，但朝向始终落在四个方向之一，方便替换 4 行序列帧。
 */
export class Player {
  constructor(config = PLAYER) {
    this.config = config;
    this.sprite = config.sprite;
    this.reset();
  }

  reset() {
    this.x = this.config.start.x;
    this.y = this.config.start.y;
    this.radius = this.config.radius ?? 13;
    this.facing = 'down';
    this.moving = false;
    this.animationClock = 0;
    this.frame = 0;
  }

  /**
   * @param {number} dt 秒
   * @param {{ x: number, y: number }} input 已归一化/限幅的方向向量
   * @param {{ resolve: Function } | null} world 碰撞世界，可为空（无碰撞模式）
   */
  update(dt, input, world = null) {
    const magnitude = Math.min(1, Math.hypot(input.x, input.y));

    if (magnitude < 0.08) {
      this.moving = false;
      this.frame = 0;
      this.animationClock = 0;
      return;
    }

    const vx = input.x / Math.max(1, Math.hypot(input.x, input.y));
    const vy = input.y / Math.max(1, Math.hypot(input.x, input.y));

    this.moving = true;
    this.faceTowards(vx, vy);

    const speed = this.config.speed * magnitude;
    const nextX = clamp(this.x + vx * speed * dt, this.config.bounds.minX, this.config.bounds.maxX);
    const nextY = clamp(this.y + vy * speed * dt, this.config.bounds.minY, this.config.bounds.maxY);

    if (world) {
      // 分轴解算：撞墙时只有被挡的那一轴停下，另一轴继续走 → 贴着墙滑行。
      const resolved = world.resolve(this.x, this.y, nextX, nextY, this.radius);
      this.x = resolved.x;
      this.y = resolved.y;
    } else {
      this.x = nextX;
      this.y = nextY;
    }

    // 走慢时脚步声也慢一些，视觉上更自然。
    this.animationClock += dt * (0.72 + magnitude * 0.28);
    const order = this.sprite.frameOrder;
    const index = Math.floor(this.animationClock / this.sprite.frameDuration) % order.length;
    this.frame = order[index];
  }

  faceTowards(vx, vy) {
    if (Math.abs(vx) > Math.abs(vy) + 0.05) {
      this.facing = vx > 0 ? 'right' : 'left';
    } else if (Math.abs(vy) > 0.05) {
      this.facing = vy > 0 ? 'down' : 'up';
    }
  }

  stop() {
    this.moving = false;
    this.frame = 0;
    this.animationClock = 0;
  }
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
