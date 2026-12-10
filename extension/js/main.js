import { HIT_SLOP, PLAYER, STAGE, VIEW, WORLD } from './config.js?v=2.4.7';

import { POIS } from './data/pois.js?v=2.4.7';

import { COLLIDERS } from './data/colliders.js?v=2.4.7';

import { CollisionWorld } from './core/collision.js?v=2.4.7';

import { ATLAS_BADGES } from './data/atlas.js?v=2.4.7';

import { AssetStore } from './core/assets.js?v=2.4.7';

import { Camera, clamp } from './core/camera.js?v=2.4.7';

import { InputController } from './core/input.js?v=2.4.7';

import { Player } from './core/player.js?v=2.4.7';

import { formatSavedAt, loadProgress, loadSlots, saveProgress, saveSlot } from './core/progress.js?v=2.4.7';

import { SceneRenderer } from './render/scene.js?v=2.4.7';

import { buildAmbientBand, buildBandFromImage } from './render/ambient.js?v=2.4.7';

import { UI } from './ui/ui.js?v=2.4.7';



const saved = loadProgress();

const validBadgeIds = new Set(ATLAS_BADGES.map((badge) => badge.id));



const state = {

  loaded: false,

  started: false,

  modal: false,

  badges: new Set((saved?.badges ?? []).filter((id) => validBadgeIds.has(id))),

  settings: {

    reduceMotion: Boolean(saved?.settings?.reduceMotion),

    largeText: Boolean(saved?.settings?.largeText),

  },

  savedAt: saved?.savedAt ?? null,

  nearPoi: null,

  activePoi: null,

  pendingBadgeToast: false,

};



const elements = {

  stage: document.getElementById('stage'),

  canvas: document.getElementById('gameCanvas'),

  joystick: document.getElementById('joystick'),

  knob: document.getElementById('stickKnob'),

  joystickLayer: document.getElementById('joystickLayer'),

};



const assets = new AssetStore();

const ui = new UI({

  onStart: startGame,

  onPoiClose: closePoi,

  onSettingsOpen: openSettings,

  onSettingsClose: closeSettings,

  onAtlasOpen: openAtlas,

  onAtlasClose: closeAtlas,

  onSaveOpen: openSaveSlots,

  onSaveSlot: saveToSlot,

  onLoadSlot: loadFromSlot,

  onSaveClose: closeSaveSlots,

  onToggleSetting: toggleSetting,

  onQuizAnswer: answerQuiz,

  onBubbleClick: () => {

    if (state.nearPoi) openPoi(state.nearPoi);

  },

  onReset: resetToStart,

});



const input = new InputController({

  surface: elements.canvas,

  layer: elements.joystickLayer,

  joystick: elements.joystick,

  knob: elements.knob,

});



input.setHitArea((event) => {

  if (!LED) return true;

  const rect = elements.canvas.getBoundingClientRect();

  const dx = (event.clientX - rect.left - ledOffset.x) / ledFit;

  return dx >= STAGE.sideWidth && dx <= STAGE.sideWidth + STAGE.mapWidth;

});



let player;

let camera;

let scene;

const world = new CollisionWorld(COLLIDERS);

const DEBUG_COLLIDERS = new URLSearchParams(window.location.search).get('debug') === 'colliders';

/** LED 大屏模式：?stage=led —— 中间地图 1:1，两侧环境延展。 */
const LED = new URLSearchParams(window.location.search).get('stage') === 'led';
let ledLayout = null;
let ambientLeft = null;

const gameSides = { left: null, right: null };
let ambientRight = null;

let usesBackdrop = false;
let ledFit = 1;
let ledOffset = { x: 0, y: 0 };

let lastTime = performance.now();



if (LED) {

  document.body.classList.add('is-led');

  elements.stage.classList.add('is-led');

}

applySettings();

boot();




/** 整幅背景图：有就用它切两侧，没有就退回程序化植被。 */
async function loadBackdrop() {

  try {

    const image = new Image();

    image.src = './assets/ui/led-bg.jpg';

    await image.decode();

    return image;

  } catch {

    return null;

  }

}

/** LED 模式专用：加载植物素材（手机端不会加载这 2MB）。 */
async function loadPlantArt() {

  const names = {
    tree: [1, 2, 3, 4, 5, 6],
    shrub: [1, 2],
    grass: [1, 2],
    turf: [1, 2, 3, 4, 5],
  };

  const load = (src) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('素材加载失败: ' + src));
    img.src = src;
  });

  const [ground, stone, leaf, prop1, prop2] = await Promise.all([
    './assets/ui/plants/ground.png',
    './assets/ui/plants/stone.png',
    './assets/ui/plants/leaf.png',
    './assets/ui/plants/prop-1.png',
    './assets/ui/plants/prop-2.png',
  ].map(load));

  const group = async (kind, ids) => Promise.all(
    ids.map((id) => load(`./assets/ui/plants/${kind}-${id}.png`)),
  );

  const [trees, shrubs, grass, turf] = await Promise.all([
    group('tree', names.tree),
    group('shrub', names.shrub),
    group('grass', names.grass),
    group('turf', names.turf),
  ]);

  return { ground, trees, shrubs, grass, turf, stones: [stone], props: [leaf, prop1, prop2] };
}

async function boot() {

  try {

    const manifest = [

      { id: 'map', src: './assets/map/base-map.jpg' },

      { id: 'hero', src: PLAYER.sprite.src },

      ...POIS.map((poi) => ({ id: `cover:${poi.id}`, src: poi.cover })),

    ];



    await assets.loadAll(manifest, (progress) => ui.setLoading(progress));



    player = new Player(PLAYER);

    if (saved?.player) {

      placePlayer(saved.player.x, saved.player.y);

    }



    camera = new Camera();

    scene = new SceneRenderer({

      canvas: elements.canvas,

      mapImage: assets.get('map'),

      heroImage: assets.get('hero'),

    });



    if (LED) {

      const art = await loadPlantArt();

      const backdrop = await loadBackdrop();

      if (backdrop) {

        // 用整幅背景图切两侧：中间被实时地图盖住，两边直接用图
        ambientLeft = buildBandFromImage(backdrop, 0, STAGE.sideWidth, STAGE.height, WORLD.height);

        ambientRight = buildBandFromImage(backdrop,
          STAGE.sideWidth + STAGE.mapWidth, STAGE.sideWidth, STAGE.height, WORLD.height);

        usesBackdrop = true;

      } else {

        ambientLeft = buildAmbientBand(art, STAGE.sideWidth, WORLD.height, 20261203);

        ambientRight = buildAmbientBand(art, STAGE.sideWidth, WORLD.height, 77123);

      }

    }

    resize();

    camera.snapTo(player.x, player.y + VIEW.lookAheadY);

    state.loaded = true;

    ui.ready(Boolean(state.savedAt));

    ui.setBadgeCount(state.badges.size);

    ui.setSavedAt(state.savedAt);

    bindTapControls();

    bindGlobalEvents();

    exposeDebugApi();



    window.requestAnimationFrame(tick);

  } catch (error) {

    ui.fail(error instanceof Error ? error.message : '素材加载失败，请检查文件路径。');

  }

}



function resize() {

  if (!scene || !camera) return;



  const rect = elements.stage.getBoundingClientRect();

  const width = Math.max(1, rect.width);

  const height = Math.max(1, rect.height);

  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

  scene.resize(width, height, dpr);

  if (LED) {

    // 整幅 2752x688 等比缩放居中；相机只负责中间 1024x688 的地图区
    // 只缩小不放大：屏幕比 2752×688 大时保持 1:1，避免画面被拉大糊掉
    ledFit = Math.min(1, Math.min(width / STAGE.width, height / STAGE.height));

    ledOffset = {
      x: (width - STAGE.width * ledFit) / 2,
      y: (height - STAGE.height * ledFit) / 2,
    };

    scene.setStage({ designW: STAGE.width, designH: STAGE.height, fit: ledFit, ox: ledOffset.x, oy: ledOffset.y });

    camera.resize(STAGE.mapWidth, STAGE.height, 1);

    ledLayout = {
      bandX: STAGE.sideWidth,
      bandWidth: STAGE.mapWidth,
      ambientLeft,
      ambientRight,
    };

    syncGameSides();

    return;
  }

  scene.setStage(null);

  ledLayout = null;

  const scale = clamp(width / VIEW.targetWorldWidth, VIEW.minScale, VIEW.maxScale);

  camera.resize(width, height, scale);

}



/* ---- LED：打开小游戏/3D 页时，两侧也铺上环境带 ---- */

function ensureGameSides(layer) {

  if (gameSides.left && layer.contains(gameSides.left)) return;

  for (const side of ['left', 'right']) {

    const canvas = document.createElement('canvas');

    canvas.className = `game-side game-side--${side}`;

    canvas.width = Math.round(STAGE.sideWidth);

    canvas.height = Math.round(STAGE.height);

    canvas.setAttribute('aria-hidden', 'true');

    layer.appendChild(canvas);

    gameSides[side] = canvas;

  }

}

function syncGameSides() {

  const layer = document.getElementById('gameLayer');

  if (!layer) return;

  const active = LED && !layer.hidden && ledLayout && (ambientLeft || ambientRight);

  if (!active) {

    for (const canvas of [gameSides.left, gameSides.right]) {

      if (canvas) canvas.style.display = 'none';

    }

    return;

  }

  ensureGameSides(layer);

  const fit = ledFit || 1;

  const w = STAGE.sideWidth * fit;

  const h = STAGE.height * fit;

  const pairs = [

    ['left', ambientLeft, ledOffset.x],

    ['right', ambientRight, ledOffset.x + (STAGE.sideWidth + STAGE.mapWidth) * fit],

  ];

  for (const [side, source, x] of pairs) {

    const canvas = gameSides[side];

    if (!canvas) continue;

    if (!source) { canvas.style.display = 'none'; continue; }

    if (canvas.width !== source.width || canvas.height !== source.height) {

      canvas.width = source.width;

      canvas.height = source.height;

    }

    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 与主画面同一套取窗：按相机 y 截取一屏，保证和地图同步
    const viewH = STAGE.height;

    const bandY = Math.max(0, Math.min(camera.y - viewH / 2, source.height - viewH));

    ctx.drawImage(source, 0, bandY, source.width, viewH, 0, 0, canvas.width, canvas.height);

    canvas.style.display = 'block';

    canvas.style.left = `${x}px`;

    canvas.style.top = `${ledOffset.y}px`;

    canvas.style.width = `${w}px`;

    canvas.style.height = `${h}px`;

  }

}

const gameLayerEl = document.getElementById('gameLayer');

if (gameLayerEl) {

  new MutationObserver(syncGameSides).observe(gameLayerEl, { attributes: true, attributeFilter: ['hidden'] });

  syncGameSides();

}



function tick(now) {

  const dt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.05);

  lastTime = now;



  if (state.loaded) {

    update(dt);

    scene.render({

      camera,

      player,

      nearPois: state.nearPoi ? [state.nearPoi] : [],

      nearestPoi: state.nearPoi,

      time: now,

      showHints: false,

      debugWorld: DEBUG_COLLIDERS ? world : null,

      layout: ledLayout,

    });

  }



  window.requestAnimationFrame(tick);

}



function update(dt) {

  const vector = state.started && !state.modal ? input.getVector() : { x: 0, y: 0 };

  player.update(dt, vector, world);

  camera.follow(player.x, player.y + VIEW.lookAheadY, dt, VIEW.followLerp);



  const nextNear = findNearestPoi(player.x, player.y);

  state.nearPoi = nextNear;



  if (state.started && !state.modal && nextNear) {

    const point = camera.worldToScreen(nextNear.bubble.x, nextNear.bubble.y);

    const bubblePoint = LED ? { x: STAGE.sideWidth + point.x, y: point.y } : point;

    ui.showBubble(nextNear, bubblePoint);

  } else {

    ui.hideBubble();

  }

}



/** 把人物放到合法位置：先夹到世界边界，再推出任何墙体（旧存档可能正好卡在新加的墙里）。 */
function placePlayer(x, y) {

  const cx = clamp(x, PLAYER.bounds.minX, PLAYER.bounds.maxX);

  const cy = clamp(y, PLAYER.bounds.minY, PLAYER.bounds.maxY);

  const safe = world.pushOut(cx, cy, player.radius);

  player.x = safe.x;

  player.y = safe.y;

}



function findNearestPoi(x, y) {

  let nearest = null;

  let nearestDistance = Infinity;



  for (const poi of POIS) {

    const distance = distanceToBox(x, y, poi.hitbox);

    if (distance < nearestDistance) {

      nearest = poi;

      nearestDistance = distance;

    }

  }



  return nearestDistance <= VIEW.proximity ? nearest : null;

}



function distanceToBox(x, y, box) {

  const dx = Math.max(box.x - x, 0, x - (box.x + box.width));

  const dy = Math.max(box.y - y, 0, y - (box.y + box.height));

  return Math.hypot(dx, dy);

}



function startGame() {

  if (!state.loaded || state.started) return;

  state.started = true;

  input.setEnabled(true);

  ui.hideStart();

  window.setTimeout(() => {

    ui.toast('走到永定门前，轻触气泡或城门', 2800);

  }, 720);

}



function openPoi(poi) {

  if (!state.started || state.modal || !poi) return;



  state.modal = true;

  state.activePoi = poi;

  state.pendingBadgeToast = false;

  input.setEnabled(false);

  player.stop();

  ui.hideBubble();

  ui.openPoi(poi, state.badges.has(poi.id));

}



function closePoi() {

  const poiName = state.activePoi?.name;

  const allClosed = state.badges.size === POIS.length;

  state.modal = false;

  state.activePoi = null;

  input.setEnabled(state.started);

  if (state.pendingBadgeToast) {

    state.pendingBadgeToast = false;

    ui.toast(

      allClosed ? '4 个点位全部闭环 · 进度已保存' : `${poiName}徽章已点亮 · 进度已保存`,

      3000,

    );

  }

}



function answerQuiz(index) {

  const poi = state.activePoi;

  if (!poi || !poi.quiz || state.badges.has(poi.id)) return;



  const correct = index === poi.quiz.answer;

  ui.showQuizResult(correct, index, poi);



  if (!correct) return;



  state.badges.add(poi.id);

  state.pendingBadgeToast = true;

  ui.setBadgeCount(state.badges.size);

  saveGame(false);

}



function openAtlas() {

  if (!state.started || state.modal) return;

  state.modal = true;

  input.setEnabled(false);

  player.stop();

  ui.hideBubble();

  ui.openAtlas(state.badges);

}



function closeAtlas() {

  state.modal = false;

  input.setEnabled(state.started);

}



function openSettings() {

  if (!state.started || state.modal) return;

  state.modal = true;

  input.setEnabled(false);

  player.stop();

  ui.hideBubble();

  ui.openSettings(state.settings);

}



function closeSettings() {

  state.modal = false;

  input.setEnabled(state.started);

}



function openSaveSlots() {

  if (!state.started || state.modal) return;

  state.modal = true;

  input.setEnabled(false);

  player.stop();

  ui.hideBubble();

  ui.openSaveSlots(loadSlots(), currentProgress());

}



function currentProgress() {

  return {

    badges: state.badges,

    player,

    savedAt: state.savedAt,

  };

}



function closeSaveSlots() {

  state.modal = false;

  input.setEnabled(state.started);

}



async function saveToSlot(index) {

  if (!player) return;

  const slots = loadSlots();

  if (slots[index]) {

    const ok = await ui.confirm({

      title: `覆盖存档 ${String(index + 1).padStart(2, '0')}`,

      body: `这个存档位已有进度：\n徽章 ${slots[index].badges.filter((id) => ATLAS_BADGES.some((badge) => badge.id === id)).length} / ${POIS.length} · ${ui.locationLabel(slots[index].player)}\n\n覆盖后，旧存档将无法恢复。`,

      okText: '覆盖保存',

      cancelText: '取消',

    });

    if (!ok) return;

  }



  const result = saveSlot(index, {

    badges: state.badges,

    player,

    settings: state.settings,

  });

  if (!result.ok) {

    ui.toast('存档失败，请检查浏览器存储空间', 2600);

    return;

  }



  saveGame(false);

  ui.renderSaveSlots(result.slots, currentProgress());

  ui.toast(`已保存到存档 ${String(index + 1).padStart(2, '0')}`, 2000);

}



async function loadFromSlot(index) {

  const slot = loadSlots()[index];

  if (!slot) return;



  const slotCount = slot.badges.filter((id) => ATLAS_BADGES.some((badge) => badge.id === id)).length;

  const currentCount = state.badges.size;

  const ok = await ui.confirm({

    title: `读取存档 ${String(index + 1).padStart(2, '0')}`,

    body: `旧存档：徽章 ${slotCount} / ${POIS.length} · ${ui.locationLabel(slot.player)}\n当前进度：徽章 ${currentCount} / ${POIS.length} · ${ui.locationLabel(player)}\n\n读取后，当前进度会被旧存档替换。`,

    okText: '确认读取',

    cancelText: '取消',

  });

  if (!ok) return;



  applySnapshot(slot);

  ui.closeSaveSlots();

  ui.toast(`已读取存档 ${String(index + 1).padStart(2, '0')} · ${slotCount} / ${POIS.length}`, 2600);

}



function applySnapshot(snapshot) {

  if (!snapshot) return;

  state.modal = false;

  state.activePoi = null;

  state.pendingBadgeToast = false;

  state.badges = new Set(snapshot.badges.filter((id) => ATLAS_BADGES.some((badge) => badge.id === id)));

  state.settings = {

    reduceMotion: Boolean(snapshot.settings?.reduceMotion),

    largeText: Boolean(snapshot.settings?.largeText),

  };

  applySettings();



  if (snapshot.player && player) {

    placePlayer(snapshot.player.x, snapshot.player.y);

    camera.snapTo(player.x, player.y + VIEW.lookAheadY);

    input.reset();

  }



  ui.resetQuizView();

  ui.setBadgeCount(state.badges.size);

  ui.setSavedAt(snapshot.savedAt);

  saveGame(false);

}



function toggleSetting(key, value) {

  if (key !== 'reduceMotion' && key !== 'largeText') return;

  state.settings[key] = Boolean(value);

  applySettings();

  saveGame(false);

}



function applySettings() {

  document.documentElement.classList.toggle('reduce-motion', state.settings.reduceMotion);

  document.body.classList.toggle('large-text', state.settings.largeText);

}



function saveGame(showToast) {

  if (!player) return false;

  const savedAt = saveProgress({

    badges: state.badges,

    player,

    settings: state.settings,

  });

  if (!savedAt) {

    if (showToast) ui.toast('存档失败，请检查浏览器存储权限', 2600);

    return false;

  }



  state.savedAt = savedAt;

  ui.setSavedAt(savedAt);

  ui.flashSave();

  if (showToast) {

    ui.toast(`进度已保存 · ${formatSavedAt(savedAt)}`, 2200);

  }

  return true;

}



function resetToStart() {

  if (!state.started || !player) return;

  player.reset();

  camera.snapTo(player.x, player.y + VIEW.lookAheadY);

  input.reset();

  saveGame(false);

  ui.toast('已回到永定门前', 2000);

}



function bindTapControls() {

  let press = null;



  elements.canvas.addEventListener('pointerdown', (event) => {

    if (!state.started || state.modal) return;

    if (event.pointerType === 'mouse' && event.button !== 0) return;



    press = {

      pointerId: event.pointerId,

      x: event.clientX,

      y: event.clientY,

      time: performance.now(),

    };

  });



  elements.canvas.addEventListener('pointermove', (event) => {

    if (!press || press.pointerId !== event.pointerId) {

      if (event.pointerType === 'mouse') {

        updateCursor(event);

      }

      return;

    }



    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > 12) {

      press.moved = true;

    }

  });



  elements.canvas.addEventListener('pointerup', (event) => {

    if (!press || press.pointerId !== event.pointerId) return;

    const elapsed = performance.now() - press.time;

    const moved = press.moved || Math.hypot(event.clientX - press.x, event.clientY - press.y) > 12;

    press = null;



    // 拖动摇杆走路时不要顺手打开点位卡片，两者共用同一次按下。
    if (moved || elapsed > 700 || input.wasDragged()) return;



    const worldPoint = clientToWorld(event.clientX, event.clientY);

    if (!worldPoint) return;

    const poi = hitTest(worldPoint.x, worldPoint.y);

    if (poi) openPoi(poi);

  });



  elements.canvas.addEventListener('pointercancel', () => {

    press = null;

  });



  elements.canvas.addEventListener('contextmenu', (event) => {

    event.preventDefault();

  });



  elements.canvas.addEventListener('pointerleave', (event) => {

    if (event.pointerType === 'mouse') elements.canvas.style.cursor = 'default';

  });

}



/** 客户端坐标 → 世界坐标；LED 模式下只认中间地图区，两侧返回 null。 */
function clientToWorld(clientX, clientY) {

  const rect = elements.canvas.getBoundingClientRect();

  const px = clientX - rect.left;

  const py = clientY - rect.top;

  if (LED) {

    const dx = (px - ledOffset.x) / ledFit;

    const dy = (py - ledOffset.y) / ledFit;

    if (dx < STAGE.sideWidth || dx > STAGE.sideWidth + STAGE.mapWidth) return null;

    return camera.screenToWorld(dx - STAGE.sideWidth, dy);

  }

  return camera.screenToWorld(px, py);

}



function hitTest(x, y) {

  for (const poi of POIS) {

    const box = poi.hitbox;

    if (

      x >= box.x - HIT_SLOP &&

      x <= box.x + box.width + HIT_SLOP &&

      y >= box.y - HIT_SLOP &&

      y <= box.y + box.height + HIT_SLOP

    ) {

      return poi;

    }

  }

  return null;

}



function updateCursor(event) {

  const point = clientToWorld(event.clientX, event.clientY);

  elements.canvas.style.cursor = point && hitTest(point.x, point.y) ? 'pointer' : 'default';

}



function bindGlobalEvents() {

  let resizeFrame = 0;

  const scheduleResize = () => {

    window.cancelAnimationFrame(resizeFrame);

    resizeFrame = window.requestAnimationFrame(resize);

  };



  window.addEventListener('resize', scheduleResize);

  window.addEventListener('orientationchange', scheduleResize);

  if ('ResizeObserver' in window) {

    new ResizeObserver(scheduleResize).observe(elements.stage);

  }



  document.addEventListener('visibilitychange', () => {

    lastTime = performance.now();

    if (document.hidden) {

      input.reset();

      if (state.started) saveGame(false);

    }

  });

}



function exposeDebugApi() {

  const params = new URLSearchParams(window.location.search);

  if (!params.has('debug')) return;



  window.__zhongzhouDebug = {

    get layout() {

      return { led: LED, fit: ledFit, offset: ledOffset, layout: ledLayout && { bandX: ledLayout.bandX, bandWidth: ledLayout.bandWidth, hasLeft: Boolean(ledLayout.ambientLeft) }, camera: { x: camera.x, y: camera.y, scale: camera.scale, vw: camera.viewWidth, vh: camera.viewHeight } };

    },

    state,

    player,

    camera,

    start() {

      startGame();

    },

    isBlocked(x, y) {

      return world.isBlocked(x, y, player.radius);

    },

    teleport(x, y) {

      placePlayer(x, y);

      camera.snapTo(player.x, player.y + VIEW.lookAheadY);

    },

    openPoi(id) {

      openPoi(POIS.find((poi) => poi.id === id));

    },

    answerQuiz(index) {

      answerQuiz(index);

    },

    openAtlas() {

      openAtlas();

    },

    save() {

      return saveGame(false);

    },

    setBadges(ids) {

      state.badges = new Set(ids);

      ui.setBadgeCount(state.badges.size);

    },

    world: WORLD,

  };

}

