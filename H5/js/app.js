/* ============================================================
   今晚几点睡 · 交互主线
   入睡时间决定夜里的剧本：早睡线 / 深夜线 / 通宵线
   每个选择都会真实推进时钟、改变主角状态与结局
   数据只存在内存，刷新 / 重玩即清空
   ============================================================ */
(function () {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const p2 = (n) => String(n).padStart(2, '0');

  const fmtClock = (mins) => {
    const m = ((mins % 1440) + 1440) % 1440;
    return p2(Math.floor(m / 60)) + ':' + p2(m % 60);
  };

  const fmtSpan = (mins) => {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (!h) return m + 'm';
    return m ? h + 'h' + m + 'm' : h + 'h';
  };

  /* ------------------------------------------------------------
     时间与剧本
     ------------------------------------------------------------ */

  const TIMES = [
    { id: '2230', label: '22:30', note: '还来得及', start: 1350, dim: 0.03, glow: 0, base: 0, band: 'early' },
    { id: '2300', label: '23:00', note: '还算规律', start: 1380, dim: 0.12, glow: 0.12, base: 0, band: 'early' },
    { id: '0000', label: '00:00', note: '已经熬夜', start: 1440, dim: 0.26, glow: 0.34, base: 1, band: 'late' },
    { id: '0100', label: '01:00', note: '深夜档', start: 1500, dim: 0.42, glow: 0.62, base: 2, band: 'late' },
    { id: '0200', label: '02:00 以后', note: '天快亮了', start: 1560, dim: 0.56, glow: 0.9, base: 3, band: 'dawn' }
  ];

  const BAND_LABEL = {
    early: '早睡线 · 还来得及',
    late: '深夜线 · 已经过点',
    dawn: '通宵线 · 天快亮了'
  };

  const SCRIPTS = {
    /* ---------------- 22:30 / 23:00 早睡线 ---------------- */
    early: [
      {
        scene: 'assets/chat.jpg',
        place: '卧室',
        sceneNote: '手机震了一下',
        chapter: '手机先响了',
        title: '朋友发来「还没睡？」，你？',
        options: [
          { label: '回一句「明天聊」，把手机扣下', cost: 2, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你回了四个字，然后把手机翻扣在床头。房间安静下来，睡意正好接上。' },
          { label: '陪他聊十分钟', cost: 12, fatigue: 1, branch: 'social', kicker: '深夜社交', text: '十分钟很快过去。你又多问了一句「后来呢」，聊天框还亮着。' },
          { label: '干脆语音聊一会儿', cost: 30, fatigue: 2, branch: 'social', kicker: '深夜社交', text: '语音接通，从近况聊到从前。你笑着，时间在耳麦里悄悄翻页。' },
          { label: '拉他一起开黑', cost: 60, fatigue: 3, branch: 'game', kicker: '再来一局', text: '「就一把。」你打开了游戏，朋友的声音混进耳机，睡意被排在队伍后面。' }
        ]
      },
      {
        scene: 'assets/video.jpg',
        place: '被窝',
        sceneNote: '短视频自动播放',
        chapter: '短视频比睡意更近',
        title: '躺下前，短视频推来一条，你？',
        options: [
          { label: '直接锁屏，把手机放远', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你把手机放到够不到的地方，屏幕朝下。黑暗重新变得柔软。' },
          { label: '看完这条就睡', cost: 10, fatigue: 1, branch: 'feed', kicker: '信息流', text: '这条看完了，下一条已经开始。你说的「就睡」被自动播放接走。' },
          { label: '让推荐自动播下去', cost: 28, fatigue: 2, branch: 'feed', kicker: '信息流', text: '推荐页像没有尽头的走廊，你一条接一条走进去，忘了原本要去睡觉。' },
          { label: '点开长视频合集', cost: 55, fatigue: 3, branch: 'feed', kicker: '信息流', text: '进度条长得像今晚剩下的时间。你往被子里缩了缩，准备把它看完。' }
        ]
      },
      {
        scene: 'assets/thoughts.jpg',
        place: '床上',
        sceneNote: '灯已经关了',
        chapter: '脑子还亮着',
        title: '熄灯后，脑子开始算明天的安排，你？',
        options: [
          { label: '把念头写下来，明天再说', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你在心里给每件事都贴了「明天」，然后闭上眼睛。呼吸慢下来。' },
          { label: '拿手机查「怎么快速入睡」', cost: 15, fatigue: 1, branch: 'mind', kicker: '思绪支线', text: '你搜了第一个问题，又点开第二个回答。屏幕的光照着你的脸，答案越看越多。' },
          { label: '起身收拾一下房间', cost: 28, fatigue: 2, branch: 'mind', kicker: '思绪支线', text: '你叠好衣服、摆正椅子，给自己找了一件又一件小事。房间整齐了，睡意却没回来。' },
          { label: '索性开灯做点事', cost: 50, fatigue: 3, branch: 'mind', kicker: '思绪支线', text: '「反正也睡不着。」你打开灯，把这一夜当成白天来用。' }
        ]
      },
      {
        scene: 'assets/game.jpg',
        place: '书桌',
        sceneNote: '游戏还开着',
        chapter: '还差最后一局',
        title: '睡前最后一局，还差一点通关，你？',
        options: [
          { label: '退出游戏，关灯', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你退出游戏，把「明天再打」留在存档里。床铺重新变得柔软。' },
          { label: '打完这一把', cost: 12, fatigue: 1, branch: 'game', kicker: '再来一局', text: '这一把打完，结算界面又弹出新的任务。你顺手点开，想着「再来一次就睡」。' },
          { label: '连开三局', cost: 32, fatigue: 2, branch: 'game', kicker: '再来一局', text: '三局过去，你越打越清醒。屏幕里的光把房间照成一小块白天。' },
          { label: '通宵推到天亮', cost: 80, fatigue: 3, branch: 'game', kicker: '再来一局', text: '你决定推到天亮。窗外的天色，开始替你数着时间。' }
        ]
      }
    ],

    /* ---------------- 00:00 / 01:00 深夜线 ---------------- */
    late: [
      {
        scene: 'assets/thoughts.jpg',
        place: '床上',
        sceneNote: '翻来覆去',
        chapter: '脑子还没关机',
        title: '躺下很久了，脑子却开始回放今天，你？',
        options: [
          { label: '闭眼数呼吸，让念头过去', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你不再追着念头跑，只数自己的呼吸。房间里的声音一层层退远。' },
          { label: '拿手机翻聊天记录', cost: 15, fatigue: 1, branch: 'mind', kicker: '思绪支线', text: '你从头翻起今天的对话，想找出哪一句说错了。屏幕越翻越亮。' },
          { label: '起来喝水、走两圈', cost: 25, fatigue: 2, branch: 'mind', kicker: '思绪支线', scene: 'assets/kitchen.jpg', text: '你走到客厅，喝了半杯水，又顺手打开了电视。回来时反而更清醒。' },
          { label: '干脆刷手机等困意', cost: 55, fatigue: 3, branch: 'feed', kicker: '信息流', text: '你决定用手机「等困意」。推荐页很配合，一条接一条，困意始终没来。' }
        ]
      },
      {
        scene: 'assets/chat.jpg',
        place: '被窝',
        sceneNote: '有人还在线',
        chapter: '有人还在线',
        title: '手机亮了一下，是还在线的朋友，你？',
        options: [
          { label: '不回，翻个身', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你看了一眼，把手机扣回去。那条消息留在明天，也留在未读里。' },
          { label: '回一句「明天聊」', cost: 4, fatigue: 1, branch: 'calm', kicker: '放下手机', text: '你回了四个字就放下手机。对方没有再来消息，房间重新安静。' },
          { label: '陪他聊到困', cost: 20, fatigue: 2, branch: 'social', kicker: '深夜社交', text: '你们聊起最近的事，一个话题接一个话题。困意来了，又被下一句逗笑赶走。' },
          { label: '语音连麦到深夜', cost: 45, fatigue: 3, branch: 'social', kicker: '深夜社交', text: '耳机里一直是他的声音。你们说「就聊十分钟」，然后时针又走了一格。' }
        ]
      },
      {
        scene: 'assets/video.jpg',
        place: '床上',
        sceneNote: '自动播放下一条',
        chapter: '信息流没有尽头',
        title: '短视频自动播到了下一条，你？',
        options: [
          { label: '退出 App，锁屏', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你按灭屏幕，把手机塞到枕头旁边够不到的地方。' },
          { label: '再看两条', cost: 12, fatigue: 1, branch: 'feed', kicker: '信息流', text: '两条之后又出现两条。你划得很快，却一条也没记住。' },
          { label: '一边看一边搜同款', cost: 30, fatigue: 2, branch: 'feed', kicker: '信息流', text: '你从视频跳到搜索，又从搜索跳进新的视频。路线越来越长。' },
          { label: '让合集一直播下去', cost: 60, fatigue: 3, branch: 'feed', kicker: '信息流', text: '合集列表自动续上，像一条没有车站的夜路。你跟着它一直走。' }
        ]
      },
      {
        scene: 'assets/game.jpg',
        place: '书桌',
        sceneNote: '夜间活动弹出',
        chapter: '最后一把',
        title: '游戏弹出夜间活动，只差最后一把，你？',
        options: [
          { label: '关掉游戏', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你点了退出，桌面回到安静的壁纸。屏幕暗下去的一刻，你松了口气。' },
          { label: '打完这一把', cost: 15, fatigue: 1, branch: 'game', kicker: '再来一局', text: '这一把赢得漂亮，活动进度又往前跳了一格。你盯着那一格看了很久。' },
          { label: '把活动肝完', cost: 40, fatigue: 2, branch: 'game', kicker: '再来一局', text: '你算了一下，再打几把就能拿满奖励。于是又开了一局。' },
          { label: '干脆打到天亮', cost: 85, fatigue: 3, branch: 'game', kicker: '再来一局', text: '你把闹钟往后调了调，决定今晚不回床了。窗帘缝里透进一点灰。' }
        ]
      }
    ],

    /* ---------------- 02:00 以后 通宵线 ---------------- */
    dawn: [
      {
        scene: 'assets/video.jpg',
        place: '被窝',
        sceneNote: '视频还在播',
        chapter: '眼睛已经很涩',
        title: '眼睛发涩，视频还在自动播放，你？',
        options: [
          { label: '关掉屏幕，闭眼休息', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你把手机按灭，房间一下子黑透。眼睛闭上时，酸胀感慢慢退下去。' },
          { label: '听完这一条就睡', cost: 10, fatigue: 1, branch: 'feed', kicker: '信息流', text: '这一条听完，下一条的封面更吸引人。你的手指比脑子先动了。' },
          { label: '继续刷，反正睡不着', cost: 35, fatigue: 2, branch: 'feed', kicker: '信息流', text: '你告诉自己「反正也睡不着」。屏幕的光在脸上晃，时间被刷成一格一格。' },
          { label: '点开下一部剧', cost: 70, fatigue: 3, branch: 'feed', kicker: '信息流', text: '片头曲响起来，你往枕头里陷了陷。你知道天亮前大概看不完。' }
        ]
      },
      {
        scene: 'assets/game.jpg',
        place: '书桌',
        sceneNote: '又开了一局',
        chapter: '再赢一把',
        title: '你想着再赢一把就睡，结果又开了一局，你？',
        options: [
          { label: '退出游戏，把手机放远', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你点了退出，把手机推到桌子另一头。房间终于只剩下电脑的风扇声。' },
          { label: '打完这把真的睡', cost: 15, fatigue: 1, branch: 'game', kicker: '再来一局', text: '这把打完，你的段位涨了一点。你盯着结算页，犹豫要不要再确认一次。' },
          { label: '连赢两把，停不下来', cost: 40, fatigue: 2, branch: 'game', kicker: '再来一局', text: '手感正好，你舍不得停。胜利的提示音一声接一声，睡意被彻底盖住。' },
          { label: '反正天快亮了，通宵', cost: 80, fatigue: 3, branch: 'game', kicker: '再来一局', text: '你拉开窗帘，天边已经有一线浅蓝。你决定把这局当作今晚的最后一局。' }
        ]
      },
      {
        scene: 'assets/window-sunrise.jpg',
        place: '窗边',
        sceneNote: '天边开始泛白',
        chapter: '天开始亮了',
        title: '窗外开始泛白，你盯着天花板，想起很多事，你？',
        options: [
          { label: '把念头放下，试着睡一会儿', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你侧过身，把脸埋进枕头。天要亮了，但还来得及睡一小会儿。' },
          { label: '拿手机记下来', cost: 15, fatigue: 1, branch: 'mind', kicker: '思绪支线', text: '你打开备忘录，把刚才的念头一条条记下。写着写着，又想起更多。' },
          { label: '起来看日出', cost: 30, fatigue: 2, branch: 'mind', kicker: '思绪支线', scene: 'assets/window-sunrise.jpg', text: '你走到窗边，看天色从灰蓝变成浅金。身体很累，眼睛却舍不得眨。' },
          { label: '干脆起床开始今天', cost: 50, fatigue: 3, branch: 'mind', kicker: '思绪支线', text: '你洗了把脸，把窗帘彻底拉开。今天提前开始了，代价是昨晚没有结束。' }
        ]
      },
      {
        scene: 'assets/chat.jpg',
        place: '床上',
        sceneNote: '朋友发来消息',
        chapter: '有人问你还没睡',
        title: '朋友发来「你还没睡？」，你？',
        options: [
          { label: '回完就放下手机', cost: 5, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你回了句「马上睡」，然后把手机放到一边。天亮了，但你终于躺下了。' },
          { label: '回一句「马上睡」', cost: 8, fatigue: 1, branch: 'calm', kicker: '放下手机', text: '「马上」这两个字，你今晚已经说过好几次。这次你决定算数。' },
          { label: '聊到日出', cost: 35, fatigue: 2, branch: 'social', kicker: '深夜社交', text: '你们从熬夜聊到早饭，窗外的光一点点铺进来。你一点也不困了。' },
          { label: '约好一起吃早饭，继续聊', cost: 60, fatigue: 3, branch: 'social', kicker: '深夜社交', text: '你们干脆约了早饭。挂掉消息时，天已经亮透了，这一夜就这样过去。' }
        ]
      }
    ]
  };

  const ROUTES = {
    calm: { name: '自律线', color: '#8dd3bb', ending: '今晚你没有把时间交给屏幕，睡意被好好接住了。' },
    social: { name: '深夜社交线', color: '#f9d89c', ending: '今晚的灯，是对话框替你留的。' },
    feed: { name: '信息流线', color: '#7fb6e8', ending: '你不是不想睡，只是下一条永远更吸引人。' },
    mind: { name: '思绪线', color: '#b9a7f2', ending: '身体躺下了，脑子还在赶路。' },
    game: { name: '再来一局线', color: '#e8938f', ending: '你以为只差一把，其实差的是一整夜。' }
  };

  const TIERS = {
    A: {
      key: 'A',
      tag: 'A 档 · 早睡达标',
      stamp: ['早睡', '守护者'],
      stampNote: '早睡达标',
      color: '#8dd3bb',
      consumption: '很低',
      comment: '今晚守住了睡眠节奏，身体得到好好休息，是很棒的睡眠守护者。'
    },
    B: {
      key: 'B',
      tag: 'B 档 · 需要调整',
      stamp: ['待调整', '作息'],
      stampNote: '需要调整',
      color: '#f9d89c',
      consumption: '中等',
      comment: '你试着想早点睡，但还是被琐事拖住，身体已经悄悄发出疲惫信号。'
    },
    C: {
      key: 'C',
      tag: 'C 档 · 熬夜预警',
      stamp: ['熬夜', '预警'],
      stampNote: '熬夜预警',
      color: '#d27676',
      consumption: '偏高',
      comment: '今晚的选择持续透支精力，疲惫已经写在脸上，身体在提醒你该休息了。'
    }
  };

  const LV_NAMES = ['精神饱满', '微微有点倦', '眼皮开始沉', '眼神开始发散', '疲惫到透支'];

  /* 终章收尾：按时间段各写一段，把最后一题接进结果页 */
  const FINALE = {
    sleep: {
      kicker: '终章 · 睡着了',
      title: '你终于睡着了',
      line: '你把手机放远，被子盖住肩膀。呼吸慢下来，这一晚到此为止。'
    },
    early: {
      kicker: '终章 · 夜很稳',
      title: '这一晚，收得很稳',
      line: '你没有追着时间跑，时间也放过了你。床铺在暗处等着，睡意准时赴约。'
    },
    late: {
      kicker: '终章 · 深夜合眼',
      title: '夜很深，你终于合眼',
      line: '夜被拖长了一截，但你还是把自己还给了床。窗外的黑，慢慢安静下来。'
    },
    dawn: {
      kicker: '终章 · 天亮了',
      title: '天亮了，一夜过去',
      line: '你亲眼看着夜变成早晨。窗帘缝里的光越来越亮，这一夜的故事到此为止。'
    }
  };

  /* 深夜续题池：核心 4 题之后，只要没睡就一直问到 06:00 天亮 */
  const CONT = {
    /* ---------------- 早睡线 · 续 ---------------- */
    early: [
      {
        scene: 'assets/desk.jpg',
        place: '书桌',
        sceneNote: '台灯还开着',
        chapter: '灯还开着',
        title: '你回到书桌前，台灯还亮着，你？',
        options: [
          { label: '关掉台灯，回床上睡觉', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你按灭台灯，房间暗下来。被窝还是温的，睡意重新找了回来。' },
          { label: '把白天没做完的事做完', cost: 35, fatigue: 2, branch: 'mind', kicker: '思绪支线', text: '你打开电脑，想把手头的事收个尾。事情一件接一件，夜被切成小块。' },
          { label: '顺手刷一会儿消息', cost: 45, fatigue: 2, branch: 'feed', kicker: '信息流', text: '你坐在台灯下刷消息，一条接一条。灯光边界外，房间黑得更彻底。' },
          { label: '干脆写点东西', cost: 70, fatigue: 3, branch: 'mind', kicker: '思绪支线', text: '你摊开本子写起来，越写越清醒。等抬起头，夜已经换了一层颜色。' }
        ]
      },
      {
        scene: 'assets/low-battery.jpg',
        place: '被窝',
        sceneNote: '手机快没电了',
        chapter: '电量只剩一点',
        title: '手机弹出低电量提醒，还剩 8%，你？',
        options: [
          { label: '正好，充电睡觉', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你把手机插上充电器，翻了个身。黑暗像被子一样盖下来。' },
          { label: '边充边看一会儿', cost: 40, fatigue: 2, branch: 'feed', kicker: '信息流', scene: 'assets/low-battery.jpg', text: '你插着充电线继续刷。线不够长，你往插座的方向挪了挪。' },
          { label: '趁没电前再回几个消息', cost: 50, fatigue: 2, branch: 'social', kicker: '深夜社交', text: '你赶在关机前把消息回完，对方却回了你更多。' },
          { label: '插上电，开一局游戏', cost: 75, fatigue: 3, branch: 'game', kicker: '再来一局', text: '电量不是问题，你连上电源又开了一局。' }
        ]
      },
      {
        scene: 'assets/chat.jpg',
        place: '被窝',
        sceneNote: '群消息 99+',
        chapter: '群聊还很热闹',
        title: '深夜群里聊得正欢，还有人在起哄，你？',
        options: [
          { label: '开免打扰，睡觉', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你开了免打扰，把手机扣下。热闹是他们的，被窝是你的。' },
          { label: '冒个泡再走', cost: 30, fatigue: 1, branch: 'social', kicker: '深夜社交', text: '你发了个表情包，大家立刻把你捞进话题里。' },
          { label: '跟着聊到散场', cost: 55, fatigue: 2, branch: 'social', kicker: '深夜社交', text: '话题换了一个又一个，散场时间一推再推。' },
          { label: '把表情包斗到底', cost: 80, fatigue: 3, branch: 'social', kicker: '深夜社交', text: '表情包大战持续进行，你笑到脸酸，睡意被彻底清空。' }
        ]
      },
      {
        scene: 'assets/game.jpg',
        place: '书桌',
        sceneNote: '还差一颗星',
        chapter: '差一颗星',
        title: '段位还差一颗星就晋级，你？',
        options: [
          { label: '明天再冲，先睡', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你把段位留在差一星的地方。游戏会等你的，睡眠不会。' },
          { label: '再打一把', cost: 35, fatigue: 2, branch: 'game', kicker: '再来一局', text: '一把定胜负。赢了，还想再上一星；输了，更想打回来。' },
          { label: '打到晋级为止', cost: 65, fatigue: 3, branch: 'game', kicker: '再来一局', text: '晋级像吊在眼前的胡萝卜，你一把接一把地追。' },
          { label: '喊上队友通宵上分', cost: 90, fatigue: 3, branch: 'game', kicker: '再来一局', text: '队伍齐了，语音里全是精神的声音。今晚的目标从睡觉变成了上分。' }
        ]
      },
      {
        scene: 'assets/alarm-clock.jpg',
        place: '卧室',
        sceneNote: '闹钟显示夜很深',
        chapter: '闹钟还没响',
        title: '你瞄了眼闹钟，深夜才过一半，你？',
        options: [
          { label: '不看了，睡', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你把闹钟转过去，闭上眼睛。夜还长，刚好够睡一觉。' },
          { label: '把闹钟再往后调', cost: 30, fatigue: 1, branch: 'mind', kicker: '思绪支线', scene: 'assets/alarm-clock.jpg', text: '你把起床时间往后挪了挪，给自己找了一个再熬一会儿的理由。' },
          { label: '起来上个厕所，顺便看手机', cost: 45, fatigue: 2, branch: 'feed', kicker: '信息流', text: '说好只上洗手间，回来时手机已经亮在你手里。' },
          { label: '反正睡不够，干脆不睡了', cost: 70, fatigue: 3, branch: 'mind', kicker: '思绪支线', text: '你算了一下剩余睡眠时间，索性放弃。夜晚被你正式续期。' }
        ]
      },
      {
        scene: 'assets/thoughts.jpg',
        place: '床上',
        sceneNote: '明天的事浮上来',
        chapter: '明天排着队',
        title: '明天要做的事一件件浮出来，你？',
        options: [
          { label: '留在脑子里，明早再说', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你决定放过自己。明天的事，明天自然会来。' },
          { label: '拿手机记进备忘录', cost: 30, fatigue: 1, branch: 'mind', kicker: '思绪支线', text: '你一条条记下来，记完又想起更多，屏幕一直没暗。' },
          { label: '把计划重新排一遍', cost: 55, fatigue: 2, branch: 'mind', kicker: '思绪支线', text: '你反复调整顺序，像在排一个永远排不完的队。' },
          { label: '干脆现在就开始做', cost: 80, fatigue: 3, branch: 'mind', kicker: '思绪支线', text: '你爬起来打开电脑。今晚不睡了，提前开工。' }
        ]
      }
    ],

    /* ---------------- 深夜线 · 续 ---------------- */
    late: [
      {
        scene: 'assets/living-room.jpg',
        place: '客厅',
        sceneNote: '客厅灯没关',
        chapter: '灯还没关',
        title: '你走到客厅，发现灯还开着，你？',
        options: [
          { label: '关灯，回房睡', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你关了灯，屋子黑下来。你摸回床上，像把今晚轻轻合上。' },
          { label: '坐着发会儿呆', cost: 30, fatigue: 1, branch: 'mind', kicker: '思绪支线', scene: 'assets/living-room.jpg', text: '你坐在沙发上发呆，脑子里的事一件件浮起来。' },
          { label: '打开电视当背景音', cost: 50, fatigue: 2, branch: 'feed', kicker: '信息流', scene: 'assets/living-room.jpg', text: '电视里放着不认识的节目，你窝在沙发里，一集接一集。' },
          { label: '干脆开始收拾屋子', cost: 75, fatigue: 3, branch: 'mind', kicker: '思绪支线', text: '你开始收拾，越收越有精神。等停下来，天已经有点不一样了。' }
        ]
      },
      {
        scene: 'assets/video.jpg',
        place: '被窝',
        sceneNote: '收藏夹里全是没看的',
        chapter: '收藏夹还没清',
        title: '你点开收藏夹，里面攒了一堆没看的视频，你？',
        options: [
          { label: '关掉，明天再看', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '收藏夹不会跑。你锁了屏，把「明天」留给它们。' },
          { label: '清掉一两个', cost: 35, fatigue: 2, branch: 'feed', kicker: '信息流', text: '你点开第一个，又点开第二个。收藏夹越清越长。' },
          { label: '按播放顺序一直看', cost: 60, fatigue: 2, branch: 'feed', kicker: '信息流', text: '播放列表自动前进，你跟着它走，忘了时间也忘了困。' },
          { label: '从最长的那条看起', cost: 85, fatigue: 3, branch: 'feed', kicker: '信息流', text: '你选了最长的一条，进度条几乎没怎么动过。' }
        ]
      },
      {
        scene: 'assets/thoughts.jpg',
        place: '床上',
        sceneNote: '越躺越清醒',
        chapter: '越躺越清醒',
        title: '躺回去反而更清醒了，你？',
        options: [
          { label: '闭眼数呼吸，总能睡着的', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你数着呼吸，不去管脑子里的声音。不知数到第几次，睡着了。' },
          { label: '听一会儿白噪音', cost: 25, fatigue: 1, branch: 'mind', kicker: '思绪支线', text: '你戴上耳机听雨声，听着听着又刷起了手机。' },
          { label: '起来做点拉伸', cost: 40, fatigue: 2, branch: 'mind', kicker: '思绪支线', text: '你在地板上拉伸，身体松开了，睡意却不知去了哪里。' },
          { label: '干脆不睡了，规划明天', cost: 65, fatigue: 3, branch: 'mind', kicker: '思绪支线', text: '你坐起来列明天的计划，一条条写下去，像在给今晚办交接。' }
        ]
      },
      {
        scene: 'assets/chat.jpg',
        place: '被窝',
        sceneNote: '树洞时间',
        chapter: '深夜树洞',
        title: '你点开那个平时不说话的群，有人正在倒苦水，你？',
        options: [
          { label: '划走，睡觉', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你退出群聊，把手机放远。别人的夜交给别人，你的夜交给自己。' },
          { label: '听他说完', cost: 30, fatigue: 1, branch: 'social', kicker: '深夜社交', text: '你默默看大家安慰他，自己也打了一段话，又删掉了。' },
          { label: '一起聊到大家都去睡', cost: 55, fatigue: 2, branch: 'social', kicker: '深夜社交', text: '话匣子打开了，你也开始说自己的事。群里的人一个个下线。' },
          { label: '开语音陪他聊聊', cost: 80, fatigue: 3, branch: 'social', kicker: '深夜社交', text: '语音接起来，你们聊了很多。挂断时，天边已经不那么黑了。' }
        ]
      },
      {
        scene: 'assets/computer-desk.jpg',
        place: '书桌',
        sceneNote: '电脑还开着',
        chapter: '电脑还没关',
        title: '电脑屏保亮着，里面还有没关的页面，你？',
        options: [
          { label: '关机，睡', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你点了关机，风扇声停下。房间重新变得安静。' },
          { label: '把没关的页面都看一遍', cost: 35, fatigue: 2, branch: 'feed', kicker: '信息流', scene: 'assets/computer-desk.jpg', text: '你从第一个标签页开始，一个一个看过去，又点开了新的。' },
          { label: '顺便整理一下文件', cost: 50, fatigue: 2, branch: 'mind', kicker: '思绪支线', scene: 'assets/computer-desk.jpg', text: '文件越理越乱，你重新分类，时间在文件夹里悄悄流走。' },
          { label: '看一集剧再睡', cost: 70, fatigue: 3, branch: 'feed', kicker: '信息流', scene: 'assets/computer-desk.jpg', text: '片头曲一响，你就知道「一集」大概率不是一集。' }
        ]
      },
      {
        scene: 'assets/sky-moon.jpg',
        place: '卧室',
        sceneNote: '月亮不见了',
        chapter: '月亮下班了',
        title: '你掀开窗帘，月亮已经偏西，你？',
        options: [
          { label: '放下窗帘，睡', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你把窗帘拉好，月光和心事一起关在窗外。' },
          { label: '看一会儿夜空', cost: 30, fatigue: 1, branch: 'mind', kicker: '思绪支线', text: '你站在窗边看天，星星很少，但你一直站着。' },
          { label: '拍张照发动态', cost: 45, fatigue: 2, branch: 'social', kicker: '深夜社交', text: '你发了一张夜空，配了句「还有人没睡吗」，然后开始等回复。' },
          { label: '站到月亮完全落山', cost: 65, fatigue: 2, branch: 'mind', kicker: '思绪支线', text: '你就这么看着，直到月亮从楼顶沉下去。' }
        ]
      }
    ],

    /* ---------------- 通宵线 · 续 ---------------- */
    dawn: [
      {
        scene: 'assets/morning-room.jpg',
        place: '床上',
        sceneNote: '天快亮了',
        chapter: '天快亮了',
        title: '天快亮了，你还没睡，你？',
        options: [
          { label: '抓紧睡两小时', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你拉上窗帘，给自己留最后一点黑暗。睡一会儿是一会儿。' },
          { label: '再刷到天亮', cost: 40, fatigue: 2, branch: 'feed', kicker: '信息流', text: '你想着「刷到亮就睡」，手指和眼睛都没停下来。' },
          { label: '起来等日出', cost: 50, fatigue: 2, branch: 'mind', kicker: '思绪支线', text: '你干脆坐起来，等着天一点点亮。夜在窗外，慢慢退场。' },
          { label: '冲个澡，干脆通宵', cost: 70, fatigue: 3, branch: 'mind', kicker: '思绪支线', scene: 'assets/bathroom.jpg', text: '热水冲走最后一点睡意。你决定把今天提前开始。' }
        ]
      },
      {
        scene: 'assets/video.jpg',
        place: '被窝',
        sceneNote: '早间直播开播了',
        chapter: '早间直播',
        title: '深夜直播结束，早间直播开播了，你？',
        options: [
          { label: '关掉，眯一会儿', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你退出直播间，闭上眼睛。哪怕只剩一会儿，也算睡过。' },
          { label: '看主播收工', cost: 30, fatigue: 1, branch: 'feed', kicker: '信息流', text: '主播说再见，你顺着推荐又进了下一个直播间。' },
          { label: '跟着早间场继续看', cost: 55, fatigue: 2, branch: 'feed', kicker: '信息流', text: '早间场的节奏不一样，但你还是一路看到了天色变亮。' },
          { label: '把录播也刷一遍', cost: 80, fatigue: 3, branch: 'feed', kicker: '信息流', text: '直播看完还有录播。你把进度条拖回去，又看了一遍。' }
        ]
      },
      {
        scene: 'assets/game.jpg',
        place: '书桌',
        sceneNote: '凌晨冲榜',
        chapter: '凌晨冲榜',
        title: '榜单凌晨刷新，还差一点点就能进榜，你？',
        options: [
          { label: '算了，睡吧', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你把榜单关掉。名次是虚的，困意是真的。' },
          { label: '再冲一把试试', cost: 35, fatigue: 2, branch: 'game', kicker: '再来一局', text: '你把这一把当成最后一搏，赢了想守，输了想追。' },
          { label: '冲进榜为止', cost: 60, fatigue: 3, branch: 'game', kicker: '再来一局', text: '名次每跳一格，你就多一把理由。窗外已经泛起白光。' },
          { label: '组织凌晨车队', cost: 85, fatigue: 3, branch: 'game', kicker: '再来一局', text: '凌晨的车队最难等，也最热闹。你们一路打到天光大亮。' }
        ]
      },
      {
        scene: 'assets/street-morning.jpg',
        place: '窗边',
        sceneNote: '有人约你晨跑',
        chapter: '有人约晨跑',
        title: '朋友约你六点晨跑，你回消息的这会儿，你？',
        options: [
          { label: '回绝，补个觉', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你回了「改天」，把手机静音。晨跑改天再说，睡一会儿是现在的事。' },
          { label: '说再看情况', cost: 25, fatigue: 1, branch: 'social', kicker: '深夜社交', text: '你没答应也没拒绝，继续有一搭没一搭地聊着。' },
          { label: '答应，然后继续聊', cost: 45, fatigue: 2, branch: 'social', kicker: '深夜社交', text: '你答应了晨跑，却还握着手机，和对方聊起昨晚的事。' },
          { label: '干脆出门一起吃早饭', cost: 70, fatigue: 3, branch: 'social', kicker: '深夜社交', scene: 'assets/street-morning.jpg', text: '你们约在街口见面。你换上衣服出门，天已经大亮。' }
        ]
      },
      {
        scene: 'assets/morning-room.jpg',
        place: '床上',
        sceneNote: '天光越来越亮',
        chapter: '光在催你',
        title: '天光越来越亮，像在催你睡觉，你？',
        options: [
          { label: '拉窗帘，投降', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你把窗帘拉死，房间重归黑暗。投降有时候是最舒服的选择。' },
          { label: '拿枕头挡住眼睛', cost: 35, fatigue: 1, branch: 'mind', kicker: '思绪支线', text: '你抱着枕头挡住光，却挡不住已经清醒的脑子。' },
          { label: '和天亮较劲，再撑一会儿', cost: 55, fatigue: 2, branch: 'mind', kicker: '思绪支线', text: '你盯着越来越亮的窗帘，赌这一夜到底怎么收场。' },
          { label: '起床晒一会儿太阳', cost: 75, fatigue: 3, branch: 'mind', kicker: '思绪支线', scene: 'assets/window-sunrise.jpg', text: '你拉开窗帘让阳光进来。既然没睡成，至少晒晒太阳。' }
        ]
      },
      {
        scene: 'assets/morning-room.jpg',
        place: '窗边',
        sceneNote: '鸟开始叫了',
        chapter: '鸟开始叫了',
        title: '窗外的鸟开始叫，你还没睡，你？',
        options: [
          { label: '数着鸟叫睡觉', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你把鸟叫当成白噪音，一声声数着，慢慢沉下去。' },
          { label: '录一段鸟叫', cost: 35, fatigue: 1, branch: 'mind', kicker: '思绪支线', text: '你举着手机录鸟叫，录完又回放，回放完又录。' },
          { label: '开窗听一会儿', cost: 50, fatigue: 2, branch: 'mind', kicker: '思绪支线', scene: 'assets/window-sunrise.jpg', text: '清晨的风灌进来，你靠在窗边，清醒得不像熬了一夜。' },
          { label: '出门走走', cost: 70, fatigue: 3, branch: 'mind', kicker: '思绪支线', scene: 'assets/street-morning.jpg', text: '你套上外套出门。街上已经有卖早点的，你决定先吃再想睡觉。' }
        ]
      }
    ]
  };

  /* 天亮题：续题池也用完后，天快亮时的最后几题（时间代价更大） */
  const DEEP = {
    early: [
      {
        scene: 'assets/morning-room.jpg',
        place: '卧室',
        sceneNote: '窗帘透进一点光',
        chapter: '窗帘漏光了',
        title: '窗帘缝里漏进天光，你还没睡，你？',
        options: [
          { label: '拉严窗帘，睡', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你把窗帘拉严，房间重新黑下来。这是最后的机会了。' },
          { label: '看着天色发一会儿呆', cost: 40, fatigue: 2, branch: 'mind', kicker: '思绪支线', text: '你盯着那一道光，从灰蓝看到发白，脑子里什么也没想。' },
          { label: '爬起来喝水，顺便看手机', cost: 55, fatigue: 2, branch: 'feed', kicker: '信息流', text: '你到厨房喝水，顺手点开手机。等放下水杯，天已经亮了一半。' },
          { label: '起床洗漱，把今天提前过', cost: 80, fatigue: 3, branch: 'mind', kicker: '思绪支线', scene: 'assets/bathroom.jpg', text: '你索性起床洗漱。镜子里的人有点憔悴，但今天已经开始了。' }
        ]
      },
      {
        scene: 'assets/thoughts.jpg',
        place: '床上',
        sceneNote: '脑子嗡嗡响',
        chapter: '脑子快没电了',
        title: '你有点头晕，可就是不想睡，你？',
        options: [
          { label: '闭眼，什么都别想', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你闭上眼，把嗡嗡响的脑子交给枕头。' },
          { label: '继续想刚才没想完的事', cost: 35, fatigue: 2, branch: 'mind', kicker: '思绪支线', text: '那个念头又回来了，你追着它，一圈一圈地绕。' },
          { label: '起来冲杯热牛奶', cost: 45, fatigue: 1, branch: 'mind', kicker: '思绪支线', scene: 'assets/kitchen.jpg', text: '牛奶很烫，你小口小口喝，顺便又拿起手机。' },
          { label: '刷点提神的内容', cost: 65, fatigue: 3, branch: 'feed', kicker: '信息流', text: '你专挑刺激的内容看，越看越精神，也越看越累。' }
        ]
      },
      {
        scene: 'assets/game.jpg',
        place: '书桌',
        sceneNote: '天光已经进屋',
        chapter: '天都进来了',
        title: '天光照进房间，游戏还在运行，你？',
        options: [
          { label: '退出，睡觉', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你退出游戏，天光替你把夜交了班。' },
          { label: '把每日任务做完', cost: 40, fatigue: 2, branch: 'game', kicker: '再来一局', text: '每日任务刷新了，你决定做完再走。新的一天又有了新的任务。' },
          { label: '匹配一把醒醒神', cost: 60, fatigue: 3, branch: 'game', kicker: '再来一局', text: '你说这是醒神局。匹配成功的一刻，你比白天还清醒。' },
          { label: '把周常也清了', cost: 85, fatigue: 3, branch: 'game', kicker: '再来一局', text: '反正天都亮了，你把能清的都清了，像在给熬夜收尾。' }
        ]
      },
      {
        scene: 'assets/video.jpg',
        place: '被窝',
        sceneNote: '首页全是早安内容',
        chapter: '首页在说早安',
        title: '首页开始推送早安视频，你？',
        options: [
          { label: '关了，晚安（早安）', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你把手机按灭，和这个错乱的早晨说晚安。' },
          { label: '把晚间的补完再看早间', cost: 45, fatigue: 2, branch: 'feed', kicker: '信息流', text: '你决定先把没看完的看完，早安内容排到了后面。' },
          { label: '顺着早安视频刷下去', cost: 65, fatigue: 2, branch: 'feed', kicker: '信息流', text: '早安视频一条接一条，你从夜里刷进了清晨。' },
          { label: '把感兴趣的都看完', cost: 90, fatigue: 3, branch: 'feed', kicker: '信息流', text: '你点进一个合集又一个合集，窗外的天彻底亮了。' }
        ]
      }
    ],

    late: [
      {
        scene: 'assets/morning-room.jpg',
        place: '卧室',
        sceneNote: '天边发青',
        chapter: '天边发青',
        title: '窗外的黑变成青色，你还没睡，你？',
        options: [
          { label: '拉窗帘，睡', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你拉上窗帘，把最后一点青色挡在外面。' },
          { label: '起来看天', cost: 40, fatigue: 2, branch: 'mind', kicker: '思绪支线', scene: 'assets/window-sunrise.jpg', text: '你走到窗边，看天色一点点变淡，像在给夜晚送行。' },
          { label: '拍照发给朋友', cost: 55, fatigue: 2, branch: 'social', kicker: '深夜社交', text: '你拍下天边的青色发过去，朋友居然秒回了。' },
          { label: '边看边等日出', cost: 80, fatigue: 3, branch: 'mind', kicker: '思绪支线', text: '你决定看完日出再睡，这一等，天就全亮了。' }
        ]
      },
      {
        scene: 'assets/chat.jpg',
        place: '被窝',
        sceneNote: '早班的人上线了',
        chapter: '早班的人来了',
        title: '群里出现早起打卡的人，你？',
        options: [
          { label: '睡觉，不打了', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你没有加入打卡。你的班，是睡觉。' },
          { label: '跟着打个卡', cost: 35, fatigue: 1, branch: 'social', kicker: '深夜社交', text: '你若无其事地发了打卡，假装自己也早起。' },
          { label: '聊两句再睡', cost: 55, fatigue: 2, branch: 'social', kicker: '深夜社交', text: '两句变成十句，你聊着聊着，把睡觉忘了。' },
          { label: '加入他们的晨间话题', cost: 75, fatigue: 3, branch: 'social', kicker: '深夜社交', text: '你认真参与晨间话题，用通宵的清醒冒充早起的精神。' }
        ]
      },
      {
        scene: 'assets/video.jpg',
        place: '被窝',
        sceneNote: '通宵场主播下播',
        chapter: '最后一个主播下播',
        title: '你关注的最后一个主播也要下播了，你？',
        options: [
          { label: '好，一起收工', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '主播下班，你也下班。这个班，早该结束了。' },
          { label: '看录播续上', cost: 45, fatigue: 2, branch: 'feed', kicker: '信息流', text: '直播结束还有录播。你把没看的部分拖回去补上。' },
          { label: '换别的直播间', cost: 60, fatigue: 2, branch: 'feed', kicker: '信息流', text: '你滑进另一个直播间，新的主播、新的热闹。' },
          { label: '自己刷到天亮', cost: 80, fatigue: 3, branch: 'feed', kicker: '信息流', text: '没有主播了，就刷短视频。你一个人把天亮刷了出来。' }
        ]
      },
      {
        scene: 'assets/thoughts.jpg',
        place: '床上',
        sceneNote: '身体开始报警',
        chapter: '身体先抗议了',
        title: '心口有点发紧，眼睛发胀，你？',
        options: [
          { label: '睡觉，命要紧', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你终于听了一回身体的话，躺平，闭眼。' },
          { label: '起来喝点水缓缓', cost: 35, fatigue: 1, branch: 'mind', kicker: '思绪支线', scene: 'assets/kitchen.jpg', text: '你灌下半杯水，缓了缓，又坐回床上玩手机。' },
          { label: '搜一下「熬夜会怎样」', cost: 55, fatigue: 2, branch: 'mind', kicker: '思绪支线', text: '搜索结果一条比一条吓人，你划过去，继续熬夜。' },
          { label: '安慰自己「年轻没事」', cost: 75, fatigue: 3, branch: 'mind', kicker: '思绪支线', text: '你把不适归咎于巧合，用最老套的理由说服自己继续。' }
        ]
      }
    ],

    dawn: [
      {
        scene: 'assets/window-sunrise.jpg',
        place: '窗边',
        sceneNote: '天快全亮',
        chapter: '天快全亮了',
        title: '天快全亮了，你还是没睡，你？',
        options: [
          { label: '认输，睡', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你举起双手认输，钻进被子。输给天亮，不丢人。' },
          { label: '站着等天亮透', cost: 40, fatigue: 2, branch: 'mind', kicker: '思绪支线', scene: 'assets/window-sunrise.jpg', text: '你站在窗边，等最后一点夜色退干净。' },
          { label: '把昨晚的事想一遍', cost: 55, fatigue: 2, branch: 'mind', kicker: '思绪支线', text: '你把这一夜从头过了一遍，像在给没睡的夜晚复盘。' },
          { label: '开始今天的计划', cost: 70, fatigue: 3, branch: 'mind', kicker: '思绪支线', text: '你把昨晚的计划翻出来，决定直接开始今天。' }
        ]
      },
      {
        scene: 'assets/morning-room.jpg',
        place: '卧室',
        sceneNote: '房间发白',
        chapter: '房间发白',
        title: '窗帘已经挡不住光了，你？',
        options: [
          { label: '蒙头睡', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你把头埋进被子，在小小的黑暗里睡过去。' },
          { label: '把窗帘拉死', cost: 30, fatigue: 1, branch: 'mind', kicker: '思绪支线', text: '你把遮光布拉死，房间暗下来，你却已经毫无睡意。' },
          { label: '索性开窗透透气', cost: 50, fatigue: 2, branch: 'mind', kicker: '思绪支线', text: '你打开窗，清晨的空气灌满房间。你彻底醒了。' },
          { label: '换衣服出门', cost: 75, fatigue: 3, branch: 'mind', kicker: '思绪支线', text: '你换上衣服出门，和早起的城市打了个照面。' }
        ]
      },
      {
        scene: 'assets/video.jpg',
        place: '被窝',
        sceneNote: '早高峰资讯',
        chapter: '早高峰来了',
        title: '手机开始推早高峰资讯，你？',
        options: [
          { label: '静音，睡', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你关掉声音，让早高峰的喧嚣与你无关。' },
          { label: '听听新闻', cost: 35, fatigue: 1, branch: 'feed', kicker: '信息流', text: '你一条条听完早间新闻，像在给新的一天做预习。' },
          { label: '刷资讯到上班时间', cost: 55, fatigue: 2, branch: 'feed', kicker: '信息流', text: '资讯越刷越多，你干脆以没睡的身份刷到了上班点。' },
          { label: '顺手回几条工作消息', cost: 75, fatigue: 3, branch: 'social', kicker: '深夜社交', text: '你回了工作消息，大家夸你起得早。你没敢说没睡。' }
        ]
      },
      {
        scene: 'assets/chat.jpg',
        place: '床上',
        sceneNote: '妈妈发来消息',
        chapter: '妈妈的消息',
        title: '天亮了，妈妈发来消息问睡没睡，你？',
        options: [
          { label: '回「睡了」，然后真睡', cost: 0, fatigue: 0, branch: 'calm', kicker: '放下手机', text: '你回了「睡了」，然后真的去睡。这大概是今晚最好的收尾。' },
          { label: '聊两句家常', cost: 40, fatigue: 1, branch: 'social', kicker: '深夜社交', text: '你和妈妈聊起家常，聊着聊着，困意反而上来了。' },
          { label: '和妈妈视频', cost: 60, fatigue: 2, branch: 'social', kicker: '深夜社交', text: '视频接通，妈妈一眼看出你熬夜了，数落了你几句。' },
          { label: '起床去买早饭', cost: 80, fatigue: 3, branch: 'social', kicker: '深夜社交', scene: 'assets/street-morning.jpg', text: '你干脆起床，下楼买了豆浆油条，拍给妈妈看。' }
        ]
      }
    ]
  };

  const state = {
    timeId: null,
    band: null,
    startClock: 0,
    clock: 0,
    cost: 0,
    fatigue: 0,
    answers: [],
    qIndex: 0,
    level: 0,
    answering: false,
    entering: false,
    createdAt: null,
    serial: 0,
    tier: 'A',
    endedBy: null
  };

  /* ------------------------------------------------------------
     缩放适配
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
    const availH = window.innerHeight - headH - 148;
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

    setTimeout(() => {
      const host = scroller.getBoundingClientRect();
      items.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.top < host.bottom && r.bottom > host.top) el.classList.add('in');
      });
    }, 350);

    let ticking = false;
    scroller.addEventListener(
      'scroll',
      () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
          ticking = false;
          const idx = clamp(Math.round(scroller.scrollTop / scroller.clientHeight), 0, dots.length - 1);
          dots.forEach((d, i) => d.classList.toggle('is-on', i === idx));
        });
      },
      { passive: true }
    );
  }

  /* ------------------------------------------------------------
     右：交互主线
     ------------------------------------------------------------ */

  const phone = $('#rightPhone');
  const screens = $$('.screen', phone);
  const sceneA = $('#sceneA');
  const sceneB = $('#sceneB');
  const timeGrid = $('#timeGrid');
  const timeHint = $('#timeHint');
  const btnToQuiz = $('#btnToQuiz');
  const moodChip = $('#moodChip');
  const qStep = $('#qStep');
  const qSceneText = $('#qSceneText');
  const qBranch = $('#qBranch');
  const titleEl = $('#qTitle');
  const optionsEl = $('#qOptions');
  const energyFill = $('#energyFill');
  const sbTime = $('#sbTime');
  const railFill = $('#railFill');
  const railDot = $('#railDot');
  const railLabel = $('#railLabel');
  const ghostClock = $('#ghostClock');
  const chapterEl = $('#chapter');
  const chapterNo = $('#chapterNo');
  const chapterTitle = $('#chapterTitle');
  const chapterSub = $('#chapterSub');
  const beatKicker = $('#beatKicker');
  const beatMeta = $('#beatMeta');
  const beatText = $('#beatText');
  const beatSheet = $('#beatSheet');
  const btnBeatNext = $('#btnBeatNext');
  const toastEl = $('#toast');

  let topLayer = sceneA;
  sceneA.dataset.src = 'assets/lv0.jpg';

  function preload(src) {
    const img = new Image();
    img.src = src;
  }

  /* 只预热"马上要用"的图：本题、本题四个选项、下一题 */
  function warmUp(i) {
    const q = questionAt(i);
    if (!q) return;
    preload(q.scene);
    q.options.forEach((o) => o.scene && preload(o.scene));
    const next = questionAt(i + 1);
    if (next) {
      preload(next.scene);
      next.options.forEach((o) => o.scene && preload(o.scene));
    }
  }

  const DAY_SCENES = [
    'assets/morning-room.jpg',
    'assets/window-sunrise.jpg',
    'assets/street-morning.jpg',
    'assets/kitchen.jpg',
    'assets/bathroom.jpg'
  ];

  function setScene(src) {
    if (!src || topLayer.dataset.src === src) return;
    const incoming = topLayer === sceneA ? sceneB : sceneA;
    incoming.style.backgroundImage = 'url("' + src + '")';
    incoming.dataset.src = src;
    incoming.classList.add('is-on');
    topLayer.classList.remove('is-on');
    topLayer = incoming;

    // 晨光/白天场景不再套夜间暗色遮罩，否则图会被压黑
    phone.classList.toggle('is-daylight', DAY_SCENES.indexOf(src) >= 0);
  }

  const levelSrc = () => 'assets/lv' + state.level + '.jpg';
  const script = () => SCRIPTS[state.band] || SCRIPTS.early;

  /* 取第 i 题：核心 4 题 → 续题池 → 天亮题。
     第 5 幕起按幕数抬高"最低时间消耗"，避免靠小代价选项无限磨题；
     题目池用尽后进入循环，标题与场景标记轮次。 */
  const costFloor = (i) => (i < 4 ? 0 : 8 + (i - 4) * 7);

  function questionAt(i) {
    const core = script();
    let q;
    let round = 0;

    if (i < core.length) {
      q = core[i];
    } else {
      const cont = CONT[state.band] || [];
      const deep = DEEP[state.band] || [];
      const ci = i - core.length;
      if (ci < cont.length) {
        q = cont[ci];
      } else {
        if (!deep.length) return null;
        const di = ci - cont.length;
        round = Math.floor(di / deep.length);
        q = deep[di % deep.length];
      }
    }

    const floor = costFloor(i);
    // 05:00 之后再用夜景卧室图会和"天亮了"的文案打架，统一换成晨光卧室
    let scene = q.scene;
    if (scene === 'assets/room.jpg' && state.clock >= 1740) scene = 'assets/morning-room.jpg';

    return {
      scene: scene,
      place: q.place,
      sceneNote: round > 0 ? q.sceneNote + ' · 又熬了一轮' : q.sceneNote,
      chapter: round > 0 ? q.chapter + '（第 ' + (round + 1) + ' 轮）' : q.chapter,
      title: q.title,
      options: q.options.map((o) =>
        o.cost > 0 && o.cost < floor ? Object.assign({}, o, { cost: floor }) : o
      )
    };
  }

  function showScreen(name) {
    phone.dataset.screen = name;
    screens.forEach((s) => s.classList.toggle('is-active', s.dataset.screen === name));
    const target = $('.screen[data-screen="' + name + '"]', phone);
    if (target) {
      const firstBtn = target.querySelector('button:not(:disabled)');
      if (firstBtn) firstBtn.blur();
    }
  }

  /* ---------- 时钟 ---------- */

  function updateClockUI() {
    const clock = state.clock || state.startClock || 1380;
    sbTime.textContent = fmtClock(clock);
    ghostClock.textContent = fmtClock(clock);

    const from = 1320; // 22:00
    const to = 1800; // 06:00
    const pct = clamp(((clock - from) / (to - from)) * 100, 0, 100);
    railFill.style.width = pct + '%';
    railDot.style.left = pct + '%';

    const left = to - clock;
    if (left <= 0) {
      railLabel.textContent = '天已经亮了';
    } else {
      railLabel.textContent = '距天亮 ' + fmtSpan(left);
    }
    phone.classList.toggle('is-after-midnight', clock >= 1440);
  }

  function setClock(mins, animate) {
    state.clock = mins;
    updateClockUI();
    if (animate) {
      sbTime.classList.remove('is-tick');
      void sbTime.offsetWidth;
      sbTime.classList.add('is-tick');
    }
  }

  function syncLevel() {
    const t = TIMES.find((x) => x.id === state.timeId);
    const base = t ? t.base : 0;
    const late = state.clock >= 1620 ? 1 : 0; // 03:00 之后再沉一级
    state.level = clamp(base + Math.floor(state.fatigue / 3) + late, 0, 4);
    phone.dataset.level = String(state.level);

    const label = $('span', moodChip);
    if (label) label.textContent = '状态 · ' + LV_NAMES[state.level];
    const dot = $('i', moodChip);
    if (dot) {
      dot.classList.toggle('is-tired', state.level >= 2 && state.level < 4);
      dot.classList.toggle('is-spent', state.level >= 4);
    }
    energyFill.style.width = energyPct() + '%';
  }

  function energyPct() {
    const delay = clamp(state.clock - state.startClock, 0, 600);
    return clamp(Math.round(100 - delay * 0.26 - state.fatigue * 1.6), 3, 100);
  }

  /* ---------- 时间选择 ---------- */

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
    state.band = t.band;
    state.startClock = t.start;
    state.clock = t.start;
    phone.dataset.band = t.band;
    phone.style.setProperty('--dim', String(t.dim));
    phone.style.setProperty('--glow', String(t.glow));

    $$('.time-opt', timeGrid).forEach((b) => {
      const on = b.dataset.time === id;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    timeHint.textContent = '选好了 ' + t.label + ' 上床 · ' + BAND_LABEL[t.band];
    timeHint.classList.add('is-set');
    btnToQuiz.disabled = false;
    moodChip.classList.add('is-on');

    syncLevel();
    updateClockUI();
    setScene(levelSrc());

    // 预热：人物状态图（支线片段的背景）与两条收尾图
    [0, 1, 2, 3, 4].forEach((l) => preload('assets/lv' + l + '.jpg'));
    preload('assets/cover.jpg');
    preload('assets/morning-room.jpg');
    preload('assets/sky-moon.jpg');
  }

  /* ---------- 题目 / 幕间 ---------- */

  function dominantRoute() {
    const score = {};
    state.answers.forEach((a) => {
      if (a.branch === 'calm') return;
      score[a.branch] = (score[a.branch] || 0) + Math.max(a.cost, 1);
    });
    let best = 'calm';
    let max = 0;
    ['social', 'feed', 'mind', 'game'].forEach((k) => {
      if ((score[k] || 0) >= max && (score[k] || 0) > 0) {
        max = score[k];
        best = k;
      }
    });
    return ROUTES[best];
  }

  function renderQuestion() {
    const q = questionAt(state.qIndex);
    if (!q) return;

    qStep.textContent = '第 ' + (state.qIndex + 1) + ' 幕';
    const leftMin = 1800 - state.clock;
    if (leftMin > 0) {
      qStep.textContent += ' · 距天亮 ' + fmtSpan(leftMin);
    } else {
      qStep.textContent = '第 ' + (state.qIndex + 1) + ' 幕 · 天已经亮了';
    }
    qSceneText.textContent = fmtClock(state.clock) + ' · ' + q.place + ' · ' + q.sceneNote;
    titleEl.textContent = q.title;

    if (state.answers.length) {
      const route = dominantRoute();
      qBranch.textContent = '正在走向 · ' + route.name;
      qBranch.removeAttribute('hidden');
      qBranch.style.setProperty('--route', route.color);
    } else {
      qBranch.textContent = '';
      qBranch.setAttribute('hidden', '');
    }

    optionsEl.innerHTML = q.options
      .map(
        (o, i) =>
          '<button class="q-opt" type="button" data-i="' + i + '" data-branch="' + o.branch + '">' +
          '<span class="q-key">' + 'ABCD'[i] + '</span>' +
          '<span class="q-label">' + o.label + '</span>' +
          '<span class="q-cost">' + (o.cost ? '+' + o.cost + ' 分' : '不花时间') + '</span>' +
          '<i class="q-arrow">›</i></button>'
      )
      .join('');

    // 预热：本题场景 + 本题选项场景 + 下一题，避免转场闪白
    warmUp(state.qIndex);

    setScene(q.scene);
    energyFill.style.width = energyPct() + '%';
  }

  async function enterQuestion(i) {
    if (state.entering) return;
    state.entering = true;
    state.qIndex = i;

    renderQuestion();
    showScreen('quiz');

    const q = questionAt(i);
    if (!q) return;
    chapterNo.textContent = '第 ' + (i + 1) + ' 幕';
    chapterTitle.textContent = q.chapter;
    chapterSub.textContent = fmtClock(state.clock) + ' · ' + q.place + ' · ' + q.sceneNote;
    chapterEl.classList.remove('is-on');
    void chapterEl.offsetWidth;
    chapterEl.classList.add('is-on');

    await wait(1250);
    chapterEl.classList.remove('is-on');
    await wait(220);
    state.entering = false;
  }

  function popFatigue(value) {
    const el = document.createElement('div');
    el.className = 'fatigue-pop';
    el.textContent = value > 0 ? '疲惫 +' + value : '疲惫 +0 · 稳住了';
    $('.screen.is-active', phone).appendChild(el);
    setTimeout(() => el.remove(), 1000);
  }

  function threadText(opt) {
    const prev = state.answers[state.answers.length - 2];
    if (!prev) return '';
    const short = cut(prev.label, 10);
    if (prev.branch === opt.branch && opt.branch !== 'calm') return '「' + short + '」之后，这条线又续上了。';
    if (prev.branch === 'calm' && opt.branch === 'calm') return '「' + short + '」之后，你又稳稳地接住了睡意。';
    if (prev.branch === 'calm' && opt.branch !== 'calm') return '刚才的克制没撑太久，「' + short + '」之后你又拿起了手机。';
    if (prev.branch !== 'calm' && opt.branch === 'calm') return '你把刚才那条线按下暂停，重新接回睡觉。';
    return '你换了个方式继续醒着。';
  }

  function beatFor(opt) {
    const q = questionAt(state.qIndex);
    let text = threadText(opt) + opt.text;
    if (opt.cost >= 50) text += ' 房间里的光从暖黄变成冷白，时间被悄悄抽走。';
    if (state.level >= 4) text += ' 你揉了揉眼睛，视线有点发花。';
    if (state.clock >= 1740) text += ' 天已经亮了，房间被晨光泡得发白。';
    else if (state.clock >= 1710) text += ' 窗外的天，已经透出一点灰白。';
    return {
      kicker: '支线 · ' + opt.kicker,
      meta: '第 ' + (state.qIndex + 1) + ' 幕 · ' + fmtClock(state.clock) + ' · ' + q.place + ' · 这一下花掉 ' + opt.cost + ' 分钟',
      text
    };
  }

  function showBeat(opt) {
    const beat = beatFor(opt);
    const route = ROUTES[opt.branch] || ROUTES.calm;
    beatSheet.style.setProperty('--accent', route.color);
    beatKicker.textContent = beat.kicker;
    beatKicker.style.color = route.color;
    beatMeta.textContent = beat.meta;
    beatText.textContent = beat.text;
    btnBeatNext.textContent = state.endedBy ? '看今晚怎么结束' : '继续';

    beatSheet.style.animation = 'none';
    void beatSheet.offsetWidth;
    beatSheet.style.animation = '';

    showScreen('beat');
  }

  async function chooseOption(btn, option) {
    if (state.answering || state.entering) return;
    state.answering = true;

    btn.classList.add('is-chosen');
    $$('.q-opt', optionsEl).forEach((b) => b.classList.add('is-locked'));

    // 分时按"真实走过的分钟"记，跨过 06:00 时不会多算
    const before = state.clock;
    setClock(Math.min(before + option.cost, 1800), true);
    const spent = state.clock - before;

    state.cost += spent;
    state.fatigue += option.fatigue;
    state.answers.push({
      label: option.label,
      cost: spent,
      fatigue: option.fatigue,
      branch: option.branch,
      clock: state.clock,
      q: state.qIndex
    });

    const maxRounds = 18; // 兜底：最多 18 幕，超过一律按天亮结算
    if (option.branch === 'calm') state.endedBy = 'sleep';
    else if (state.clock >= 1800 || state.answers.length >= maxRounds) state.endedBy = 'dawn';
    else state.endedBy = null;

    syncLevel();
    setScene(option.scene || levelSrc());
    popFatigue(option.fatigue);

    await wait(700);
    state.answering = false;
    showBeat(Object.assign({}, option, { cost: spent }));
  }

  /* ---------- 结果 / 通行证 ---------- */

  function computeResult() {
    const t = TIMES.find((x) => x.id === state.timeId) || TIMES[0];
    const delay = Math.max(0, state.clock - state.startClock);
    let tier = 'A';
    if (delay > 60 || state.fatigue >= 10) tier = 'C';
    else if (delay > 10 || state.fatigue >= 4) tier = 'B';

    const stayedUp = state.answers.filter((v) => v.fatigue > 0).length;
    let route = dominantRoute();
    // 早早收手、也没怎么熬：就算前几幕刷过手机，也按守住作息算
    if (state.endedBy === 'sleep' && stayedUp <= 1 && delay <= 30) route = ROUTES.calm;
    return { time: t, tier, route, stayedUp, energy: energyPct(), delay, rounds: state.answers.length };
  }

  function fmtDate(d) {
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
  }

  /* ---------- 终章 ---------- */

  /* 收尾场景：熬到天亮用晨光卧室（整夜空着的床），夜里合眼用月夜，守住作息用安睡图 */
  function endingScene() {
    if (state.endedBy === 'dawn') return 'assets/morning-room.jpg';
    if (state.endedBy === 'sleep' && computeResult().route === ROUTES.calm) return 'assets/cover.jpg';
    return 'assets/sky-moon.jpg';
  }

  function showFinale(f) {
    const res = computeResult();
    const route = res.route;
    let f2;
    if (state.endedBy === 'dawn') f2 = FINALE.dawn;
    else if (state.band === 'dawn') f2 = FINALE.sleep;
    else f2 = f || FINALE[state.band] || FINALE.early;

    $('#finaleKicker').textContent = f2.kicker + ' · 正在走向「' + route.name + '」';
    $('#finaleKicker').style.color = route.color;
    $('#finaleTitle').textContent = f2.title;
    $('#finaleSub').textContent =
      (state.endedBy === 'dawn' ? fmtClock(state.clock) + ' 天亮 · 一夜没睡' : fmtClock(state.clock) + ' 合眼') +
      ' · 熬掉 ' + res.delay + ' 分钟 · 共 ' + res.rounds + ' 幕';
    $('#finaleLine').textContent = f2.line + ' ' + route.ending;

    const shown = state.answers.slice(-6);
    const recap = $('#finaleRecap');
    recap.innerHTML = shown
      .map((a) => {
        const c = (ROUTES[a.branch] || ROUTES.calm).color;
        return (
          '<div class="recap-row" style="--rc:' + c + '">' +
          '<span class="recap-time">' + fmtClock(a.clock) + '</span>' +
          '<span class="recap-dot"></span>' +
          '<span class="recap-label">' + esc(cut(a.label, 16)) + '</span>' +
          '<span class="recap-cost">' + (a.cost ? '+' + a.cost + ' 分' : '不花时间') + '</span>' +
          '</div>'
        );
      })
      .join('');

    const sheet = $('.sheet--finale', phone);
    if (sheet) sheet.style.setProperty('--accent', route.color);
    phone.dataset.band = state.endedBy === 'dawn' ? 'dawn' : state.band || 'early';
    setScene(endingScene());
    moodChip.classList.remove('is-on');
    showScreen('finale');
  }

  async function enterFinale() {
    if (state.entering) return;
    state.entering = true;

    const f2 = state.endedBy === 'dawn' ? FINALE.dawn : state.band === 'dawn' ? FINALE.sleep : FINALE[state.band] || FINALE.early;
    chapterNo.textContent = '终章';
    chapterTitle.textContent = f2.title;
    chapterSub.textContent =
      fmtClock(state.clock) + (state.endedBy === 'dawn' ? ' · 天已经亮了，夜在这一刻结束' : ' · 你终于睡着了');
    chapterEl.classList.remove('is-on');
    void chapterEl.offsetWidth;
    chapterEl.classList.add('is-on');

    await wait(1250);
    chapterEl.classList.remove('is-on');
    await wait(220);
    state.entering = false;
    showFinale(f2);
  }

  function showResult() {
    const res = computeResult();
    state.tier = res.tier;
    state.createdAt = new Date();
    state.serial = Math.floor(100000 + Math.random() * 899999);

    $('#resultKicker').textContent = '结局 · ' + res.route.name;
    $('#resultTitle').textContent = '我的早睡通行证';
    $('#resultSub').textContent =
      '计划 ' + res.time.label + ' 入睡 · ' +
      (state.endedBy === 'dawn'
        ? fmtClock(state.clock) + ' 天亮，一夜没睡'
        : fmtClock(state.clock) + ' 合眼');
    $('#cardHolder').innerHTML = buildCardSVG(cardData());

    phone.dataset.band = state.endedBy === 'dawn' ? 'dawn' : state.band || 'early';
    setScene(endingScene());
    moodChip.classList.remove('is-on');
    showScreen('result');
  }

  function cardData() {
    const res = computeResult();
    const tier = TIERS[res.tier];
    const extra =
      res.route.ending +
      (res.stayedUp === 0
        ? ' 你干脆利落地放下了手机。'
        : ' 这一夜有 ' + res.stayedUp + ' 次没能放下手机。');
    const woke = state.endedBy === 'dawn';
    return {
      tier,
      route: res.route,
      planned: res.time.label,
      actual: fmtClock(state.clock),
      actualLabel: woke ? '天亮时刻' : '实际合眼',
      woke,
      rounds: res.rounds,
      delay: res.delay,
      consumption: tier.consumption,
      energy: res.energy,
      comment: tier.comment,
      extra,
      log: state.answers,
      createdAt: state.createdAt || new Date(),
      serial: state.serial || 100000
    };
  }

  const FF = "'Source Han Sans SC','Noto Sans SC','PingFang SC','Hiragino Sans GB','Microsoft YaHei',sans-serif";
  const PUNCT = '，。、！？：；）」』…·—';

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function cut(s, max) {
    const arr = Array.from(String(s));
    return arr.length > max ? arr.slice(0, max - 1).join('') + '…' : arr.join('');
  }

  function wrapText(text, max) {
    const chars = Array.from(text);
    const lines = [];
    let line = '';
    for (const ch of chars) {
      if (ch === '\n') {
        lines.push(line);
        line = '';
        continue;
      }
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

    const commentLines = wrapText(d.comment, 18);
    const extraLines = wrapText(d.extra, 28);
    const barW = Math.round(504 * d.energy / 100);
    const logs = d.log.slice(-4);

    let out = '';
    out += '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">';
    out += '<defs>';
    out += '<linearGradient id="cardBg" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="#242f46"/><stop offset="1" stop-color="#141b29"/></linearGradient>';
    out += '<radialGradient id="cardGlow" cx="0.5" cy="0" r="0.8"><stop offset="0" stop-color="' + color + '" stop-opacity="0.26"/><stop offset="1" stop-color="' + color + '" stop-opacity="0"/></radialGradient>';
    out += '<linearGradient id="barFill" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="' + color + '" stop-opacity="0.5"/><stop offset="1" stop-color="' + color + '"/></linearGradient>';
    out += '<linearGradient id="railGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="' + d.route.color + '" stop-opacity="0.35"/><stop offset="1" stop-color="' + d.route.color + '"/></linearGradient>';
    out += '</defs>';

    out += '<rect width="' + W + '" height="' + H + '" rx="28" fill="url(#cardBg)"/>';
    out += '<rect width="' + W + '" height="' + H + '" rx="28" fill="url(#cardGlow)"/>';
    out += '<rect x="2" y="2" width="596" height="826" rx="27" fill="none" stroke="' + color + '" stroke-width="3" opacity="0.85"/>';
    out += '<rect x="16" y="16" width="568" height="798" rx="20" fill="none" stroke="' + color + '" stroke-width="1" opacity="0.16"/>';

    out += t(48, 62, 'SLEEP PASS · 夜晚通行证', { size: 11, fill: '#8a95ab', spacing: 3 });
    out += t(552, 62, 'NO. ' + d.serial, { size: 11, fill: '#8a95ab', anchor: 'end', spacing: 1 });
    out += t(48, 112, '我的早睡通行证', { size: 35, weight: 700, fill: '#f4f1eb', spacing: 2 });

    out += '<rect x="48" y="132" width="164" height="28" rx="14" fill="' + color + '" fill-opacity="0.14" stroke="' + color + '" stroke-opacity="0.45"/>';
    out += t(130, 151, d.tier.tag, { size: 12.5, fill: color, anchor: 'middle', spacing: 1 });
    out += t(224, 151, '结局 · ' + d.route.name, { size: 11.5, fill: d.route.color, spacing: 1 });
    out += '<line x1="48" y1="188" x2="552" y2="188" stroke="#2e3a52" stroke-width="1.2"/>';

    // 计划 / 实际
    out += t(48, 216, '计划入睡', { size: 11.5, fill: '#7f8aa1', spacing: 2 });
    out += t(48, 246, d.planned, { size: 23, weight: 600, fill: '#f4f1eb' });
    out += t(320, 216, d.actualLabel || '实际合眼', { size: 11.5, fill: '#7f8aa1', spacing: 2 });
    out += t(320, 246, d.actual, { size: 23, weight: 600, fill: d.actual === d.planned ? '#f4f1eb' : color });

    out += t(48, 282, '夜间消耗', { size: 11.5, fill: '#7f8aa1', spacing: 2 });
    out += t(48, 312, d.consumption, { size: 21, weight: 600, fill: '#f4f1eb' });
    out += t(320, 282, '精力余量', { size: 11.5, fill: '#7f8aa1', spacing: 2 });
    out += t(320, 312, d.energy + '%', { size: 21, weight: 600, fill: '#f4f1eb' });

    out += t(48, 350, '今晚的精力余量', { size: 11, fill: '#7f8aa1', spacing: 2 });
    out += t(552, 350, d.energy + '%', { size: 12.5, weight: 600, fill: color, anchor: 'end' });
    out += '<rect x="48" y="362" width="504" height="10" rx="5" fill="#2a3650"/>';
    if (barW > 6) out += '<rect x="48" y="362" width="' + barW + '" height="10" rx="5" fill="url(#barFill)"/>';

    // 夜晚回放
    out += '<line x1="48" y1="398" x2="552" y2="398" stroke="#2e3a52" stroke-width="1.2"/>';
    out += t(48, 428, '夜晚回放', { size: 11, fill: '#7f8aa1', spacing: 2 });
    out += t(552, 428, '共 ' + d.rounds + ' 幕 · 熬掉 ' + d.delay + ' 分钟', {
      size: 11,
      fill: '#8a95ab',
      anchor: 'end'
    });
    out += '<line x1="48" y1="440" x2="552" y2="440" stroke="url(#railGrad)" stroke-width="2" opacity="0.5"/>';
    logs.forEach((a, i) => {
      const y = 468 + i * 30;
      out += '<circle cx="55" cy="' + (y - 4) + '" r="4" fill="' + (ROUTES[a.branch] || ROUTES.calm).color + '"/>';
      out += t(72, y, fmtClock(a.clock), { size: 13, weight: 600, fill: '#b9c3d6', spacing: 1 });
      out += t(132, y, cut(a.label, 15), { size: 13, fill: '#c7cedd' });
    });

    // 评语
    out += '<line x1="48" y1="592" x2="552" y2="592" stroke="#2e3a52" stroke-width="1.2"/>';
    out += t(48, 620, '夜间评语', { size: 11, fill: '#7f8aa1', spacing: 2 });
    commentLines.forEach((line, i) => {
      out += t(48, 650 + i * 29, line, { size: 17, fill: '#dfe3ec' });
    });
    extraLines.forEach((line, i) => {
      out += t(48, 650 + commentLines.length * 29 + 6 + i * 22, line, { size: 12, fill: '#8b95ab' });
    });

    // 印章
    out += '<g transform="translate(418 596) rotate(-10)">';
    out += '<rect width="126" height="126" rx="12" fill="' + color + '" fill-opacity="0.07"/>';
    out += '<rect width="126" height="126" rx="12" fill="none" stroke="' + color + '" stroke-width="4" opacity="0.8"/>';
    out += '<rect x="9" y="9" width="108" height="108" rx="6" fill="none" stroke="' + color + '" stroke-width="1.4" opacity="0.5"/>';
    out += t(63, 56, d.tier.stamp[0], { size: 24, weight: 700, fill: color, anchor: 'middle', spacing: 2, opacity: 0.92 });
    out += t(63, 89, d.tier.stamp[1], { size: 24, weight: 700, fill: color, anchor: 'middle', spacing: 2, opacity: 0.92 });
    out += t(63, 110, '· ' + d.tier.stampNote + ' ·', { size: 9, fill: color, anchor: 'middle', spacing: 1, opacity: 0.75 });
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

      const name = '早睡通行证-' + d.actual.replace(':', '') + '.png';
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
    state.band = null;
    state.startClock = 0;
    state.clock = 0;
    state.cost = 0;
    state.fatigue = 0;
    state.answers = [];
    state.qIndex = 0;
    state.level = 0;
    state.answering = false;
    state.entering = false;
    state.createdAt = null;
    state.serial = 0;
    state.tier = 'A';
    state.endedBy = null;

    phone.style.setProperty('--dim', '0.03');
    phone.style.setProperty('--glow', '0');
    phone.dataset.level = '0';
    phone.removeAttribute('data-band');
    phone.classList.remove('is-after-midnight');
    sbTime.textContent = '23:00';
    railFill.style.width = '0%';
    railDot.style.left = '0%';
    railLabel.textContent = '距天亮 7h';
    ghostClock.textContent = '23:00';

    $$('.time-opt', timeGrid).forEach((b) => {
      b.classList.remove('is-active');
      b.setAttribute('aria-pressed', 'false');
    });
    btnToQuiz.disabled = true;
    timeHint.textContent = '选一个时间，看看今晚会变成什么样';
    timeHint.classList.remove('is-set');
    moodChip.classList.remove('is-on');
    qSceneText.textContent = '卧室 · 手机还亮着';
    qBranch.textContent = '';
    qBranch.setAttribute('hidden', '');
    optionsEl.innerHTML = '';
    titleEl.textContent = '';
    energyFill.style.width = '100%';
    const moodLabel = $('span', moodChip);
    if (moodLabel) moodLabel.textContent = '状态 · ' + LV_NAMES[0];
    const moodDot = $('i', moodChip);
    if (moodDot) {
      moodDot.classList.remove('is-tired', 'is-spent');
    }
    $('#cardHolder').innerHTML = '';
    $('#resultKicker').textContent = '今晚的走向';
    $('#resultSub').textContent = '';
    $('#finaleKicker').textContent = '终章 · 天亮了';
    $('#finaleKicker').style.color = '';
    $('#finaleTitle').textContent = '这一晚，怎么结束';
    $('#finaleSub').textContent = '';
    $('#finaleRecap').innerHTML = '';
    $('#finaleLine').textContent = '';
    chapterEl.classList.remove('is-on');
    beatSheet.style.removeProperty('--accent');
    const finaleSheet = $('.sheet--finale', phone);
    if (finaleSheet) finaleSheet.style.removeProperty('--accent');

    setScene('assets/lv0.jpg');
    showScreen('start');
  }

  /* ------------------------------------------------------------
     绑定
     ------------------------------------------------------------ */

  function initRight() {
    buildTimeGrid();

    $('#btnStart').addEventListener('click', () => {
      preload('assets/room.jpg');
      showScreen('time');
      setScene('assets/room.jpg');
    });

    timeGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('.time-opt');
      if (!btn) return;
      selectTime(btn.dataset.time);
    });

    btnToQuiz.addEventListener('click', () => {
      if (!state.timeId) return;
      enterQuestion(0);
    });

    optionsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.q-opt');
      if (!btn) return;
      const q = questionAt(state.qIndex);
      const opt = q && q.options[Number(btn.dataset.i)];
      if (!opt) return;
      chooseOption(btn, opt);
    });

    btnBeatNext.addEventListener('click', () => {
      if (state.endedBy) {
        enterFinale();
      } else {
        enterQuestion(state.answers.length);
      }
    });

    // 片段页整屏可点继续，不用非要点按钮
    const beatScreen = $('.screen[data-screen="beat"]', phone);
    beatScreen.addEventListener('click', (e) => {
      if (e.target.closest('#btnBeatNext')) return;
      if (state.answering || state.entering) return;
      btnBeatNext.click();
    });

    $('#btnFinaleNext').addEventListener('click', showResult);

    $('#btnReplay').addEventListener('click', resetAll);
    $('#btnShare').addEventListener('click', shareCard);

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
  updateClockUI();

  window.addEventListener('resize', fitScale);
  if (mobileQuery.addEventListener) mobileQuery.addEventListener('change', fitScale);

  /* 预览：?demo=time|quiz|beat|finale|result（可加 &time=2230|0000|0200） */
  const params = new URLSearchParams(location.search);
  const demo = params.get('demo');
  const demoTime = params.get('time') || '0000';
  if (demo === 'time') {
    showScreen('time');
    setScene('assets/room.jpg');
  } else if (demo === 'quiz') {
    selectTime(TIMES.some((x) => x.id === demoTime) ? demoTime : '0000');
    renderQuestion();
    showScreen('quiz');
  } else if (demo === 'beat') {
    selectTime('0100');
    state.clock = 1530;
    state.cost = 30;
    state.fatigue = 4;
    state.qIndex = 2;
    state.answers = [
      { label: '拿手机翻聊天记录', cost: 15, fatigue: 1, branch: 'mind', clock: 1515, q: 0 },
      { label: '回一句「明天聊」', cost: 4, fatigue: 1, branch: 'calm', clock: 1519, q: 1 }
    ];
    syncLevel();
    updateClockUI();
    renderQuestion();
    showBeat({ label: '再看两条', cost: 12, fatigue: 1, branch: 'feed', kicker: '信息流', text: '两条之后又出现两条。你划得很快，却一条也没记住。' });
  } else if (demo === 'finale') {
    selectTime('0100');
    state.answers = [
      { label: '陪他聊到困', cost: 20, fatigue: 2, branch: 'social', clock: 1520, q: 0 },
      { label: '语音连麦到深夜', cost: 45, fatigue: 3, branch: 'social', clock: 1565, q: 1 },
      { label: '一边看一边搜同款', cost: 30, fatigue: 2, branch: 'feed', clock: 1595, q: 2 },
      { label: '把活动肝完', cost: 40, fatigue: 2, branch: 'game', clock: 1635, q: 3 },
      { label: '把没关的页面都看一遍', cost: 35, fatigue: 2, branch: 'feed', clock: 1670, q: 4 },
      { label: '跟着早间场继续看', cost: 55, fatigue: 2, branch: 'feed', clock: 1725, q: 5 },
      { label: '自己刷到天亮', cost: 75, fatigue: 3, branch: 'feed', clock: 1800, q: 6 }
    ];
    state.clock = 1800;
    state.cost = 300;
    state.fatigue = 16;
    state.qIndex = 6;
    state.endedBy = 'dawn';
    syncLevel();
    updateClockUI();
    showFinale();
  } else if (demo === 'result') {
    selectTime('0200');
    state.answers = [
      { label: '点开下一部剧', cost: 70, fatigue: 3, branch: 'feed', clock: 1630, q: 0 },
      { label: '连赢两把，停不下来', cost: 40, fatigue: 2, branch: 'game', clock: 1670, q: 1 },
      { label: '起来看日出', cost: 30, fatigue: 2, branch: 'mind', clock: 1700, q: 2 },
      { label: '聊到日出', cost: 35, fatigue: 2, branch: 'social', clock: 1735, q: 3 },
      { label: '把记录也刷一遍', cost: 65, fatigue: 3, branch: 'feed', clock: 1800, q: 4 }
    ];
    state.clock = 1800;
    state.cost = 240;
    state.fatigue = 12;
    state.qIndex = 4;
    state.endedBy = 'dawn';
    syncLevel();
    updateClockUI();
    showResult();
  }

  /* 场景预览：?scene=morning-room（调试用，直接看某张图在手机框里的效果） */
  const forcedScene = params.get('scene');
  if (forcedScene) {
    if (!state.timeId) selectTime(demoTime);
    setScene('assets/' + forcedScene + '.jpg');
  }
})();
