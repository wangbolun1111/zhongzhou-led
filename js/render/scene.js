/**
 * Canvas 场景渲染。
 *
 * 图层约定（为后续遮挡关系预留）：
 *   1. 地图底图
 *   2. 地面光环 / 路径等贴地元素
 *   3. 按 y 排序的实体（人物、NPC、可遮挡建筑前景）
 *   4. 屏幕空间的操作提示
 *
 * LED 大屏模式（stage）下多一层：左右两侧的环境延展带，
 * 中间地图区按 1:1 裁剪绘制，两侧不进画面。
 */
export class SceneRenderer {
  /**
   * @param {{ canvas: HTMLCanvasElement, mapImage: HTMLImageElement, heroImage: HTMLImageElement }} options
   */
  constructor({ canvas, mapImage, heroImage }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.mapImage = mapImage;
    this.heroImage = heroImage;
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    /** LED 舞台：{ designW, designH, fit, ox, oy } */
    this.stage = null;
  }

  resize(width, height, dpr) {
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(width * dpr));
    this.canvas.height = Math.max(1, Math.round(height * dpr));
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
  }

  /** 打开 LED 舞台模式：整幅画面按设计尺寸等比缩放居中。 */
  setStage(stage) {
    this.stage = stage;
  }

  /**
   * @param {{
   *   camera: import('../core/camera.js').Camera,
   *   player: import('../core/player.js').Player,
   *   nearPois: object[],
   *   nearestPoi: object|null,
   *   time: number,
   *   showHints: boolean,
   *   debugWorld: import('../core/collision.js').CollisionWorld | null,
   *   layout: { bandX: number, bandWidth: number, ambientLeft: HTMLCanvasElement|null, ambientRight: HTMLCanvasElement|null } | null,
   * }} frame
   */
  render({
    camera, player, nearPois, nearestPoi, time, showHints, debugWorld = null, layout = null,
  }) {
    const ctx = this.ctx;
    const { width, height, dpr } = this;

    if (this.stage) {
      const { fit, ox, oy } = this.stage;
      ctx.setTransform(dpr * fit, 0, 0, dpr * fit, dpr * ox, dpr * oy);
    } else {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    ctx.fillStyle = '#f8f5ed';
    ctx.fillRect(0, 0, this.stage ? this.stage.designW : width, this.stage ? this.stage.designH : height);

    if (layout) {
      // LED：先铺两侧环境带，再裁剪出中间地图区
      // 环境带按世界高度生成，这里按相机 y 取一屏窗口 —— 和地图 1:1 同步滚动
      const designH = this.stage ? this.stage.designH : height;
      const viewH = designH;
      const bandTop = (src) => Math.max(0, Math.min(camera.y - viewH / 2, src.height - viewH));

      if (layout.ambientLeft) {
        ctx.drawImage(layout.ambientLeft,
          0, bandTop(layout.ambientLeft), layout.ambientLeft.width, viewH,
          0, 0, layout.bandX, viewH);
      }
      if (layout.ambientRight) {
        const x = layout.bandX + layout.bandWidth;
        ctx.drawImage(layout.ambientRight,
          0, bandTop(layout.ambientRight), layout.ambientRight.width, viewH,
          x, 0, layout.bandX, viewH);
      }

      ctx.save();
      ctx.beginPath();
      ctx.rect(layout.bandX, 0, layout.bandWidth, designH);
      ctx.clip();

      ctx.translate(layout.bandX + layout.bandWidth / 2, designH / 2);
      ctx.scale(camera.scale, camera.scale);
      ctx.translate(-camera.x, -camera.y);

      this.drawWorld({ camera, player, nearPois, debugWorld, time });
      ctx.restore();

      // 用整幅背景图时不画镜像延伸：图本身和地图是同一套画风，边缘已经连续
      if (!layout.usesBackdrop) {

        this.drawEdgeBleed(layout, camera, designH);

      }
    } else {
      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.scale(camera.scale, camera.scale);
      ctx.translate(-camera.x, -camera.y);

      this.drawWorld({ camera, player, nearPois, debugWorld, time });
      ctx.restore();
    }

    if (showHints && nearestPoi) {
      this.drawFocusCorners(nearestPoi, camera);
    }
  }

  /** 世界空间里的所有绘制。调用前必须已经把坐标系摆到世界原点。 */
  drawWorld({ camera, player, nearPois, debugWorld, time }) {
    const ctx = this.ctx;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.mapImage, 0, 0);

    if (debugWorld) debugWorld.debugDraw(ctx, camera);

    for (const poi of nearPois) {
      this.drawGroundAura(poi, camera, time);
    }

    const entities = [{ y: player.y, draw: () => this.drawPlayer(player) }];
    entities.sort((a, b) => a.y - b.y);
    for (const entity of entities) entity.draw();
  }


  /**
   * 把中间地图贴图的最外侧一条镜像到环境带上，并按距离淡出。
   * 这样两侧是地图内容的直接延续，看不出分界线。
   */
  drawEdgeBleed(layout, camera, designH) {

    const STRIP = 150;
    const ctx = this.ctx;
    const stage = this.stage;
    const scale = this.dpr * (stage ? stage.fit : 1);
    const ox = stage ? stage.ox : 0;
    const oy = stage ? stage.oy : 0;

    if (!this.bleed) {

      this.bleed = document.createElement('canvas');

    }

    if (this.bleed.width !== STRIP || this.bleed.height !== Math.round(designH)) {

      this.bleed.width = STRIP;

      this.bleed.height = Math.round(designH);

    }

    const bctx = this.bleed.getContext('2d');
    const srcW = Math.round(STRIP * scale);
    const srcH = Math.round(designH * scale);

    const pass = (srcX, dstDesignX) => {

      bctx.setTransform(1, 0, 0, 1, 0, 0);
      bctx.clearRect(0, 0, STRIP, designH);
      bctx.save();
      bctx.translate(STRIP, 0);
      bctx.scale(-1, 1);
      bctx.drawImage(this.canvas, srcX, oy, srcW, srcH, 0, 0, STRIP, designH);
      bctx.restore();

      // 靠地图那侧保留，离得越远越透明
      bctx.globalCompositeOperation = 'destination-in';
      const g = bctx.createLinearGradient(STRIP, 0, 0, 0);
      g.addColorStop(0, 'rgba(0,0,0,0.62)');
      g.addColorStop(0.45, 'rgba(0,0,0,0.34)');
      g.addColorStop(0.8, 'rgba(0,0,0,0.12)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      bctx.fillStyle = g;
      bctx.fillRect(0, 0, STRIP, designH);
      bctx.globalCompositeOperation = 'source-over';

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      // 轻微模糊，把镜像的"对称感"化开，读起来像自然的植被延续
      ctx.filter = `blur(${Math.max(3, Math.round(6 * scale))}px)`;
      ctx.drawImage(this.bleed, 0, 0, STRIP, designH,
        ox + dstDesignX * scale, oy, STRIP * scale, designH * scale);
      ctx.filter = 'none';
    };

    // 左侧：取地图最左一条，镜像后贴到带的右缘
    pass(Math.round(ox + layout.bandX * scale), layout.bandX - STRIP);

    // 右侧：取地图最右一条，镜像后贴到带的左缘
    pass(Math.round(ox + (layout.bandX + layout.bandWidth - STRIP) * scale),
      layout.bandX + layout.bandWidth);

    if (stage) {

      const { fit, ox: o, oy: p } = stage;
      ctx.setTransform(this.dpr * fit, 0, 0, this.dpr * fit, this.dpr * o, this.dpr * p);

    } else {

      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    }

  }

  drawSeam(layout, height) {
    // 地图区与环境带之间的过渡：宽度拉大、透明度压低、多档渐变，
    // 目标是"看不出来一条线"，而不是一道明显的亮带。
    const ctx = this.ctx;
    const { bandX, bandWidth } = layout;
    const OUT = 260; // 外侧过渡宽度
    const IN = 36;   // 地图内侧再羽化一点，去掉硬切边

    // 左外侧：从环境带向地图逐渐变实
    const leftOuter = ctx.createLinearGradient(bandX - OUT, 0, bandX, 0);
    leftOuter.addColorStop(0, 'rgba(246, 236, 217, 0)');
    leftOuter.addColorStop(0.4, 'rgba(246, 236, 217, 0.10)');
    leftOuter.addColorStop(0.7, 'rgba(246, 236, 217, 0.22)');
    leftOuter.addColorStop(0.9, 'rgba(246, 236, 217, 0.32)');
    leftOuter.addColorStop(1, 'rgba(246, 236, 217, 0.40)');
    ctx.fillStyle = leftOuter;
    ctx.fillRect(bandX - OUT, 0, OUT, height);

    // 右外侧
    const rightOuter = ctx.createLinearGradient(bandX + bandWidth, 0, bandX + bandWidth + OUT, 0);
    rightOuter.addColorStop(0, 'rgba(246, 236, 217, 0.40)');
    rightOuter.addColorStop(0.1, 'rgba(246, 236, 217, 0.32)');
    rightOuter.addColorStop(0.3, 'rgba(246, 236, 217, 0.22)');
    rightOuter.addColorStop(0.6, 'rgba(246, 236, 217, 0.10)');
    rightOuter.addColorStop(1, 'rgba(246, 236, 217, 0)');
    ctx.fillStyle = rightOuter;
    ctx.fillRect(bandX + bandWidth, 0, OUT, height);

    // 地图内侧极窄的一层羽化，抹掉硬边
    const leftInner = ctx.createLinearGradient(bandX, 0, bandX + IN, 0);
    leftInner.addColorStop(0, 'rgba(246, 236, 217, 0.30)');
    leftInner.addColorStop(1, 'rgba(246, 236, 217, 0)');
    ctx.fillStyle = leftInner;
    ctx.fillRect(bandX, 0, IN, height);

    const rightInner = ctx.createLinearGradient(bandX + bandWidth - IN, 0, bandX + bandWidth, 0);
    rightInner.addColorStop(0, 'rgba(246, 236, 217, 0)');
    rightInner.addColorStop(1, 'rgba(246, 236, 217, 0.30)');
    ctx.fillStyle = rightInner;
    ctx.fillRect(bandX + bandWidth - IN, 0, IN, height);
  }

  drawGroundAura(poi, camera, time) {
    if (!poi.aura) return;
    const { x, y, rx, ry } = poi.aura;
    const visible = camera.getVisibleRect();
    if (x + rx < visible.left || x - rx > visible.right || y + ry < visible.top || y - ry > visible.bottom) {
      return;
    }

    const ctx = this.ctx;
    const cycle = ((time / 1000) + poi.order * 0.42) % 2.6;
    const phase = cycle / 2.6;
    const pulse = 1 + phase * 0.24;

    ctx.save();
    ctx.translate(x, y);

    ctx.strokeStyle = `rgba(179, 72, 52, ${0.3 * (1 - phase)})`;
    ctx.lineWidth = 1.5 / camera.scale;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * pulse, ry * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(194, 149, 83, 0.42)';
    ctx.lineWidth = 1 / camera.scale;
    ctx.setLineDash([4 / camera.scale, 6 / camera.scale]);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 0.82, ry * 0.82, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  drawPlayer(player) {
    const ctx = this.ctx;
    const sprite = player.config.sprite;
    const row = sprite.rowByFacing[player.facing] ?? 0;
    const sourceX = player.frame * sprite.frameWidth;
    const sourceY = row * sprite.frameHeight;

    // 影子
    ctx.save();
    ctx.translate(player.x, player.y + 3);
    ctx.scale(1, 0.34);
    const shadow = ctx.createRadialGradient(0, 0, 1, 0, 0, 22);
    shadow.addColorStop(0, 'rgba(28, 39, 34, 0.3)');
    shadow.addColorStop(1, 'rgba(28, 39, 34, 0)');
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const bob = player.moving ? Math.sin(player.animationClock * 22) * 1.1 : 0;
    const size = sprite.drawSize;
    const drawX = player.x - size / 2;
    const drawY = player.y - size + 5 + bob;

    ctx.save();
    // 水彩角色不是像素画，这里要开平滑，否则缩小时边缘会碎。
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      this.heroImage,
      sourceX,
      sourceY,
      sprite.frameWidth,
      sprite.frameHeight,
      drawX,
      drawY,
      size,
      size,
    );
    ctx.restore();
  }

  /**
   * 屏幕空间四角标记，不随地图缩放变大变小。
   */
  drawFocusCorners(poi, camera) {
    const box = poi.hitbox;
    const padding = 5;
    const topLeft = camera.worldToScreen(box.x - padding, box.y - padding);
    const bottomRight = camera.worldToScreen(box.x + box.width + padding, box.y + box.height + padding);
    const left = topLeft.x;
    const top = topLeft.y;
    const right = bottomRight.x;
    const bottom = bottomRight.y;

    if (right < 0 || left > this.width || bottom < 0 || top > this.height) return;
    if (top < 120 || bottom > this.height - 132 || left < 8 || right > this.width - 8) return;
    if (right - left > this.width * 0.9 || bottom - top > this.height * 0.55) return;

    const ctx = this.ctx;
    const length = 14;
    const corners = [
      [left, top, 1, 1],
      [right, top, -1, 1],
      [left, bottom, 1, -1],
      [right, bottom, -1, -1],
    ];

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const strokeCorners = (color, width) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      for (const [x, y, sx, sy] of corners) {
        ctx.beginPath();
        ctx.moveTo(x + sx * length, y);
        ctx.lineTo(x, y);
        ctx.lineTo(x, y + sy * length);
        ctx.stroke();
      }
    };

    strokeCorners('rgba(250, 246, 235, 0.62)', 3.2);
    strokeCorners('rgba(171, 66, 47, 0.84)', 1.25);

    ctx.translate((left + right) / 2, top - 10);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = 'rgba(171, 66, 47, 0.9)';
    ctx.fillRect(-2.3, -2.3, 4.6, 4.6);
    ctx.restore();
  }
}
