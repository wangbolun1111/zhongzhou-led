(function () {
  'use strict';

  /* ================= 人物外观（占位图，图到位后换 img） ================= */
  const LOOK = {
    official:  { robe:'#2f5f7a', hat:'wusha', patch:{dx:0,  dy:0},   prop:'plaque', skin:'#f0d9c4' },
    official2: { robe:'#35688a', hat:'wusha', patch:{dx:0,  dy:0},   prop:'plaque', skin:'#e8cdb4' },
    official3: { robe:'#2b5870', hat:'wusha', patch:{dx:0,  dy:0},   prop:'plaque', skin:'#f2ddc8' },
    fake:      { robe:'#2f5f7a', hat:'wusha', patch:{dx:-13, dy:17}, prop:'plaque', skin:'#eed6c0', shift:true },
    merchant:  { robe:'#8a6a3a', hat:'cap',   patch:null,            prop:'luyin',  skin:'#f0d9c4' },
    monk:      { robe:'#8a8678', hat:'none',  patch:null,            prop:'dudie',  skin:'#edd6bf' },
    porter:    { robe:'#7a6a58', hat:'none',  patch:null,            prop:'pole',   skin:'#e0c2a4' },
    porter2:   { robe:'#6f6050', hat:'none',  patch:null,            prop:null,     skin:'#dcbc9c' },
    courier:   { robe:'#5d5347', hat:'none',  patch:null,            prop:'huopai', skin:'#e5c8a8' },
    spy:       { robe:'#6b6459', hat:'none',  patch:null,            prop:'luyin',  skin:'#f0dccb', clean:true },
    emperor:   { robe:'#d8a63a', hat:'crown', patch:null,            prop:null,     skin:'#f5e0cb' },
    /* ---- 女性 ---- */
    flowergirl:{ robe:'#7d8a5c', hat:'none',  patch:null,            prop:'basket', skin:'#f3ddc6',
                 sex:'f', flower:true },
    nun:       { robe:'#8a8678', hat:'none',  patch:null,            prop:'dudie',  skin:'#edd6bf',
                 sex:'f', nun:true },
    disguise:  { robe:'#6a6152', hat:'cap',   patch:null,            prop:'luyin',  skin:'#eed6c0',
                 ear:true, bun:true }
  };

  function portraitSvg(key) {
    const k = key === 'official3' ? 'official2' : key;
    return `<img src="./assets/person_cut/p-${k}.webp" alt="" draggable="false">`;
  }

  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.max(0, Math.min(255, (n >> 16) + amt));
    const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
    const b = Math.max(0, Math.min(255, (n & 255) + amt));
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  /* ================= 十二个人 ================= */
  const PEOPLE = [
    {
      look:'official', cloth:'青色鹭鸶补服，补子端正', item:'牙牌「礼部主事」',
      say:'五鼓入朝，迟了要误班。', time:'进城', answer:'left',
      ok:'对！他有牙牌，进城走左门。',
      no:'不对。他是持牙牌的京官，进城该走左门。'
    },
    {
      look:'merchant', cloth:'绸缎长袍', item:'路引一张',
      say:'货已卖完，出城回家。', time:'出城', answer:'right',
      ok:'对！出城走右门。',
      no:'不对。他有路引，又是出城，该走右门。'
    },
    {
      look:'porter', cloth:'短褐，肩上扁担', item:'两手空空',
      say:'官爷，我送菜进城的。', time:'进城', answer:'stop',
      ok:'对！他没有凭证，只能拦下。',
      no:'不对。他什么凭证也没有，按规矩不许进。'
    },
    {
      look:'monk', cloth:'灰布僧衣，没有帽子', item:'度牒',
      say:'贫僧进城挂单。', time:'进城', answer:'left',
      ok:'对！度牒也是凭证，进城走左门。',
      no:'不对。度牒是凭证，进城该走左门。'
    },
    {
      look:'flowergirl', cloth:'青布衫裙，鬓边别一朵白兰', item:'一只花篮，没有凭证',
      say:'官爷，卖完这一篮就回。', time:'进城', answer:'stop',
      ok:'对。没有凭证就是不能进——哪怕她只是卖花的。',
      no:'不对。她手里只有花篮，没有凭证。规矩对谁都一样。'
    },
    {
      look:'fake', cloth:'青色官袍，补子缝在胸口偏下', item:'牙牌，字迹模糊',
      say:'下官……下官是鸿胪寺的。', time:'进城', answer:'stop',
      ok:'对！补子缝歪了，是借来的官服。',
      no:'不对。你看他的补子——缝在胸口偏下。真官服不会这样。'
    },
    {
      look:'courier', cloth:'短打绑腿，风尘仆仆', item:'火牌，朱批「加急」',
      say:'边关急报！让开！', time:'进城', answer:'left',
      ok:'对！火牌是急务凭证，走左门。',
      no:'不对。他有火牌，是急务，该走左门。'
    },
    {
      look:'disguise', cloth:'男子直裰与巾帽，可耳垂上有耳钉，鬓角露出女子发髻',
      item:'路引一张，写着「张大牛」',
      say:'（声音有些细）……进城寻亲。', time:'进城', answer:'stop',
      ok:'对。路引上写的是「张大牛」，可她是女子——凭证不是她本人的。',
      no:'不对。路引上写的是「张大牛」，一个男人。人对不上。'
    },
    {
      look:'spy', cloth:'寻常布衣，神色过于镇定', item:'路引，印章颜色太新',
      say:'探亲的。', time:'进城', answer:'stop',
      ok:'对！路引的印章太新了，是伪造的。',
      no:'不对。你看他的路引——印章的颜色新得反常，是假的。'
    },
    {
      look:'nun', cloth:'灰布僧衣，剃了发', item:'度牒',
      say:'进城挂单，住三日便走。', time:'进城', answer:'left',
      ok:'对。度牒是凭证，进城走左门。',
      no:'不对。她有度牒，进城该走左门。'
    },
    {
      look:'emperor', cloth:'明黄龙袍，身后有华盖', item:'不必有',
      say:'（仪仗已到，前面的人跪了一地）', time:'进城', answer:'center',
      ok:'对！中门只给皇帝走。这是今天唯一该开中门的一次。',
      no:'不对。你想想规则第一条——中门只给谁走？'
    },
    {
      look:'official2', cloth:'青色补服，补子端正', item:'牙牌「大理寺评事」',
      say:'奉命出城查案。', time:'出城', answer:'right',
      ok:'对！出城一律走右门，官员也不例外。',
      no:'不对。他是官员，可他要出城——出城一律走右门。看的是「时」，不是「他是谁」。'
    }
  ];

  const LABEL = { left:'左门', right:'右门', center:'中门', stop:'拦下' };

  /* ================= 状态 ================= */
  const S = { i: 0, stars: 3, wrong: 0, locked: false };

  const el = {
    count: document.getElementById('count'),
    stars: document.getElementById('stars'),
    portrait: document.getElementById('portrait'),
    info: document.getElementById('info'),
    feed: document.getElementById('feed'),
    feedMark: document.getElementById('feedMark'),
    feedTitle: document.getElementById('feedTitle'),
    feedText: document.getElementById('feedText'),
    end: document.getElementById('end'),
    endStars: document.getElementById('endStars'),
    endTitle: document.getElementById('endTitle'),
    endText: document.getElementById('endText'),
    endScore: document.getElementById('endScore')
  };

  function renderStars(container, n) {
    container.innerHTML = '';
    for (let k = 0; k < 3; k++) {
      const im = document.createElement('img');
      im.className = 'star' + (k < n ? '' : ' off');
      im.src = k < n
        ? './assets/ui/ui-star-bright.png'
        : './assets/ui/ui-star-dim.png';
      im.alt = '';
      im.draggable = false;
      container.appendChild(im);
    }
  }

  function renderPerson() {
    const p = PEOPLE[S.i];
    S.locked = false;
    el.count.textContent = `第 ${S.i + 1} / ${PEOPLE.length} 人`;
    el.portrait.innerHTML = portraitSvg(p.look);

    const rows = [
      ['衣', p.cloth],
      ['物', p.item],
      ['言', `「${p.say}」`],
      ['时', p.time]
    ];
    el.info.innerHTML = rows.map(([k, v]) =>
      `<div class="row"><span class="k">${k}</span><span class="v">${v}</span></div>`
    ).join('');
  }

  function judge(action) {
    if (S.locked) return;
    const p = PEOPLE[S.i];
    const right = action === p.answer;
    S.locked = true;

    if (right) {
      showFeed(true, '对！', p.ok);
    } else {
      S.wrong++;
      S.stars = Math.max(0, 3 - S.wrong);
      renderStars(el.stars, S.stars);
      showFeed(false, `该走「${LABEL[p.answer]}」`, p.no);
    }
  }

  function showFeed(good, title, text) {
    el.feed.className = 'feed on ' + (good ? 'good' : 'bad');
    el.feedMark.textContent = good ? '✓' : '✕';
    el.feedTitle.textContent = title;
    el.feedText.textContent = text;
  }

  function next() {
    el.feed.className = 'feed';
    S.i++;
    if (S.i >= PEOPLE.length) {
      finish();
    } else {
      renderPerson();
    }
  }

  function finish() {
    renderStars(el.endStars, S.stars);
    const t = [
      ['好眼力！', '十二个人，一个没看错。正阳门交给你，一夜无事。'],
      ['看得出来。', '只走神了一次。凭证和衣裳都会说话，再看仔细些。'],
      ['还行。', '错了两回。记住：看凭证，也看衣裳穿得对不对。'],
      ['没关系。', '门吏也是练出来的。再来一次，这次慢慢看。']
    ][S.wrong >= 3 ? 3 : S.wrong];
    el.endTitle.textContent = t[0];
    el.endText.textContent = t[1];
    el.endScore.textContent = `错了 ${S.wrong} 次`;
    el.end.classList.add('on');
  }

  const SKIES = ['bg-day', 'bg-dusk', 'bg-night'];

  const PORTRAITS = [
    'official', 'official2', 'fake', 'merchant',
    'monk', 'porter', 'courier', 'spy',
    'emperor', 'flowergirl', 'disguise', 'nun'
  ];

  const npBtn = document.getElementById('noticeOk');
  const npBar = document.getElementById('npBar');
  let assetsReady = false;

  function rollSky() {
    const pick = SKIES[Math.floor(Math.random() * SKIES.length)];
    document.getElementById('app').style.backgroundImage =
      `url("./assets/scene/${pick}.jpg")`;
    return pick;
  }

  /** 把本局要用到的图全部拉进缓存，避免换人时卡顿。 */
  function preloadAll(sky) {
    const urls = PORTRAITS.map((k) => `./assets/person_cut/p-${k}.webp`);
    urls.push(`./assets/scene/${sky}.jpg`);

    let done = 0;
    const total = urls.length;
    assetsReady = false;
    npBtn.disabled = true;
    npBtn.textContent = `正在备图 0 / ${total}`;
    npBar.style.width = '0%';

    const tick = () => {
      done += 1;
      const pct = Math.round((done / total) * 100);
      npBar.style.width = pct + '%';
      npBtn.textContent = `正在备图 ${done} / ${total}`;
      if (done >= total) {
        assetsReady = true;
        npBtn.disabled = false;
        npBtn.textContent = '知 道 了';
        npBar.parentElement.style.opacity = '0';
      }
    };

    urls.forEach((u) => {
      const img = new Image();
      img.onload = tick;
      img.onerror = tick;
      img.src = u;
    });
  }

  const notice = document.getElementById('notice');

  function showNotice() {
    notice.hidden = false;
  }
  function hideNotice() {
    notice.hidden = true;
  }

  function reset() {
    S.i = 0; S.stars = 3; S.wrong = 0; S.locked = false;
    const sky = rollSky();
    showNotice();
    preloadAll(sky);
    renderStars(el.stars, 3);
    el.end.classList.remove('on');
    el.feed.className = 'feed';
    renderPerson();
  }

  document.querySelectorAll('.act').forEach((b) => {
    b.addEventListener('click', () => judge(b.dataset.a));
  });
  document.getElementById('feedNext').addEventListener('click', next);
  document.getElementById('again').addEventListener('click', reset);
  npBtn.addEventListener('click', () => { if (assetsReady) hideNotice(); });
  document.getElementById('noticeBtn').addEventListener('click', showNotice);
  notice.addEventListener('click', (e) => { if (e.target === notice && assetsReady) hideNotice(); });

  window.addEventListener('keydown', (e) => {
    if (!notice.hidden) {
      if (assetsReady && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) {
        e.preventDefault(); hideNotice();
      }
      return;
    }
    if (el.feed.classList.contains('on')) {
      if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); next(); }
      return;
    }
    const map = { Digit1:'left', Digit2:'right', Digit3:'center', Digit4:'stop' };
    if (map[e.code]) judge(map[e.code]);
  });

  reset();
})();
