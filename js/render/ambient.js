/**
 * LED 大屏两侧的环境延展带。
 *
 * 用同一套水彩植物素材（树 / 灌木 / 草 / 草皮 / 石头 / 落叶）程序化铺排：
 * 地面 → 草皮 → 草与石头 → 灌木 → 树 → 落叶小物件，由远及近分层。
 * 固定随机种子，左右两侧不同，跑起来每次一致，方便反复截图比对。
 */
const BASE = '#f6ecd9';

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawShadow(ctx, x, y, w, h, alpha = 0.16) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#3a2a18';
  ctx.beginPath();
  ctx.ellipse(x, y, w * 0.42, h * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function place(ctx, img, x, y, scale, rand, flip) {
  const w = img.width * scale;
  const h = img.height * scale;
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(img, -w / 2, -h, w, h);
  ctx.restore();
  return { w, h };
}

/**
 * @param {{
 *   ground: HTMLImageElement,
 *   turf: HTMLImageElement[],
 *   grass: HTMLImageElement[],
 *   shrubs: HTMLImageElement[],
 *   trees: HTMLImageElement[],
 *   stones: HTMLImageElement[],
 *   props: HTMLImageElement[],
 * }} art
 * @param {number} width
 * @param {number} height
 * @param {number} seed
 */
export function buildAmbientBand(art, width, height, seed = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d');
  const rand = rng(seed);

  ctx.fillStyle = BASE;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // 1) 地面：地砖按原尺寸镜像平铺，避免拉伸成一条条亮带
  if (art.ground) {
    const g = art.ground;
    const gw = g.width;
    const gh = g.height;
    let col = 0;
    for (let x = -gw; x < canvas.width + gw; x += gw) {
      const offsetY = (col * 97) % gh;
      for (let y = -gh + offsetY; y < canvas.height + gh; y += gh) {
        ctx.save();
        ctx.globalAlpha = 0.26;
        if (col % 2 === 1) {
          ctx.translate(x + gw, y);
          ctx.scale(-1, 1);
          ctx.drawImage(g, 0, 0);
        } else {
          ctx.drawImage(g, x, y);
        }
        ctx.restore();
      }
      col += 1;
    }
  }

  const pick = (list, fallback) => (list && list.length ? list : fallback);

  // 2) 草皮色块
  for (let i = 0; i < 40; i += 1) {
    const img = art.turf[Math.floor(rand() * art.turf.length)];
    if (!img) break;
    const s = 0.26 + rand() * 0.16;
    const x = rand() * (canvas.width + 200) - 100;
    const y = rand() * canvas.height;
    ctx.save();
    ctx.globalAlpha = 0.55;
    place(ctx, img, x, y, s, rand, rand() < 0.5);
    ctx.restore();
  }

  // 3) 草与石头
  for (let i = 0; i < 130; i += 1) {
    const img = art.grass[Math.floor(rand() * art.grass.length)];
    if (!img) break;
    const s = 0.24 + rand() * 0.22;
    place(ctx, img, rand() * canvas.width, rand() * canvas.height, s, rand, rand() < 0.5);
  }
  for (let i = 0; i < 18; i += 1) {
    const img = art.stones[Math.floor(rand() * art.stones.length)];
    if (!img) break;
    const x = rand() * canvas.width;
    const y = rand() * canvas.height;
    drawShadow(ctx, x, y, 70, 60, 0.12);
    place(ctx, img, x, y, 0.26 + rand() * 0.2, rand, rand() < 0.5);
  }

  // 4) 灌木
  for (let i = 0; i < 32; i += 1) {
    const img = art.shrubs[Math.floor(rand() * art.shrubs.length)];
    if (!img) break;
    const x = rand() * canvas.width;
    const y = 120 + rand() * (canvas.height - 120);
    const s = 0.3 + rand() * 0.22;
    drawShadow(ctx, x, y, img.width * s, img.height * s, 0.14);
    place(ctx, img, x, y, s, rand, rand() < 0.5);
  }

  // 5) 树：靠近中间的一侧少放，避免抢中间地图的戏
  const treeCount = 19;
  for (let i = 0; i < treeCount; i += 1) {
    const img = art.trees[Math.floor(rand() * art.trees.length)];
    if (!img) break;
    const x = rand() * canvas.width;
    const y = 150 + rand() * (canvas.height - 110);
    // 越靠上越远：缩放随 y 变小，制造纵深；整体压到跟地图植被同尺度
    const depth = 0.62 + 0.45 * (y / canvas.height);
    const s = (0.34 + rand() * 0.16) * depth;
    drawShadow(ctx, x, y, img.width * s, img.height * s, 0.18);
    place(ctx, img, x, y, s, rand, rand() < 0.5);
  }

  // 6) 落叶 / 小物件
  for (let i = 0; i < 26; i += 1) {
    const img = art.props[Math.floor(rand() * art.props.length)];
    if (!img) break;
    place(ctx, img, rand() * canvas.width, rand() * canvas.height, 0.16 + rand() * 0.14, rand, rand() < 0.5);
  }

  // 7) 上下收口，避免素材在边缘硬切
  const fade = ctx.createLinearGradient(0, 0, 0, canvas.height);
  fade.addColorStop(0, 'rgba(246, 236, 217, 0.9)');
  fade.addColorStop(0.1, 'rgba(246, 236, 217, 0)');
  fade.addColorStop(0.9, 'rgba(246, 236, 217, 0)');
  fade.addColorStop(1, 'rgba(246, 236, 217, 0.9)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  return canvas;
}

/**
 * 用一张整幅背景图切出两侧环境带。
 * 同一张图既要覆盖整屏（2752×688），又要能跟着地图上下滚，
 * 所以不足的高度用垂直镜像补足，接缝处天然连续。
 *
 * @param {HTMLImageElement} image 已经按设计尺寸缩好的整幅背景
 * @param {number} srcX   在设计坐标（2752 宽）里的起始 x
 * @param {number} width  带的宽度（设计像素）
 * @param {number} height 一屏高度（设计像素）
 * @param {number} worldH 世界高度，用来补足可滚动范围
 */
export function buildBandFromImage(image, srcX, width, height, worldH = height) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(worldH));
  const ctx = canvas.getContext('2d');

  const designW = image.naturalWidth || image.width;
  const designH = image.naturalHeight || image.height;
  const scaleX = designW / 2752;

  const sx = srcX * scaleX;
  const sw = width * scaleX;

  ctx.drawImage(image, sx, 0, sw, designH, 0, 0, canvas.width, height);

  // 垂直交替（正/反）平铺补足到世界高度，接缝处天然连续
  let y = height;
  let flip = true;
  while (y < worldH) {
    ctx.save();
    if (flip) {
      ctx.translate(0, y + height);
      ctx.scale(1, -1);
    } else {
      ctx.translate(0, y);
    }
    ctx.drawImage(image, sx, 0, sw, designH, 0, 0, canvas.width, height);
    ctx.restore();
    y += height;
    flip = !flip;
  }

  return canvas;
}
