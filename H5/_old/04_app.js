/* ============================================================
   今晚几点睡 · 交互主线
   状态：入睡时间 + 四道情景题疲惫值 → 通行证
   数据仅存在内存，刷新 / 重玩即清空
   ============================================================ */
(function () {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ------------------------------------------------------------
     数据
     ------------------------------------------------------------ */

  const TIMES = [
    { id: '2230', label: '22:30', note: '还能睡个好觉', dim: 0.03, glow: 0, base: 0, score: 0 },
    { id: '2300', label: '23:00', note: '还算规律', dim: 0.13, glow: 0.14, base: 0, score: 3 },
    { id: '0000', label: '00:00', note: '已经算熬夜了', dim: 0.27, glow: 0.36, base: 1, score: 6 },
    { id: '0100', label: '01:00', note: '深夜档', dim: 0.43, glow: 0.64, base: 2, score: 9 },
    { id: '0200', label: '02:00 以后', note: '天快亮了', dim: 0.57, glow: 0.92, base: 3, score: 12 }
  ];

  const QUESTIONS = [
    {
      scene: 'msg',
      q: '到点准备睡，朋友发来消息，你？',
      options: [
        { label: '聊两句就睡', fatigue: 0 },
        { label: '陪他多聊一会', fatigue: 1 },
        { label: '刷群消息顺便吃瓜', fatigue: 2 },
        { label: '开启长时间语音', fatigue: 3 }
      ]
    },
    {
      scene: 'video',
      q: '躺到床上，想起来短视频还没刷，你？',
      options: [
        { label: '放下手机闭眼休息', fatigue: 0 },
        { label: '刷 5 分钟就停',疲劳: 0, fatigue: 1 },
        { label: '越刷越停不下来', fatigue: 2 },
        { label: '点开长视频合集', fatigue: 3 }
      ]
    },
    {
      scene: 'think',
      q: '脑子里很多想法，翻来覆去睡不着，你？',
      options: [
        { label: '闭眼深呼吸放空', fatigue: 0 },
        { label: '拿手机查怎么入睡', fatigue: 1 },
        { label: '起来做点别的事', fatigue: 2 },
        { label: '干脆不睡了', fatigue: 3 }
      ]
    },
    {
      scene: 'game',
      q: '感觉有点困，但游戏 / 任务还差一点，你？',
      options: [
        { label: '直接下线睡觉', fatigue: 0 },
        { label: '打完这一把', fatigue: 1 },
        { label: '多玩几局', fatigue: 2 },
        { label: '通宵打完', fatigue: 3 }
      ]
    }
  ];

  const TIERS = {
    A: {
      key: 'A',
      tag: 'A 档 · 早睡达标',
      stamp: ['早睡', '守护者'],
      stampNote: '早睡达标',
      color: '#8dd3bb',
      consumption: '很低',
      comment: '你守住了今晚的睡眠节奏，身体得到充分休息，是很棒的睡眠守护者。'
    },
    B: {
      key: 'B',
      tag: 'B 档 · 需要调整',
      stamp: ['待调整', '作息'],
      stampNote: '需要调整',
      color: '#f9d89c',
      consumption: '中等',
      comment: '你原本打算早点休息，却被零碎小事拖住，身体已经悄悄积攒疲惫。'
    },
    C: {
      key: 'C',
      tag: 'C 档 · 熬夜预警',
      stamp: ['熬夜', '预警'],
      stampNote: '熬夜预警',
      color: '#d27676',
      consumption: '偏高',
      comment: '今晚一连串选择持续消耗精力，疲惫已经写在脸上，身体在提醒你停下来休息。'
    }
  };

  const LV_NAMES = ['精神饱满', '微微有点倦', '眼皮开始沉', '眼神开始发散', '疲惫到透支'];

  const state = {
    timeId: null,
    fatigue: 0,
    answers: [],
    qIndex: 0,
    level: 0,
    answering: false,
    createdAt: null,
    serial: 0,
    tier: 'A'
  };

  /* ------------------------------------------------------------
     缩放适配（桌面双机对照 / 移动端单机全屏）
     ------------------------------------------------------------ */

  const PHONE_W = 375;
  const PHONE_H = 667;
  const mobileQuery = window.matchMedia('(max-width: 900px)');

  function fitScale() {
    if (mobileQuery.matches) {
      document.documentElement.style.setProperty('--s', '1');
      return;
    }
    const head = $('.site-head');
    const headH = head ? head.getBoundingClientRect().height : 120;
    const availH = window.innerHeight - headH - 140;
    const availW = window.innerWidth - 110;
    const s = Math.min(1, availH / PHONE_H, availW / (PHONE_W * 2 + 64));
    document.documentElement.style.setProperty('--s', Math.max(0.5, s).toFixed(3));
  }

  /* ------------------------------------------------------------
     左：只读倡议流
     ------------------------------------------------------------ */

  function initLeft() {
    const scroller = $('#leftScroll');
    const dots = $$('#leftDots i');
    if (!scroller) return;

    const items = $$('.fade-item', scroller);
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) e.target.classList.add('in');
        });
      },
      { root: scroller, threshold: 0.35 }
    );
    items.forEach((el) => io.observe(el));
    // 首屏本身就在视口里的元素也补一次
    setTimeout(() => items.forEach((el) => {
      const r = el.getBoundingClientRect();
      const host = scroller.getBoundingClientRect();
      if (r.top < host.bottom && r.bottom > host.top) el.classList.add('in');
    }), 350);

    let ticking = false;
    scroller.addEventListener('scroll', () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const idx = clamp(Math.round(scroller.scrollTop / scroller.clientHeight), 0, dots.length - 1);
        dots.forEach((d, i) => d.classList.toggle('is-on', i === idx));
      });
    }, { passive: true });
  }

  /* ------------------------------------------------------------
     右：交互主线
     ------------------------------------------------------------ */

  const phone = $('#rightPhone');
  const screens = $$('.screen', phone);
  const timeGrid = $('#timeGrid');
  const timeHint = $('#timeHint');
  const btnToQuiz = $('#btnToQuiz');
  const moodChip = $('#moodChip');
  const bubble = $('#sceneBubble');
  const progressEl = $('#qProgress');
  const titleEl = $('#qTitle');
  const optionsEl = $('#qOptions');
  const energyFill = $('#energyFill');
  const toastEl = $('#toast');

  function showScreen(name) {
    phone.dataset.screen = name;
    screens.forEach((s) => s.classList.toggle('is-active', s.dataset.screen === name));
    const target = $(`.screen[data-screen="${name}"]`, phone);
    if (target) {
      const firstBtn = target.querySelector('button:not(:disabled)');
      if (firstBtn) firstBtn.blur();
    }
  }

  function calcLevel() {
    if (!state.timeId) return 0;
    const t = TIMES.find((x) => x.id === state.timeId);
    const extra = state.fatigue === 0 ? 0 : Math.min(3, Math.ceil(state.fatigue / 4));
    return clamp(t.base + extra, 0, 4);
  }

  function syncLevel() {
    state.level = calcLevel();
    phone.dataset.level = String(state.level);
    moodChip.innerHTML = '<i></i><span>状态 · ' + LV_NAMES[state.level] + '</span>';
    energyFill.style.width = Math.max(6, 100 - state.fatigue * 7) + '%';
  }

  function buildTimeGrid() {
    timeGrid.innerHTML = TIMES.map(
      (t) =>
        '<button class="time-opt" type="button" data-time="' + t.id + '" aria-pressed="false">' +
        '<b>' + t.label + '</b><span>' + t.note + '</span></button>'
    ).join('');
  }

  function selectTime(id) {
    const t = TIMES.find((x) => x.id === id);
    if (!t) return;
    state.timeId = id;
    phone.style.setProperty('--dim', String(t.dim));
    phone.style.setProperty('--glow', String(t.glow));
    $('#sbTime').textContent = t.label.replace(' 以后', '');

    $$('.time-opt', timeGrid).forEach((b) => {
      const on = b.dataset.time === id;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    const moodText = t.base === 0 && state.fatigue === 0 ? '今晚还算从容' : '夜晚开始变长了';
    timeHint.textContent = '选好了 ' + t.label + ' 上床，' + moodText + '，接下来会遇到这些小事';
    timeHint.classList.add('is-set');
    btnToQuiz.disabled = false;
    moodChip.classList.add('is-on');
    syncLevel();
  }

  /* 情景小插画 */
  const SCENES = {
    msg:
      '<svg viewBox="0 0 48 48" fill="none">' +
      '<rect x="7" y="11" width="25" height="17" rx="6" fill="#f9d89c" fill-opacity=".18" stroke="#f9d89c" stroke-width="1.6"/>' +
      '<circle cx="14" cy="19.5" r="1.5" fill="#f9d89c"/><circle cx="19.5" cy="19.5" r="1.5" fill="#f9d89c"/><circle cx="25" cy="19.5" r="1.5" fill="#f9d89c"/>' +
      '<rect x="19" y="24" width="22" height="14" rx="5.5" fill="#0f1626" stroke="#8dd3bb" stroke-width="1.6"/>' +
      '<path d="M24 30h12M24 34h8" stroke="#8dd3bb" stroke-width="1.6" stroke-linecap="round"/></svg>',
    video:
      '<svg viewBox="0 0 48 48" fill="none">' +
      '<rect x="12" y="6" width="24" height="36" rx="6" fill="#f9d89c" fill-opacity=".14" stroke="#f9d89c" stroke-width="1.6"/>' +
      '<rect x="15.5" y="10" width="17" height="24" rx="3.5" fill="#0f1626"/>' +
      '<path d="M21 18.5v7l6-3.5z" fill="#f9d89c"/>' +
      '<path d="M20 39.5h8" stroke="#f9d89c" stroke-width="1.8" stroke-linecap="round"/>' +
      '<path d="M33 33c2.5 2 2.5 5 0 7" stroke="#8dd3bb" stroke-width="1.6" stroke-linecap="round"/></svg>',
    think:
      '<svg viewBox="0 0 48 48" fill="none">' +
      '<path d="M20 39c-6 0-10-4.4-10-10 0-2.2.8-4.2 2-5.8-1.3-3.6.6-7.4 4-8.8 1.6-3 4.6-4.6 8-4.6 4.4 0 8 3 8.8 7 2.8 1.2 4.2 4 3.6 6.8 2.2 1.6 3.2 4.4 2 7-1 2.2-3.2 3.6-5.6 3.6" stroke="#f9d89c" stroke-width="1.7" stroke-linecap="round"/>' +
      '<path d="M24 19c3 0 5 3 3.4 5.6-1 1.6-3 2-4 3.4-1 1.4-.4 3-.4 3" stroke="#8dd3bb" stroke-width="1.7" stroke-linecap="round"/>' +
      '<circle cx="22.6" cy="34" r="1.4" fill="#8dd3bb"/></svg>',
    game:
      '<svg viewBox="0 0 48 48" fill="none">' +
      '<rect x="7" y="16" width="34" height="19" rx="9" fill="#f9d89c" fill-opacity=".14" stroke="#f9d89c" stroke-width="1.6"/>' +
      '<path d="M16 22v7M12.5 25.5h7" stroke="#f9d89c" stroke-width="1.8" stroke-linecap="round"/>' +
      '<circle cx="31" cy="23.5" r="1.9" fill="#8dd3bb"/><circle cx="35" cy="28" r="1.9" fill="#8dd3bb"/>' +
      '<path d="M18 10h12" stroke="#8dd3bb" stroke-width="1.6" stroke-linecap="round"/></svg>'
  };

  function setBubble(sceneKey) {
    bubble.innerHTML = SCENES[sceneKey] || '';
    bubble.classList.add('is-on');
  }

  function hideBubble() {
    bubble.classList.remove('is-on');
  }

  function renderQuestion() {
    const q = QUESTIONS[state.qIndex];
    titleEl.textContent = q.q;
    optionsEl.innerHTML = q.options
      .map(
        (o, i) =>
          '<button class="q-opt" type="button" data-i="' + i + '">' +
          '<span class="q-key">' + 'ABCD'[i] + '</span>' +
          '<span class="q-label">' + o.label + '</span>' +
          '<i class="q-arrow">›</i></button>'
      )
      .join('');
    progressEl.innerHTML = QUESTIONS.map(
      (_, i) => '<i class="' + (i < state.qIndex ? 'done' : i === state.qIndex ? 'on' : '') + '"></i>'
    ).join('');
    setBubble(q.scene);

    const sheet = $('.sheet--quiz', phone);
    sheet.classList.remove('swap');
    void sheet.offsetWidth;
    sheet.classList.add('swap');
  }

  function popFatigue(value) {
    const el = document.createElement('div');
    el.className = 'fatigue-pop';
    el.textContent = value > 0 ? '疲惫 +' + value : '疲惫 +0 · 稳住了';
    $('.scene', phone).appendChild(el);
    setTimeout(() => el.remove(), 1000);
  }

  async function chooseOption(btn, option) {
    if (state.answering) return;
    state.answering = true;

    btn.classList.add('is-chosen');
    $$('.q-opt', optionsEl).forEach((b) => b.classList.add('is-locked'));

    state.answers.push(option.fatigue);
    state.fatigue += option.fatigue;
    syncLevel();
    popFatigue(option.fatigue);

    await wait(600);
    state.answering = false;
    state.qIndex += 1;

    if (state.qIndex >= QUESTIONS.length) showResult();
    else renderQuestion();
  }

  /* ------------------------------------------------------------
     结果 / 通行证
     ------------------------------------------------------------ */

  function computeResult() {
    const t = TIMES.find((x) => x.id === state.timeId) || TIMES[0];
    const total = t.score + state.fatigue;
    let tier = 'A';
    if (t.score >= 9 || total >= 12) tier = 'C';
    else if (t.score >= 6 || total >= 6) tier = 'B';

    const stayedUp = state.answers.filter((v) => v > 0).length;
    const energy = clamp(100 - total * 4, 8, 100);

    return { time: t, total, tier, stayedUp, energy };
  }

  function fmtDate(d) {
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function showResult() {
    const res = computeResult();
    state.tier = res.tier;
    state.createdAt = new Date();
    state.serial = Math.floor(100000 + Math.random() * 899999);
    hideBubble();
    moodChip.classList.remove('is-on');

    const holder = $('#cardHolder');
    holder.innerHTML = buildCardSVG(cardData());
    showScreen('result');
  }

  function cardData() {
    const res = computeResult();
    const tier = TIERS[res.tier];
    const extra = res.stayedUp === 0
      ? '四道题里，你每次都放下了手机。'
      : '今晚有 ' + res.stayedUp + ' 次没能放下手机。';
    return {
      tier,
      timeLabel: res.time.label,
      consumption: tier.consumption,
      energy: res.energy,
      comment: tier.comment,
      extra,
      createdAt: state.createdAt || new Date(),
      serial: state.serial || 100000
    };
  }

  const FF = "'Source Han Sans SC','Noto Sans SC','PingFang SC','Hiragino Sans GB','Microsoft YaHei',sans-serif";
  const PUNCT = '，。、！？：；）」』…·—';

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function wrapText(text, max) {
    const chars = Array.from(text);
    const lines = [];
    let line = '';
    for (const ch of chars) {
      if (ch === '\n') { lines.push(line); line = ''; continue; }
      if (Array.from(line).length >= max && PUNCT.indexOf(ch) === -1) {
        lines.push(line);
        line = '';
      }
      line += ch;
    }
    if (line) lines.push(line);
    return lines;
  }

  function buildCardSVG(d) {
    const color = d.tier.color;
    const W = 600;
    const H = 830;
    const t = (x, y, s, opt) => {
      const o = opt || {};
      return (
        '<text x="' + x + '" y="' + y + '" font-family="' + FF + '" font-size="' + (o.size || 16) +
        '" font-weight="' + (o.weight || 400) + '" fill="' + (o.fill || '#f4f1eb') +
        '" text-anchor="' + (o.anchor || 'start') + '" letter-spacing="' + (o.spacing || 0) +
        '" opacity="' + (o.opacity == null ? 1 : o.opacity) + '">' + esc(s) + '</text>'
      );
    };
    const rows = [
      ['姓名', '你', 52, 210],
      ['预定入睡', d.timeLabel, 320, 210],
      ['夜间消耗', d.consumption, 52, 276],
      ['精力余量', d.energy + '%', 320, 276]
    ];
    const commentLines = wrapText(d.comment, 17);
    const barW = Math.round(504 * d.energy / 100);

    let out = '';
    out += '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">';
    out += '<defs>';
    out += '<linearGradient id="cardBg" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="#242f46"/><stop offset="1" stop-color="#141b29"/></linearGradient>';
    out += '<radialGradient id="cardGlow" cx="0.5" cy="0" r="0.8"><stop offset="0" stop-color="' + color + '" stop-opacity="0.24"/><stop offset="1" stop-color="' + color + '" stop-opacity="0"/></radialGradient>';
    out += '<linearGradient id="barFill" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="' + color + '" stop-opacity="0.55"/><stop offset="1" stop-color="' + color + '"/></linearGradient>';
    out += '</defs>';

    out += '<rect width="' + W + '" height="' + H + '" rx="28" fill="url(#cardBg)"/>';
    out += '<rect width="' + W + '" height="' + H + '" rx="28" fill="url(#cardGlow)"/>';
    out += '<rect x="2" y="2" width="596" height="826" rx="27" fill="none" stroke="' + color + '" stroke-width="3" opacity="0.85"/>';
    out += '<rect x="16" y="16" width="568" height="798" rx="20" fill="none" stroke="' + color + '" stroke-width="1" opacity="0.16"/>';

    out += t(48, 62, 'SLEEP PASS · 夜晚通行证', { size: 11, fill: '#8a95ab', spacing: 3 });
    out += t(552, 62, 'NO. ' + d.serial, { size: 11, fill: '#8a95ab', anchor: 'end', spacing: 1 });
    out += t(48, 114, '我的早睡通行证', { size: 35, weight: 700, fill: '#f4f1eb', spacing: 2 });

    out += '<rect x="48" y="132" width="164" height="28" rx="14" fill="' + color + '" fill-opacity="0.14" stroke="' + color + '" stroke-opacity="0.45"/>';
    out += t(130, 151, d.tier.tag, { size: 12.5, fill: color, anchor: 'middle', spacing: 1 });
    out += '<line x1="48" y1="188" x2="552" y2="188" stroke="#2e3a52" stroke-width="1.2"/>';

    rows.forEach((r) => {
      out += t(r[2], r[3], r[0], { size: 11.5, fill: '#7f8aa1', spacing: 2 });
      out += t(r[2], r[3] + 30, r[1], { size: 23, weight: 600, fill: '#f4f1eb' });
    });

    out += t(48, 356, '今晚的精力余量', { size: 11.5, fill: '#7f8aa1', spacing: 2 });
    out += t(552, 356, d.energy + '%', { size: 13, weight: 600, fill: color, anchor: 'end' });
    out += '<rect x="48" y="368" width="504" height="12" rx="6" fill="#2a3650"/>';
    if (barW > 6) out += '<rect x="48" y="368" width="' + barW + '" height="12" rx="6" fill="url(#barFill)"/>';

    out += '<line x1="48" y1="412" x2="552" y2="412" stroke="#2e3a52" stroke-width="1.2"/>';
    out += t(48, 446, '夜间评语', { size: 11.5, fill: '#7f8aa1', spacing: 2 });

    commentLines.forEach((line, i) => {
      out += t(48, 486 + i * 33, line, { size: 18, fill: '#dfe3ec' });
    });
    out += t(48, 486 + commentLines.length * 33 + 34, d.extra, { size: 12.5, fill: '#8b95ab' });

    // 印章
    out += '<g transform="translate(414 600) rotate(-10)">';
    out += '<rect width="132" height="132" rx="12" fill="' + color + '" fill-opacity="0.07"/>';
    out += '<rect width="132" height="132" rx="12" fill="none" stroke="' + color + '" stroke-width="4" opacity="0.8"/>';
    out += '<rect x="9" y="9" width="114" height="114" rx="6" fill="none" stroke="' + color + '" stroke-width="1.4" opacity="0.5"/>';
    out += t(66, 58, d.tier.stamp[0], { size: 25, weight: 700, fill: color, anchor: 'middle', spacing: 2, opacity: 0.92 });
    out += t(66, 92, d.tier.stamp[1], { size: 25, weight: 700, fill: color, anchor: 'middle', spacing: 2, opacity: 0.92 });
    out += t(66, 114, '· ' + d.tier.stampNote + ' ·', { size: 9, fill: color, anchor: 'middle', spacing: 1, opacity: 0.75 });
    out += '</g>';

    out += '<line x1="48" y1="742" x2="552" y2="742" stroke="#2e3a52" stroke-width="1.2"/>';
    out += t(48, 776, '生成时间 ' + fmtDate(d.createdAt), { size: 11.5, fill: '#7f8aa1' });
    out += t(552, 776, '今晚几点睡 · 左右对照实验', { size: 11, fill: '#6d788f', anchor: 'end' });

    out += '</svg>';
    return out;
  }

  /* ------------------------------------------------------------
     分享
     ------------------------------------------------------------ */

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('is-on');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toastEl.classList.remove('is-on'), 2400);
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  async function shareCard() {
    const btn = $('#btnShare');
    btn.disabled = true;
    const d = cardData();
    const svg = buildCardSVG(d);
    const svgUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));

    try {
      const img = await loadImage(svgUrl);
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = 600 * scale;
      canvas.height = 830 * scale;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0d1220';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const png = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!png) throw new Error('toBlob failed');

      const name = '早睡通行证-' + d.timeLabel.replace(/\s+/g, '') + '.png';
      let shared = false;

      if (typeof File === 'function' && navigator.canShare) {
        const file = new File([png], name, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({
              files: [file],
              title: '我的早睡通行证',
              text: '今晚几点睡 · 我的通行证是「' + d.tier.stamp.join('') + '」'
            });
            shared = true;
          } catch (err) {
            if (err && err.name === 'AbortError') {
              btn.disabled = false;
              return;
            }
          }
        }
      }

      if (!shared) {
        const url = URL.createObjectURL(png);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        toast('通行证图片已生成，请查看下载');
      }
    } catch (err) {
      console.error(err);
      toast('生成分享图失败，请再试一次');
    } finally {
      URL.revokeObjectURL(svgUrl);
      btn.disabled = false;
    }
  }

  /* ------------------------------------------------------------
     重置
     ------------------------------------------------------------ */

  function resetAll() {
    state.timeId = null;
    state.fatigue = 0;
    state.answers = [];
    state.qIndex = 0;
    state.level = 0;
    state.answering = false;
    state.createdAt = null;
    state.serial = 0;
    state.tier = 'A';

    phone.style.setProperty('--dim', '0.03');
    phone.style.setProperty('--glow', '0');
    phone.dataset.level = '0';
    phone.classList.remove('lamp-dim');
    $('#sbTime').textContent = '23:00';

    $$('.time-opt', timeGrid).forEach((b) => {
      b.classList.remove('is-active');
      b.setAttribute('aria-pressed', 'false');
    });
    btnToQuiz.disabled = true;
    timeHint.textContent = '选一个时间，看看今晚会变成什么样';
    timeHint.classList.remove('is-set');
    moodChip.classList.remove('is-on');
    hideBubble();
    optionsEl.innerHTML = '';
    titleEl.textContent = '';
    progressEl.innerHTML = '';
    energyFill.style.width = '100%';
    $('#cardHolder').innerHTML = '';

    showScreen('start');
  }

  /* ------------------------------------------------------------
     绑定
     ------------------------------------------------------------ */

  function initRight() {
    buildTimeGrid();

    $('#btnStart').addEventListener('click', () => {
      phone.classList.add('lamp-dim');
      setTimeout(() => showScreen('time'), 320);
    });

    timeGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('.time-opt');
      if (!btn) return;
      selectTime(btn.dataset.time);
    });

    btnToQuiz.addEventListener('click', () => {
      if (!state.timeId) return;
      state.qIndex = 0;
      renderQuestion();
      showScreen('quiz');
    });

    optionsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.q-opt');
      if (!btn) return;
      const q = QUESTIONS[state.qIndex];
      const opt = q && q.options[Number(btn.dataset.i)];
      if (!opt) return;
      chooseOption(btn, opt);
    });

    $('#btnReplay').addEventListener('click', resetAll);
    $('#btnShare').addEventListener('click', shareCard);

    // 移动端左右切换
    $$('.mb-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const view = btn.dataset.view;
        document.body.dataset.view = view;
        $$('.mb-btn').forEach((b) => {
          const on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
      });
    });
  }

  /* ------------------------------------------------------------
     启动
     ------------------------------------------------------------ */

  fitScale();
  initLeft();
  initRight();
  syncLevel();

  window.addEventListener('resize', fitScale);
  if (mobileQuery.addEventListener) mobileQuery.addEventListener('change', fitScale);
})();
