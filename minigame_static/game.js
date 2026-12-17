// 汉字极速消 · 纯前端微信小游戏入口（原生 Canvas，无引擎依赖）
// 全部关卡、词库、诗词、人物、地理与专区数据均打包在本地；排行榜成绩经微信云开发上报/拉取，失败时回退本地记录。
// 模块拆分：js/ui.js 通用绘制 / js/logic.js 玩法逻辑
//            js/screens/home.js 首页·加载·关卡 / play.js 玩法屏 / rank.js 结算·弹卡
// 云开发环境 hanzijisuxiao-zz-d7eiuvxab2f0dbe（部署步骤见 DEPLOY-CLOUD.md）。
const LOCAL_DATA = require('./js/data')
const GEO = require('./js/geo')
const GUOCUI = require('./js/guocui')
const SHANHE = require('./js/shanhe')
const SHANHAI = require('./js/shanhai')
const BENCAO = require('./js/bencao')
const FIGURES = require('./js/figures')
const DICT = require('./js/dict')
const audio = require('./js/audio')
// 常用词校验词典：闯关/每日/PK 拼出词典内常见词也算正确（棋盘随机字拼出的常用词不再误判）
const LOCAL_WORDS = [...new Set(LOCAL_DATA.words.filter((w) => w && w.length >= 2 && w.length <= 4))]
const LOCAL_POEMS = LOCAL_DATA.poems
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
  userProfile: null, avatarImg: null, homeToastTimer: null,
  profileBtn: null, profileBtnRect: null, profileCardRect: null, // 透明授权按钮覆盖玩家卡
  levelsToast: '', levelScroll: 0, levelScrollInit: false, // 关卡长地图滚动
  levels: [],
  levelIdx: 0,
  words: [],        // 当前关可用词条文本数组
  wordSet: new Set(),
  tiles: [],        // {ch, x, y, size, gone}
  sel: [],          // 已选 tile 下标
  target: 3,
  done: 0,
  errors: 0,
  timeLeft: 120,
  timer: null,
  toast: '',
  rankRows: [], rankTab: 'ALL', rankLoading: false, rankOffline: false, rankScroll: 0, cloudReady: false,
  // 消消玩法共用（闯关 / 历史人物）
  mode: 'level',          // level | atlas | daily | poem | geo | guocui | shanhe | shanhai | bencao | pk
  targetQueue: [],        // 闯关/每日/PK 目标词队列，队首字数决定空格子数
  usedWords: new Set(),   // 本局已种入/已消除的词，种词补位避开，防同局重复题
  eliminatedWords: new Set(),
  geoHintWord: '',        // 省区特色类别提示对应的目标词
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
  // 辅助道具：提示每局免费 2 次，洗牌/加时各免费 1 次，超出看激励视频获得
  props: { hint: 2, shuffle: 1, time: 1 },
  hintTiles: [],      // 提示高亮的字块下标
  hintTimer: null,
  propConfirm: null,  // 看广告确认框 {type}（暂停计时）
  adPlaying: false,   // 广告播放/模拟中（暂停计时与点选）
  adSimulated: false, // 当前是否为无广告位/API 不支持时的开发模拟播放
  showGuide: false    // 新手引导卡（首次进玩法屏弹出，暂停计时；首页「玩法」可重看）
}


// ---------- 共享 context 与模块装配 ----------
const LOAD_STAGES = ['正在准备关卡…', '正在装载本地词库…', '正在整理棋盘…', '准备就绪']
const C = {
  state, ctx, W, H, TOP, COLORS, THEME, LOAD_STAGES,
  GEO, GUOCUI, SHANHE, SHANHAI, BENCAO, FIGURES, LOCAL_WORDS, LOCAL_POEMS, DICT_SET, DICT_PREFIX, audio,
  buttons: [] // 当前屏可点区域，draw 时清空重建，各屏绘制时 push
}
const ui = require('./js/ui')(C); Object.assign(C, ui)
const profile = require('./js/profile')(C); Object.assign(C, profile)
// 启动最早注册隐私授权回调：必须在云开发初始化、绘制、boot 及任何隐私接口调用之前，
// 否则未开启官方隐私弹窗时，真机授权会直接报错且不弹窗。旧基础库无此 API 时静默降级。
profile.registerPrivacyAuthorizationHandler()
const logic = require('./js/logic')(C); Object.assign(C, logic)
const homeScreen = require('./js/screens/home')(C); Object.assign(C, homeScreen)
const playScreen = require('./js/screens/play')(C); Object.assign(C, playScreen)
const rankScreen = require('./js/screens/rank')(C); Object.assign(C, rankScreen)
const { defaultLevels, loadProgress, onTapTile } = logic
// 玩家身份：js/profile.js 读本地 storage 里已授权的昵称头像；
// 未授权时 userProfile 为 null，首页玩家卡显示「点击授权头像昵称」，
// 透明 UserInfoButton 覆盖玩家卡，点击授权后存 storage 并同步云端 users。
const loadUserProfile = profile.loadUserProfile
// 微信云开发初始化（排行榜）：能力检测降级，失败/不支持时走本地成绩榜，不影响游玩。
function initCloud() {
  try {
    if (wx.cloud && wx.cloud.init) {
      wx.cloud.init({ env: 'hanzijisuxiao-zz-d7eiuvxab2f0dbe', traceUser: true })
      state.cloudReady = true
    }
  } catch (e) { state.cloudReady = false }
}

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
  // 兜底：8 秒还没加载完也进入首页，绝不卡死在加载页。
  setTimeout(() => { if (state.screen === 'loading' && !state.loadDone) finishLoading() }, 8000)
}
function finishLoading() {
  if (state.loadDone) return
  state.loadDone = true
  setLoadStage(3); state.loadPct = 100
  loadProgress(); loadUserProfile()
  if (state.levelIdx >= state.levels.length) state.levelIdx = state.levels.length - 1
  draw()
  setTimeout(() => {
    clearInterval(state.loadTimer); state.loadTimer = null
    if (state.screen === 'loading') { state.screen = 'home'; draw() }
  }, 280)
}
function boot() {
  loadUserProfile()
  startLoadingAnim()
  setLoadStage(0)
  state.levels = defaultLevels()
  state.words = LOCAL_WORDS.slice()
  state.wordSet = new Set(state.words)
  setTimeout(() => { if (state.screen === 'loading') setLoadStage(1) }, 120)
  setTimeout(() => { if (state.screen === 'loading') setLoadStage(2) }, 260)
  setTimeout(() => finishLoading(), 420)
}

// ---------- 绘制分发 ----------
function draw() {
  C.buttons.length = 0
  if (state.screen !== 'home') profile.destroyProfileBtn() // 离开首页撤掉透明授权按钮
  ctx.fillStyle = COLORS.bg
  ctx.fillRect(0, 0, W, H)
  if (state.screen === 'levels') { /* 关卡长地图背景由 drawLevels 按滚动偏移平铺绘制 */ }
  else if (state.screen === 'play' || state.screen === 'result') ui.drawModeBackground()
  else ui.drawScenery()
  if (state.screen === 'loading') { homeScreen.drawLoading(); return }
  if (state.screen === 'levels') { homeScreen.drawLevels(); return }
  if (state.screen === 'home') { homeScreen.drawHome(); return }
  if (state.screen === 'play') { playScreen.drawPlay(); return }
  if (state.screen === 'result') { rankScreen.drawResult(); return }
  if (state.screen === 'rank') rankScreen.drawRank()
}
C.draw = draw // 供各模块晚绑定调用

// ---------- 触摸 ----------
let levelsTouch = null // 关卡地图拖动状态 {x,y,lastY,lastT,vel,moved}
wx.onTouchStart((e) => {
  // 广告播放/模拟期间不响应下层按钮和字块，也不要提前恢复背景音乐。
  if (state.adPlaying) return
  audio.unlock() // 首次触摸后启动背景音乐
  const t = e.touches[0]
  const x = t.clientX, y = t.clientY
  // 新手引导卡：点任意处关闭，不穿透到下层按钮/字块
  if (state.showGuide) { logic.closeGuide(); return }
  if (state.screen === 'levels') {
    homeScreen.stopMapAnim()
    levelsTouch = { x, y, lastY: y, lastT: Date.now(), vel: 0, moved: false }
    return // 关卡页点击在 touchEnd 判定，避免拖动误触节点
  }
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

// 排行榜列表上下滑动 / 关卡地图拖动滚动
let rankTouchY = null
wx.onTouchMove((e) => {
  if (!e.touches[0]) return
  const y = e.touches[0].clientY
  if (state.screen === 'levels' && levelsTouch) {
    const dy = y - levelsTouch.lastY
    if (Math.abs(y - levelsTouch.y) > 8) levelsTouch.moved = true
    if (levelsTouch.moved) {
      const now = Date.now()
      const dt = Math.max(1, now - levelsTouch.lastT)
      levelsTouch.vel = levelsTouch.vel * 0.7 + (dy / dt) * 0.3
      levelsTouch.lastT = now
      homeScreen.levelsScrollBy(dy)
    }
    levelsTouch.lastY = y
    return
  }
  if (state.screen !== 'rank') return
  if (rankTouchY !== null) {
    state.rankScroll = Math.max(0, (state.rankScroll || 0) + (rankTouchY - y))
    draw()
  }
  rankTouchY = y
})
wx.onTouchEnd((e) => {
  // touchEnd 也尝试解锁音频：首次触摸落在原生授权按钮等场景时 touchStart 可能不触发，
  // 且 BGM 若此前 play 被吞/报错，每次触摸都会在 audio.unlock 内重试
  if (!state.adPlaying) audio.unlock()
  rankTouchY = null
  if (state.screen === 'levels' && levelsTouch) {
    const t = levelsTouch
    levelsTouch = null
    if (!t.moved) {
      // 未拖动 = 点击：命中按钮/节点才触发
      const x = t.x, y = t.y
      for (let i = C.buttons.length - 1; i >= 0; i--) {
        const b = C.buttons[i]
        if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { b.action(); return }
      }
    } else if (Math.abs(t.vel) > 0.05) {
      homeScreen.levelsFling(t.vel) // 惯性滑动 + 越界回弹
    } else {
      homeScreen.levelsFling(0) // 静止松手也要处理越界回弹
    }
  }
})

// 切后台暂停背景音乐、回前台恢复
if (wx.onHide) wx.onHide(() => audio.onHide())
if (wx.onShow) wx.onShow(() => audio.onShow())

initCloud()
draw()
boot()
