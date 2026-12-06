/**
 * 浮动摇杆 + 键盘输入。
 *
 * 摇杆不再是屏幕角落里的固定控件：按住画面任意处，摇杆就在指尖生成；
 * 手指拖动决定方向；松手（或取消）摇杆立刻淡出消失。
 * 游戏依然只消费 getVector()，以后接手柄或点击寻路，不必改人物逻辑。
 */

/** 摇杆圆柱半径换算：手指离原点多远算推满。 */
const KNOB_RATIO = 0.34;
/** 归一化死区，避免手指轻微抖动就触发走路。 */
const DEAD_ZONE = 0.12;
/** 位移小于这个像素数，仍视为“轻触”，交给点击判定。 */
const TAP_SLOP = 10;

export class InputController {
  /**
   * @param {{
   *   surface: HTMLElement,   // 接收按下的区域（地图画布）
   *   layer: HTMLElement,     // 摇杆所在的容器，负责把 client 坐标换算成自身坐标
   *   joystick: HTMLElement,
   *   knob: HTMLElement,
   * }} elements
   */
  constructor({ surface, layer, joystick, knob }) {
    this.surface = surface;
    this.layer = layer;
    this.joystick = joystick;
    this.knob = knob;

    this.enabled = false;
    this.pointerId = null;
    this.originX = 0;
    this.originY = 0;
    this.dragDistance = 0;
    this.maxOffset = 40;
    this.vector = { x: 0, y: 0 };
    this.keys = new Set();

    this.onPointerDown = this.onPointerDown.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.onPointerUp = this.onPointerUp.bind(this);
    this.onKeyDown = this.onKeyDown.bind(this);
    this.onKeyUp = this.onKeyUp.bind(this);
    this.onBlur = this.onBlur.bind(this);

    surface.addEventListener('pointerdown', this.onPointerDown);
    surface.addEventListener('pointermove', this.onPointerMove);
    surface.addEventListener('pointerup', this.onPointerUp);
    surface.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  /** 限定可用区域（LED 大屏只让中间地图区响应）。 */
  setHitArea(fn) {
    this.hitArea = fn;
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (!enabled) {
      this.reset();
    }
  }

  reset() {
    this.pointerId = null;
    this.dragDistance = 0;
    this.vector.x = 0;
    this.vector.y = 0;
    this.keys.clear();
    this.hide();
  }

  /** 松手时用来区分“轻触打开点位”和“拖动走路”。 */
  wasDragged() {
    return this.dragDistance > TAP_SLOP;
  }

  /**
   * 返回可能超过单位长度的原始向量，交给 Player 限幅。
   * @returns {{ x: number, y: number }}
   */
  getVector() {
    if (!this.enabled) {
      return { x: 0, y: 0 };
    }

    let x = this.vector.x;
    let y = this.vector.y;

    if (this.keys.has('up')) y -= 1;
    if (this.keys.has('down')) y += 1;
    if (this.keys.has('left')) x -= 1;
    if (this.keys.has('right')) x += 1;

    const magnitude = Math.hypot(x, y);
    if (magnitude > 1) {
      x /= magnitude;
      y /= magnitude;
    }

    return { x, y };
  }

  onPointerDown(event) {
    if (!this.enabled || this.pointerId !== null) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    // 只认地图画布本身；HUD、气泡、弹层都是独立元素，不该生成摇杆。
    if (event.target !== this.surface) return;
    if (this.hitArea && !this.hitArea(event)) return;

    event.preventDefault();
    this.pointerId = event.pointerId;
    this.dragDistance = 0;
    this.originX = event.clientX;
    this.originY = event.clientY;
    this.vector.x = 0;
    this.vector.y = 0;

    try {
      this.surface.setPointerCapture?.(event.pointerId);
    } catch {
      /* 某些浏览器在 pointerId 已失效时会抛错，忽略即可。 */
    }

    this.show(event.clientX, event.clientY);
  }

  onPointerMove(event) {
    if (event.pointerId !== this.pointerId) return;
    event.preventDefault();
    this.dragDistance = Math.max(
      this.dragDistance,
      Math.hypot(event.clientX - this.originX, event.clientY - this.originY),
    );
    this.track(event.clientX, event.clientY);
  }

  onPointerUp(event) {
    if (event.pointerId !== this.pointerId) return;
    this.pointerId = null;

    if (this.surface.hasPointerCapture?.(event.pointerId)) {
      try {
        this.surface.releasePointerCapture(event.pointerId);
      } catch {
        /* 同上，忽略。 */
      }
    }

    this.vector.x = 0;
    this.vector.y = 0;
    this.hide();
  }

  /** 把摇杆摆到按下点，原点就是指尖位置。 */
  show(clientX, clientY) {
    const rect = this.layer.getBoundingClientRect();
    this.joystick.style.left = `${clientX - rect.left}px`;
    this.joystick.style.top = `${clientY - rect.top}px`;

    // 控件尺寸在窄屏媒体查询里会变小，这里按实际渲染宽度算推满距离。
    const size = this.joystick.offsetWidth || 118;
    this.maxOffset = Math.max(24, size * KNOB_RATIO);

    this.knob.style.transform = 'translate(-50%, -50%)';
    this.joystick.classList.add('is-visible');
  }

  hide() {
    this.joystick.classList.remove('is-visible');
    this.knob.style.transform = 'translate(-50%, -50%)';
  }

  track(clientX, clientY) {
    let dx = (clientX - this.originX) / this.maxOffset;
    let dy = (clientY - this.originY) / this.maxOffset;
    const magnitude = Math.hypot(dx, dy);

    if (magnitude > 1) {
      dx /= magnitude;
      dy /= magnitude;
    }

    if (Math.hypot(dx, dy) < DEAD_ZONE) {
      dx = 0;
      dy = 0;
    }

    this.vector.x = dx;
    this.vector.y = dy;

    if (dx === 0 && dy === 0) {
      this.knob.style.transform = 'translate(-50%, -50%)';
      return;
    }

    const offsetX = dx * this.maxOffset;
    const offsetY = dy * this.maxOffset;
    this.knob.style.transform =
      `translate(calc(-50% + ${offsetX.toFixed(2)}px), calc(-50% + ${offsetY.toFixed(2)}px))`;
  }

  onKeyDown(event) {
    if (!this.enabled) return;
    const direction = keyToDirection(event.code);
    if (!direction) return;

    event.preventDefault();
    this.keys.add(direction);
  }

  onKeyUp(event) {
    const direction = keyToDirection(event.code);
    if (!direction) return;
    this.keys.delete(direction);
  }

  onBlur() {
    this.reset();
  }
}

function keyToDirection(code) {
  switch (code) {
    case 'ArrowUp':
    case 'KeyW':
      return 'up';
    case 'ArrowDown':
    case 'KeyS':
      return 'down';
    case 'ArrowLeft':
    case 'KeyA':
      return 'left';
    case 'ArrowRight':
    case 'KeyD':
      return 'right';
    default:
      return null;
  }
}
