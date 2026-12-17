/**
 * 全局可调参数。换地图比例、行走速度、镜头松紧，都只需要动这里。
 */
export const WORLD = {
  width: 4096,
  height: 1024,
};

export const VIEW = {
  /** 手机竖屏上希望看到的地图宽度（世界像素）。数值越小，镜头越近。 */
  targetWorldWidth: 780,
  minScale: 0.82,
  maxScale: 1.8,
  /** 镜头略微看向人物前方（北方），让屏幕上方留出探索空间。 */
  lookAheadY: -34,
  /** 镜头跟随速度，越大越"跟手"。 */
  followLerp: 8.5,
  /** 人物距离建筑多近时，出现气泡提示。 */
  proximity: 96,
};

export const PLAYER = {
  /** 永定门外（南侧），城门整栋实心，起点放在墙外。 */
  start: { x: 1857, y: 970 },
  speed: 120,
  /** 碰撞半径（世界像素）。人物绘制高 52，脚部占地约 26 宽。 */
  radius: 13,
  bounds: {
    minX: 36,
    maxX: 4060,
    minY: 20,
    maxY: 1004,
  },
  sprite: {
    src: './assets/character/hero.png',
    frameWidth: 128,
    frameHeight: 128,
    /** 原图 8 列 × 4 行，每格 128×128。 */
    columns: 8,
    rows: 4,
    /** 角色在游戏世界中的绘制高度。 */
    drawSize: 52,
    frameDuration: 0.072,
    frameOrder: [0, 1, 2, 3, 4, 5, 6, 7],
    /** 素材行顺序：下、左、右、上。 */
    rowByFacing: {
      down: 0,
      left: 1,
      right: 2,
      up: 3,
    },
  },
};

export const AXIS = {
  /** 进度条南、北两端对应的世界坐标，用来计算"中轴进度"。 */
  southY: 1280,
  northY: 102,
};

/** 地图中的可点击建筑。新增建筑时，往 data/pois.js 里追加一项即可。 */
export const HIT_SLOP = 6;

/**
 * LED 大屏舞台（现场交互）。
 * 屏幕 5.2m x 1.3m / 2752 x 688 px / 点距 1.86mm，宽高比 4:1。
 * 中间 1024px 恰好等于地图宽度，世界像素与屏幕像素 1:1，两侧各 864px 做环境延展。
 */
export const LED_VIEW = {
  /** 大屏镜头缩放：>1 时可视区小于世界，人物走动画面会跟着平移 */
  zoom: 1.0,
};

export const STAGE = {
  width: 2752,
  height: 688,
  /** 整屏就是地图，没有中间/两侧之分 */
  mapWidth: 2752,
  sideWidth: 0,
};
