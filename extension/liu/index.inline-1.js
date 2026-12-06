(function(){
  'use strict';

  const LAYERS = [
    { n:3,  quote:'天子三推，三公五推，卿诸侯九推。', src:'《礼记·月令》',
      ask:'皇帝扶着耒耜，在耤田里推了<em>几个来回</em>？' },
    { n:4,  quote:'四角天王，单手擎天，托举琼楼。', src:'隆福寺天宫藻井·明',
      ask:'托住整座藻井的，是<em>几位</em>天王？' },
    { n:5,  quote:'坛南设青白石龛五：镂山形者三，镂水形者二。', src:'清《会典》·地祇坛',
      ask:'地祇坛上凿了<em>几座</em>石龛？' },
    { n:6,  quote:'藻井六层，层层收叠，皆榫卯相衔，不用一钉。', src:'天宫藻井形制',
      ask:'这座藻井，一共收了几层？' },
    { n:9,  quote:'观耕台方广五丈，东西南三出陛，各九级。', src:'清《会典》·观耕台',
      ask:'观耕台一侧，有<em>几级</em>台阶？' },
    { n:12, quote:'耤田长十一丈，宽四丈，分为十二畦。', src:'《大清会典》·先农坛',
      ask:'皇帝亲耕的这块田，分成了<em>几畦</em>？' }
  ];

  // 基准半径（按 390 宽屏设计），实际按屏幕缩放
  // 由外向内；按底图实测环槽 [108,139,162,188,218,244] 等比换算
  const BASE_R = [175, 156, 135, 116, 100, 77];
  const BASE_W = 390, BASE_H = 620;
  const SENS = 1.45;

  const S = { cur: 0, ang: [0,0,0,0,0,0], done: false };

  let CW = 390, CH = 844, DPR = 1, F = 1, CX = 195, CY = 300;
  let R = BASE_R.slice();

  const FONT = {
    '0':['01110','10001','10011','10101','11001','10001','01110'],
    '1':['00100','01100','00100','00100','00100','00100','01110'],
    '2':['01110','10001','00001','00010','00100','01000','11111'],
    '3':['11111','00010','00100','00010','00001','10001','01110'],
    '4':['00010','00110','01010','10010','11111','00010','00010'],
    '5':['11111','10000','11110','00001','00001','10001','01110'],
    '6':['00110','01000','10000','11110','10001','10001','01110'],
    '7':['11111','00001','00010','00100','01000','01000','01000'],
    '8':['01110','10001','10001','01110','10001','10001','01110'],
    '9':['01110','10001','10001','01111','00001','00010','01100']
  };

  /* ---------- 音效 ---------- */
  let ac = null;
  function audio(){
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch(e){ return null; } }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function tickPlain(){
    const a = audio(); if (!a) return;
    const t = a.currentTime;
    const o = a.createOscillator(), g = a.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(1450, t);
    g.gain.setValueAtTime(0.02, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.022);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.025);
  }
  function tickRight(){
    const a = audio(); if (!a) return;
    const t = a.currentTime;
    [880, 1320, 1760].forEach(function(f, i){
      const o = a.createOscillator(), g = a.createGain();
      o.type = 'sine'; o.frequency.value = f;
      const s = t + i * 0.012;
      g.gain.setValueAtTime(0.0001, s);
      g.gain.exponentialRampToValueAtTime(0.07, s + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0004, s + 0.26);
      o.connect(g).connect(a.destination); o.start(s); o.stop(s + 0.28);
    });
    if (navigator.vibrate) navigator.vibrate(12);
  }
  function chime(){
    const a = audio(); if (!a) return;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach(function(f, i){
      const t = a.currentTime + i * 0.15;
      const o = a.createOscillator(), g = a.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.08, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0006, t + 1.1);
      o.connect(g).connect(a.destination); o.start(t); o.stop(t + 1.2);
    });
  }

  /* ---------- 画布 ---------- */
  const cv = document.getElementById('dial');
  const ctx = cv.getContext('2d');

  const bg = document.createElement('canvas');
  const bx = bg.getContext('2d');

  // 底图实测：圆心 (393,490)，藻井外缘半径 378（780×975 图上）
  const CEIL = new Image();
  const CCX = 390, CCY = 487;      // 实测圆心
  const GROOVE_OUT = 244;          // 最外环槽半径（图上）
  const R_OUT = 175;               // 画到屏上的外环半径
  let ready = false;
  CEIL.onload = function(){ ready = true; drawBg(); draw(); };
  CEIL.src = './assets/bg.jpg';

  function resize(){
    CW = cv.clientWidth || window.innerWidth;
    CH = cv.clientHeight || window.innerHeight;
    DPR = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(CW * DPR);
    cv.height = Math.round(CH * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.imageSmoothingEnabled = false;

    // 转盘中心：水平居中，垂直略偏上（下方留给选择器和提示卡）
    CX = CW / 2;
    CY = Math.min(CH * 0.40, CH - 240);

    // 缩放：跟屏幕宽度走，六环与数字始终在屏内
    F = Math.min(1.4, Math.max(0.72, CW / BASE_W));
    R = BASE_R.map(function(v){ return v * F; });

    bg.width = cv.width; bg.height = cv.height;
    bx.setTransform(DPR, 0, 0, DPR, 0, 0);
    bx.imageSmoothingEnabled = false;

    drawBg();
    draw();
  }

  function drawCeil(){
    if (!ready) return;

    // 关键：让图上第 244px 处的环槽，正好落在屏上 175*F 处
    const k = (R_OUT * F) / GROOVE_OUT;
    const cover = Math.max(CW / CEIL.width, CH / CEIL.height);

    // 1) 打底：放大 + 模糊 + 压暗，补满四周
    const kb = cover * 1.7;
    bx.save();
    try { bx.filter = 'blur(12px)'; } catch (e) {}
    bx.drawImage(CEIL, CX - CCX * kb, CY - CCY * kb,
                 CEIL.width * kb, CEIL.height * kb);
    bx.restore();
    bx.fillStyle = 'rgba(6,3,0,.66)';
    bx.fillRect(0, 0, CW, CH);

    // 2) 前景：按环槽对齐缩放
    bx.drawImage(CEIL, Math.round(CX - CCX * k), Math.round(CY - CCY * k),
                 Math.round(CEIL.width * k), Math.round(CEIL.height * k));

    // 3) 整体压暗
    bx.fillStyle = 'rgba(8,4,0,.30)';
    bx.fillRect(0, 0, CW, CH);
  }

  function ringLine(c, r, color, thick){
    const n = Math.max(64, Math.round(2 * Math.PI * r));
    c.fillStyle = color;
    for (let k = 0; k < n; k++){
      const a = k / n * Math.PI * 2;
      const ux = Math.cos(a), uy = Math.sin(a);
      for (let t = 0; t < (thick || 1); t++){
        c.fillRect(Math.round(CX + ux * (r + t)), Math.round(CY + uy * (r + t)), 1, 1);
      }
    }
  }

  function drawBg(){
    bx.clearRect(0, 0, CW, CH);
    bx.fillStyle = '#0a1a1c';
    bx.fillRect(0, 0, CW, CH);
    drawCeil();

    for (let i = 0; i < 6; i++){
      ringLine(bx, R[i] - 1, 'rgba(10,4,0,.55)');
      ringLine(bx, R[i], 'rgba(245,217,94,.55)');
      ringLine(bx, R[i] + 1, 'rgba(10,4,0,.45)');
    }

    // 指针
    const top = CY - R[0] - 12;
    for (let i = 0; i < 16; i++){
      bx.fillStyle = '#2a1206';
      bx.fillRect(Math.round(CX - i - 1), Math.round(top + i), i * 2 + 3, 1);
    }
    for (let i = 0; i < 16; i++){
      bx.fillStyle = '#f5d95e';
      bx.fillRect(Math.round(CX - i), Math.round(top + i), i * 2 + 1, 1);
    }
  }

  function drawNum(n, x, y, color, sc){
    const s = String(n);
    const w = (s.length * 6 - 1) * sc;
    let ox = Math.round(x - w / 2);
    const oy = Math.round(y - 3.5 * sc);
    ctx.fillStyle = color;
    for (let i = 0; i < s.length; i++){
      const g = FONT[s[i]];
      if (!g) continue;
      for (let r = 0; r < 7; r++){
        for (let c = 0; c < 5; c++){
          if (g[r][c] === '1') ctx.fillRect(ox + c * sc, oy + r * sc, sc, sc);
        }
      }
      ox += 6 * sc;
    }
  }

  let glow = 0;   // 0..1 通关亮度

  function draw(){
    ctx.clearRect(0, 0, CW, CH);
    ctx.drawImage(bg, 0, 0, CW, CH);

    if (S.done){
      // 中心星图亮起
      const rad = 150 * F * (0.75 + 0.25 * glow);
      const g = ctx.createRadialGradient(CX, CY, 0, CX, CY, rad);
      g.addColorStop(0, 'rgba(255,252,225,' + (0.95 * glow) + ')');
      g.addColorStop(0.28, 'rgba(255,225,140,' + (0.55 * glow) + ')');
      g.addColorStop(0.62, 'rgba(232,184,48,' + (0.22 * glow) + ')');
      g.addColorStop(1, 'rgba(232,184,48,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(CX, CY, rad, 0, Math.PI * 2);
      ctx.fill();

      // 星点
      if (!draw._stars){
        draw._stars = [];
        let sd = 7;
        const rnd = function(){ sd = (sd * 1103515245 + 12345) & 0x7fffffff; return sd / 0x7fffffff; };
        for (let i = 0; i < 90; i++){
          const ang = rnd() * Math.PI * 2;
          const rr = Math.pow(rnd(), 0.6) * rad;
          draw._stars.push([Math.cos(ang) * rr, Math.sin(ang) * rr, 1 + rnd() * 1.6]);
        }
      }
      ctx.fillStyle = 'rgba(255,250,225,' + (0.9 * glow) + ')';
      for (let i = 0; i < draw._stars.length; i++){
        const st = draw._stars[i];
        const s = Math.round(st[2]);
        ctx.fillRect(Math.round(CX + st[0]), Math.round(CY + st[1]), s, s);
      }
      return;
    }

    drawNumbersOnly();
  }

  function drawNumbersOnly(){

    const r = R[S.cur];
    ringLine(ctx, r - 11, 'rgba(245,217,94,.9)', 2);
    ringLine(ctx, r + 11, 'rgba(245,217,94,.9)', 2);
    ringLine(ctx, r - 13, 'rgba(42,18,6,.6)', 2);
    ringLine(ctx, r + 13, 'rgba(42,18,6,.6)', 2);

    const sc = Math.max(2, Math.round(3 * F));
    for (let k = 0; k < 12; k++){
      const a = ((k * 30 + S.ang[S.cur]) - 90) * Math.PI / 180;
      const x = CX + Math.cos(a) * r;
      const y = CY + Math.sin(a) * r;
      const OL = '#3a1a08';
      drawNum(k + 1, x - 1, y - 1, OL, sc);
      drawNum(k + 1, x + 1, y - 1, OL, sc);
      drawNum(k + 1, x - 1, y + 1, OL, sc);
      drawNum(k + 1, x + 1, y + 1, OL, sc);
      drawNum(k + 1, x, y - 2, OL, sc);
      drawNum(k + 1, x, y + 2, OL, sc);
      drawNum(k + 1, x - 2, y, OL, sc);
      drawNum(k + 1, x + 2, y, OL, sc);
      drawNum(k + 1, x, y, '#fff6da', sc);
    }
  }

  function topLabel(i){
    const a = ((S.ang[i] % 360) + 360) % 360;
    return (Math.round((360 - a) / 30) % 12) + 1;
  }
  function isRight(i){ return topLabel(i) === LAYERS[i].n; }

  /* ---------- 交互 ---------- */
  let dragging = false, lastAngle = null, lastStep = [0,0,0,0,0,0];
  let spinV = 0, lastT = 0, rafId = null;

  function angleOf(e){
    const rect = cv.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    return Math.atan2(x - CX, -(y - CY)) * 180 / Math.PI;
  }
  function ringAt(e){
    const rect = cv.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    const d = Math.hypot(x - CX, y - CY);
    let best = 0, bestD = Infinity;
    for (let i = 0; i < 6; i++){
      const dd = Math.abs(d - R[i]);
      if (dd < bestD){ bestD = dd; best = i; }
    }
    return best;
  }

  function selectRing(i){
    if (i === S.cur) return;
    S.cur = i;
    renderClue();
    renderRingBar();
    draw();
  }

  cv.addEventListener('pointerdown', function(e){
    if (S.done) return;
    audio();
    stopSpin();
    selectRing(ringAt(e));
    dragging = true;
    lastAngle = angleOf(e);
    lastT = performance.now();
    spinV = 0;
    cv.setPointerCapture(e.pointerId);
  });

  cv.addEventListener('pointermove', function(e){
    if (!dragging || S.done) return;
    const now = performance.now();
    const a = angleOf(e);
    let d = a - lastAngle;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    lastAngle = a;

    const dt = Math.max(1, now - lastT);
    lastT = now;
    // 记录角速度（度/毫秒），用于松手后的惯性
    spinV = spinV * 0.55 + (d / dt) * 0.45;

    applyTurn(d * SENS);
  });

  function applyTurn(delta){
    S.ang[S.cur] += delta;
    if (S.ang[S.cur] > 3600 || S.ang[S.cur] < -3600) S.ang[S.cur] %= 360;

    const st = Math.floor(S.ang[S.cur] / 30);
    if (st !== lastStep[S.cur]){
      lastStep[S.cur] = st;
      if (isRight(S.cur)) tickRight(); else tickPlain();
    }
    draw();
    checkAll();
  }

  /** 松手后靠惯性继续转，像竞猜轮盘 */
  function startSpin(v){
    // 注意：不能调 stopSpin()，它会把 spinV 清零
    if (rafId){ cancelAnimationFrame(rafId); rafId = null; }
    spinV = v;
    let last = performance.now();
    const step = function(){
      const now = performance.now();
      const dt = Math.min(48, now - last);
      last = now;
      if (Math.abs(spinV) < 0.0004){ rafId = null; return; }
      applyTurn(spinV * dt * SENS);
      spinV *= Math.pow(0.9975, dt);     // 阻尼（更小，转得更久）
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
  }
  function stopSpin(){
    if (rafId){ cancelAnimationFrame(rafId); rafId = null; }
    spinV = 0;
  }

  function endDrag(){
    if (!dragging) return;
    dragging = false;
    if (Math.abs(spinV) > 0.01) startSpin(spinV * 1.35);
  }
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', endDrag);

  function checkAll(){
    if (S.done) return;
    for (let i = 0; i < 6; i++) if (!isRight(i)) return;
    S.done = true;
    stopSpin();
    draw._stars = null;
    tickRight();
    cv.classList.add('allok');
    setTimeout(chime, 320);

    // 中心星图缓慢亮起
    const t0 = performance.now();
    const dur = 2600;
    const glowStep = function(){
      const p = Math.min(1, (performance.now() - t0) / dur);
      glow = p * p * (3 - 2 * p);   // ease
      draw();
      if (p < 1) requestAnimationFrame(glowStep);
    };
    requestAnimationFrame(glowStep);

    // 让人看够了再弹结算
    setTimeout(finish, 4200);
  }

  /* ---------- UI ---------- */
  const NAMES = ['一','二','三','四','五','六'];

  function renderRingBar(){
    const box = document.getElementById('rings');
    box.innerHTML = '';
    for (let i = 0; i < 6; i++){
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = NAMES[i];
      if (i === S.cur) b.className = 'on';
      b.addEventListener('click', function(){ selectRing(i); });
      box.appendChild(b);
    }
  }

  function renderClue(){
    const L = LAYERS[S.cur];
    document.getElementById('clueK').textContent = '第' + NAMES[S.cur] + '环';
    document.getElementById('clueQ').textContent = '「' + L.quote + '」';
    document.getElementById('clueS').textContent = '——' + L.src;
    document.getElementById('clueA').innerHTML = L.ask;
  }

  function finish(){
    document.getElementById('facts').innerHTML =
      '三推三返 · 四大天王 · 五座石龛<br>六层榫卯 · 九级台阶 · 十二畦耤田';
    document.getElementById('end').classList.add('on');
  }

  function reset(){
    S.cur = 0;
    S.ang = [0,0,0,0,0,0];
    S.done = false;
    glow = 0;
    draw._stars = null;
    stopSpin();
    lastStep = [0,0,0,0,0,0];
    cv.classList.remove('allok');
    document.getElementById('end').classList.remove('on');
    renderRingBar();
    renderClue();
    resize();
  }

  document.getElementById('again').addEventListener('click', reset);
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function(){ setTimeout(resize, 240); });

  window.addEventListener('keydown', function(e){
    if (e.code === 'ArrowLeft'){ S.ang[S.cur] -= 30; draw(); checkAll(); }
    if (e.code === 'ArrowRight'){ S.ang[S.cur] += 30; draw(); checkAll(); }
    if (e.code === 'ArrowUp'){ selectRing((S.cur + 5) % 6); }
    if (e.code === 'ArrowDown'){ selectRing((S.cur + 1) % 6); }
  });

  reset();
  setTimeout(resize, 60);
})();
