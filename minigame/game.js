// 汉字极速消 · 微信小游戏入口（原生 Canvas，无引擎依赖）
// 模块拆分：js/ui.js 通用绘制 / js/profile.js 头像昵称授权 / js/logic.js 玩法逻辑
//            js/screens/home.js 首页·加载·选关 / play.js 玩法屏 / rank.js 排行榜·结算·弹卡
// 各模块为工厂函数，共享 context（C）注入 state/画布/常量；跨模块函数经 C 晚绑定，无循环依赖。
// 本文件只剩：入口状态、启动加载、draw 分发、触摸分发。
// 闭环：wx.login -> 拉关卡/词库 -> 组棋盘游玩 -> 回传进度与成绩 -> 排行榜
const api = require('./js/api')
const fallback = require('./js/fallback')
const GEO = require('./js/geo')
const GUOCUI = require('./js/guocui')
const SHANHE = require('./js/shanhe')
const FIGURES = require('./js/figures')
const DICT = require('./js/dict')
// 常用词校验词典：闯关/每日/PK 拼出词典内常见词也算正确（棋盘随机字拼出的常用词不再误判）
const DICT_SET = new Set(DICT)
const DICT_PREFIX = new Set()
DICT.forEach((w) => { for (let i = 1; i < w.length; i++) DICT_PREFIX.add(w.slice(0, i)) })

const canvas = wx.createCanvas()
const ctx = canvas.getContext('2d')
const info = wx.getSystemInfoSync()
const W = info.windowWidth
const H = info.windowHeight
const dpr = info.pixelRatio || 1
// 顶部安全偏移：避开刘海屏与右上角胶囊按钮（iPhone 真机 safeArea.top 约 54）
// 所有屏顶部元素（标题/玩家卡/进度行/空格子/棋盘）统一加 TOP；取不到时兜底 44
const TOP = Math.max(44, (info.safeArea && info.safeArea.top) || info.statusBarHeight || 0)
canvas.width = W * dpr
canvas.height = H * dpr
ctx.scale(dpr, dpr)

// 激励视频广告位 ID：上线前在微信公众平台开通流量主后，把真实 adUnitId 填到这里。
// 为空时走模拟播放（开发者工具/未开通流量主时也能完整体验道具流程）。
const AD_UNIT_ID = ''

// 新中式国风 + 现代休闲游戏 UI：米黄宣纸底 + 紫蓝/朱红/金强调
const COLORS = {
  bg: '#FBF3E8', card: '#FFFEFC', ink: '#29263F', sub: '#918BA3',
  red: '#E65353', gold: '#E9A23B', line: '#EEE3D4', tile: '#FFFBF2',
  purple: '#6558F5', purple2: '#8D5CF6', navy: '#24223F', green: '#28A987', blue: '#4B7BEC',
  lavender: '#F0EBFF', peach: '#FFF0E8', white: '#FFFFFF'
}
const THEME = {
  fontSans: '"PingFang SC", "Microsoft YaHei", sans-serif',
  fontSerif: '"STKaiti", "KaiTi", "Songti SC", serif',
  radius: { card: 22, tile: 20, button: 18 },
  shadow: 'rgba(69, 52, 112, 0.12)'
}

const state = {
  screen: 'loading', // loading | home | levels | play | result | rank
  loadStage: 0, loadPct: 0, loadTick: 0, loadTimer: null, loadDone: false,
  userProfile: null, avatarImg: null, profileBtn: null, profileBtnRect: null, profileCardRect: null, homeToastTimer: null,
  privacyNeedAuth: null, privacyChecking: false, // null=未查 true=需先同意隐私指引 false=可直接授权
  levelChapter: 0, levelsToast: '',
  openid: '',
  levels: [],
  levelIdx: 0,
  words: [],        // 当前关可用词条文本数组
  wordSet: new Set(),
  tiles: [],        // {ch, x, y, size, gone}
  sel: [],          // 已选 tile 下标
  target: 4,
  done: 0,
  errors: 0,
  timeLeft: 90,
  timer: null,
  toast: '',
  rankRows: [], rankTab: 'ALL', rankLoading: false, rankOffline: false, rankScroll: 0,
  online: false,
  // 消消玩法共用（闯关 / 历史人物）
  mode: 'level',          // level | atlas | daily | poem | geo | guocui | shanhe | pk
  targetQueue: [],        // 闯关/每日/PK 目标词队列，队首字数决定空格子数
  usedWords: new Set(),   // 本局已种入/已消除的词，种词补位避开，防同局重复题
  eliminatedWords: new Set(),
  geoHintWord: '',        // 神州大地类别提示对应的目标词
  playWords: [],          // 当前玩法可拼词（闯关=词库，历史人物=人名）
  playWordSet: new Set(),
  boardSize: 4,
  finished: false,
  result: null,
  atlasPlayDynasty: '',
  atlasPlayFigures: [],   // 本局朝代全部人物
  atlasNameMap: {},       // 人名 -> 人物
  atlasFound: [],         // 本局拼出的人物
  atlasPopup: null,       // 人物卡弹层（暂停计时）
  seededWords: [],        // 本局棋盘已种入的词（典故提示从中选）
  atlasHint: null,        // 当前典故提示对应的人物
  popup: null,            // 通用卡片弹层 {title, sub, body, foot, btn, onClose}（暂停计时）
  poemQueue: [], poemIdx: 0, poemFound: [],
  geoProv: '', geoWordCat: {}, geoFound: [], geoHintCat: '',
  zone: null, // 通用专区局：{key,title,section,words,found,hintWord,winText,againLabel,againAction}
  pkOpp: 0, pkTimer: null, pkScore: 0, pkDelta: 0,
  progress: { totalStars: 0, currentLevel: 1, levelStars: {} },
  dailyDoneDate: '',
  homeToast: '',
  inputLock: false,   // 判错反馈期间锁定点选
  wrongFlash: false,  // 空格子红闪
  toastRed: false,
  // 辅助道具：提示/洗牌/加时，每局每种免费 1 次，超出看激励视频获得
  props: { hint: 1, shuffle: 1, time: 1 },
  hintTiles: [],      // 提示高亮的字块下标
  hintTimer: null,
  propConfirm: null,  // 看广告确认框 {type}（暂停计时）
  adPlaying: false    // 广告播放/模拟中（暂停计时与点选）
}


// ---------- 共享 context 与模块装配 ----------
const LOAD_STAGES = ['正在登录…', '正在拉取关卡…', '正在拉取词库…', '加载完成']
const C = {
  state, ctx, W, H, TOP, COLORS, THEME, AD_UNIT_ID, LOAD_STAGES,
  api, GEO, GUOCUI, SHANHE, FIGURES, DICT_SET, DICT_PREFIX,
  buttons: [] // 当前屏可点区域，draw 时清空重建，各屏绘制时 push
}
const ui = require('./js/ui')(C); Object.assign(C, ui)
const profile = require('./js/profile')(C); Object.assign(C, profile)
const logic = require('./js/logic')(C); Object.assign(C, logic)
const homeScreen = require('./js/screens/home')(C); Object.assign(C, homeScreen)
const playScreen = require('./js/screens/play')(C); Object.assign(C, playScreen)
const rankScreen = require('./js/screens/rank')(C); Object.assign(C, rankScreen)
const { defaultLevels, loadProgress, onTapTile } = logic
const { loadUserProfile, destroyProfileBtn } = profile

// ---------- 启动 ----------
function setLoadStage(n) { state.loadStage = n; if (state.screen === 'loading') draw() }
function startLoadingAnim() {
  clearInterval(state.loadTimer)
  state.loadTimer = setInterval(() => {
    if (state.screen !== 'loading') { clearInterval(state.loadTimer); state.loadTimer = null; return }
    state.loadTick++
    const target = [30, 60, 90, 100][state.loadStage] || 30
    if (state.loadPct < target) state.loadPct = Math.min(target, state.loadPct + 3)
    draw()
  }, 120)
  // 兜底：8 秒还没加载完也进离线首页，绝不卡死在加载页
  setTimeout(() => { if (state.screen === 'loading' && !state.loadDone) finishLoading(true) }, 8000)
}
function finishLoading(offline) {
  if (state.loadDone) return
  state.loadDone = true
  setLoadStage(3); state.loadPct = 100
  if (!state.levels.length) state.levels = defaultLevels()
  if (!state.words.length) {
    state.words = [...new Set(fallback.idioms.concat(fallback.words))]
    state.wordSet = new Set(state.words); state.online = false
  }
  loadProgress(); loadUserProfile()
  if (state.levelIdx >= state.levels.length) state.levelIdx = state.levels.length - 1
  draw()
  setTimeout(() => {
    clearInterval(state.loadTimer); state.loadTimer = null
    if (state.screen === 'loading') { state.screen = 'home'; draw() }
  }, 350)
}
function boot() {
  loadUserProfile()
  startLoadingAnim()
  setLoadStage(0)
  try {
    wx.login({
      success: (res) => {
        api.wxLogin(res.code)
          .then((d) => { state.openid = d.openid; state.online = true; loadData() })
          .catch(() => { state.openid = 'offline'; loadData() })
      },
      fail: () => { state.openid = 'offline'; loadData() }
    })
  } catch (e) { state.openid = 'offline'; loadData() }
}

function loadData() {
  setLoadStage(1)
  api.levels().catch(() => []).then((levels) => {
    state.levels = levels && levels.length ? levels : defaultLevels()
    setLoadStage(2)
    return api.words(2).catch(() => null)
  }).then((words) => {
    if (words && words.length) {
      state.words = [...new Set(words.map((w) => w.text).filter(Boolean))]
      state.online = true
    } else {
      state.words = [...new Set(fallback.idioms.concat(fallback.words))]
      state.online = false
    }
    state.wordSet = new Set(state.words)
    finishLoading(false)
  }).catch(() => finishLoading(true))
}

// ---------- 绘制分发 ----------
function draw() {
  C.buttons.length = 0
  ctx.fillStyle = COLORS.bg
  ctx.fillRect(0, 0, W, H)
  if (state.screen === 'play' || state.screen === 'result') ui.drawModeBackground()
  else ui.drawScenery()
  if (state.screen !== 'home') destroyProfileBtn()
  if (state.screen === 'loading') { homeScreen.drawLoading(); return }
  if (state.screen === 'levels') { homeScreen.drawLevels(); return }
  if (state.screen === 'home') { homeScreen.drawHome(); return }
  if (state.screen === 'play') { playScreen.drawPlay(); return }
  if (state.screen === 'result') { rankScreen.drawResult(); return }
  if (state.screen === 'rank') rankScreen.drawRank()
}
C.draw = draw // 供各模块晚绑定调用

// ---------- 触摸 ----------
wx.onTouchStart((e) => {
  const t = e.touches[0]
  const x = t.clientX, y = t.clientY
  // 弹层打开时只响应弹层按钮（最后一个），避免误触下层按钮
  const active = state.propConfirm ? C.buttons.slice(-2) : (state.popup || state.atlasPopup) ? C.buttons.slice(-1) : C.buttons
  for (const b of active) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { b.action(); return }
  }
  if (state.screen === 'play') {
    for (let i = 0; i < state.tiles.length; i++) {
      const tile = state.tiles[i]
      if (!tile.gone && x >= tile.x && x <= tile.x + tile.size && y >= tile.y && y <= tile.y + tile.size) {
        onTapTile(i)
        return
      }
    }
  }
})

// 排行榜列表上下滑动
let rankTouchY = null
wx.onTouchMove((e) => {
  if (state.screen !== 'rank' || !e.touches[0]) return
  const y = e.touches[0].clientY
  if (rankTouchY !== null) {
    state.rankScroll = Math.max(0, (state.rankScroll || 0) + (rankTouchY - y))
    draw()
  }
  rankTouchY = y
})
wx.onTouchEnd(() => { rankTouchY = null })

wx.showShareMenu({ withShareTicket: true })
wx.onShareAppMessage(() => ({ title: '汉字极速消：拼字成词，你能过几关？' }))

draw()
boot()
