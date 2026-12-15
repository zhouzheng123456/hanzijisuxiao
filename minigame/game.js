// 汉字极速消 · 微信小游戏入口（原生 Canvas，无引擎依赖）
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
  bg: '#FAF3E6', card: '#ffffff', ink: '#23264d', sub: '#8b8fa8',
  red: '#E5484D', gold: '#F5A623', line: '#ece1cf', tile: '#FFF9EC',
  purple: '#6A5CFF', purple2: '#8B5CF6', navy: '#2b2f63', green: '#22a06b', blue: '#3b82f6'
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

function shuffle(a) {
  a = a.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const t = a[i]; a[i] = a[j]; a[j] = t
  }
  return a
}

// ---------- 启动 ----------
const LOAD_STAGES = ['正在登录…', '正在拉取关卡…', '正在拉取词库…', '加载完成']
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

// ---------- 微信用户信息（头像/昵称） ----------
function loadUserProfile() {
  try {
    const p = wx.getStorageSync('userProfile')
    if (p && typeof p === 'object' && (p.avatarUrl || p.nickName)) {
      if (p.isDefault == null) p.isDefault = isDefaultProfile(p)
      state.userProfile = p
      loadAvatarImage(p.avatarUrl)
    }
  } catch (e) {}
}
function loadAvatarImage(url) {
  if (!url || typeof wx.createImage !== 'function') return
  try {
    const img = wx.createImage()
    img.onload = () => { state.avatarImg = img; if (state.screen === 'home') draw() }
    img.onerror = () => { state.avatarImg = null }
    img.src = url
  } catch (e) {}
}
// 新版基础库 wx.getUserProfile 已回收（只返回默认头像/「微信用户」或直接失败），
// 小游戏正确做法：wx.createUserInfoButton 透明覆盖玩家卡，用户点击后 onTap 拿 userInfo。
// 开发者工具预览模式授权弹窗可能不弹/返回测试数据，真机才完整。
function isDefaultProfile(p) {
  if (!p) return true
  return !p.avatarUrl || /default/i.test(p.avatarUrl) || !p.nickName || p.nickName === '微信用户'
}
// 未授权（含只拿到默认头像昵称）才需要授权按钮；真实授权后不再创建
function needsProfileAuth() {
  if (!state.userProfile) return true
  if (state.userProfile.manual && state.userProfile.nickName) return false // 手动昵称兜底后不再弹授权
  return !!state.userProfile.isDefault
}
function authErrText(res) {
  const msg = (res && (res.errMsg || res.errmsg || res.message)) || ''
  return msg ? String(msg).replace(/^.*?:fail\s*/i, '') : '未知原因'
}
// 授权失败：把微信返回的 errMsg 原文提示出来（auth deny / privacy not authorized 等），
// 并提供手动设置昵称兜底，不再笼统提示「未授权」让人无从排查。
function handleAuthFail(res) {
  const err = authErrText(res)
  try { console.warn('[auth] userInfo fail:', res) } catch (e) {}
  if (/privacy/i.test(err)) { // 隐私未同意：撤掉原生按钮，下次点击先走隐私同意流程
    state.privacyNeedAuth = true
    destroyProfileBtn()
  }
  showHomeToast('授权失败：' + err, 4000)
  if (typeof wx.showModal === 'function') {
    try {
      wx.showModal({
        title: '授权未成功',
        content: err + '\n可先手动设置昵称，头像保持默认。',
        confirmText: '手动设置', cancelText: '稍后再说',
        success: (r) => { if (r && r.confirm) promptManualNickname() }
      })
    } catch (e) {}
  }
}
// 手动设置昵称兜底：授权拿不到时也能有昵称可用（头像保持占位）
function promptManualNickname() {
  if (typeof wx.showModal !== 'function') { showHomeToast('当前环境不支持手动设置'); return }
  try {
    wx.showModal({
      title: '设置昵称', editable: true, placeholderText: '输入昵称（最多12字）',
      confirmText: '保存', cancelText: '取消',
      success: (r) => {
        const name = r && r.confirm && r.content ? String(r.content).trim().slice(0, 12) : ''
        if (!name) return
        const p = { avatarUrl: (state.userProfile && state.userProfile.avatarUrl) || '', nickName: name, manual: true }
        p.isDefault = isDefaultProfile(p)
        state.userProfile = p
        try { wx.setStorageSync('userProfile', p) } catch (e) {}
        destroyProfileBtn()
        showHomeToast('昵称已保存')
        if (state.screen === 'home') draw()
      },
      fail: (e) => showHomeToast('设置失败：' + authErrText(e), 4000)
    })
  } catch (e) { showHomeToast('当前环境不支持手动设置') }
}
// 隐私授权检查：未同意《用户隐私保护指引》时，UserInfoButton 点击会被微信直接拦截
// 回调失败且不弹窗。先 getPrivacySetting 查 needAuthorization，需要时不创建原生按钮，
// 改由 canvas 点击触发 requirePrivacyAuthorize 弹隐私同意框，同意后再创建授权按钮。
function checkPrivacySetting(cb) {
  if (state.privacyNeedAuth != null) { cb(state.privacyNeedAuth); return }
  if (typeof wx.getPrivacySetting !== 'function') { state.privacyNeedAuth = false; cb(false); return }
  if (state.privacyChecking) return
  state.privacyChecking = true
  try {
    wx.getPrivacySetting({
      success: (res) => {
        state.privacyChecking = false
        state.privacyNeedAuth = !!(res && res.needAuthorization)
        cb(state.privacyNeedAuth)
      },
      fail: () => { state.privacyChecking = false; state.privacyNeedAuth = false; cb(false) }
    })
  } catch (e) { state.privacyChecking = false; state.privacyNeedAuth = false; cb(false) }
}
function showHomeToast(msg, ms) {
  state.homeToast = msg
  clearTimeout(state.homeToastTimer)
  state.homeToastTimer = setTimeout(() => {
    state.homeToast = ''
    if (state.screen === 'home') draw()
  }, ms || 2500)
  if (state.screen === 'home') draw()
}
function saveUserProfile(info) {
  if (!info) return false
  const p = { avatarUrl: info.avatarUrl || '', nickName: info.nickName || '' }
  if (!p.avatarUrl && !p.nickName) return false
  p.isDefault = isDefaultProfile(p)
  state.userProfile = p
  try { wx.setStorageSync('userProfile', p) } catch (e) {}
  loadAvatarImage(p.avatarUrl)
  if (!p.isDefault) destroyProfileBtn() // 真实授权后撤掉透明按钮；默认数据保留按钮可重试
  if (state.screen === 'home') draw()
  if (p.isDefault) showHomeToast('预览模式可能拿不到真实头像昵称，请真机测试', 3500)
  return true
}
function destroyProfileBtn() {
  if (state.profileBtn) { try { state.profileBtn.destroy() } catch (e) {} state.profileBtn = null }
  state.profileBtnRect = null
}
// 首页未授权时直接创建透明按钮覆盖玩家卡（style 为逻辑像素，与绘制坐标一致，
// profileCardRect 已含 TOP 安全区偏移；canvas 的 dpr 缩放不影响原生按钮坐标）。
// drawHome 每次重绘都会调这里：同位置不重建，位置变了才重建，且不触发 draw 防递归。
function ensureProfileButton() {
  if (state.screen !== 'home' || !needsProfileAuth()) { destroyProfileBtn(); return }
  if (typeof wx.createUserInfoButton !== 'function') return // 无此能力时走 canvas 点击兜底
  if (state.privacyNeedAuth == null) { // 先查隐私状态，查完再决定是否创建（不自动弹隐私框）
    checkPrivacySetting(() => { if (state.screen === 'home') draw() })
    return
  }
  if (state.privacyNeedAuth) { destroyProfileBtn(); return } // 待同意隐私：点击走 canvas -> requirePrivacyAuthorize
  const r = state.profileCardRect || { x: 30, y: TOP + 40, w: W - 60, h: 62 }
  const prev = state.profileBtnRect
  if (state.profileBtn && prev && prev.x === r.x && prev.y === r.y && prev.w === r.w && prev.h === r.h) return
  destroyProfileBtn()
  try {
    const btn = wx.createUserInfoButton({
      type: 'text', text: '', withCredentials: false, lang: 'zh_CN',
      style: {
        left: r.x, top: r.y, width: r.w, height: r.h,
        backgroundColor: 'transparent', color: 'transparent',
        borderWidth: 0, borderColor: 'transparent', borderRadius: 14,
        fontSize: 16, lineHeight: r.h, textAlign: 'center', zIndex: 999
      }
    })
    btn.onTap((res) => {
      if (res && res.userInfo && saveUserProfile(res.userInfo)) return
      handleAuthFail(res) // 显示 errMsg 原文 + 手动昵称兜底
    })
    state.profileBtn = btn
    state.profileBtnRect = { x: r.x, y: r.y, w: r.w, h: r.h }
  } catch (e) { state.profileBtn = null; state.profileBtnRect = null; handleAuthFail(e) }
}
// canvas 玩家卡点击兜底：仅当 UserInfoButton 不可用时才轮到这里，getUserProfile 降为最后兜底
function authorizeUser() {
  if (!needsProfileAuth()) return
  // 隐私未同意：先弹《用户隐私保护指引》同意框，同意后再创建授权按钮让用户点一次
  if (state.privacyNeedAuth && typeof wx.requirePrivacyAuthorize === 'function') {
    try {
      wx.requirePrivacyAuthorize({
        success: () => {
          state.privacyNeedAuth = false
          showHomeToast('已同意隐私指引，请再点玩家卡授权', 3500)
          if (state.screen === 'home') draw() // draw 内 ensureProfileButton 创建原生按钮
        },
        fail: (e) => handleAuthFail(e)
      })
      return
    } catch (e) { handleAuthFail(e); return }
  }
  if (typeof wx.createUserInfoButton === 'function') { ensureProfileButton(); return }
  if (typeof wx.getUserProfile === 'function') {
    try {
      wx.getUserProfile({
        desc: '用于展示头像昵称',
        success: (res) => { if (!saveUserProfile(res && res.userInfo)) handleAuthFail(res) },
        fail: (e) => handleAuthFail(e)
      })
      return
    } catch (e) { handleAuthFail(e); return }
  }
  promptManualNickname()
}

const CHAPTERS = ['启蒙', '进阶', '博学', '大儒']
const CHAPTER_ZONES = [
  ['数字天地', '动植物园', '山水景色', '城市生活', '情感心情', '家乡风物'],
  ['数字成语', '动物成语', '山水成语', '人物成语', '情感成语', '综合大考'],
  ['李白诗篇', '山水田园', '送别怀人', '登高望远', '四季风物', '综合大考'],
  ['李白诗篇', '山水田园', '送别怀人', '登高望远', '四季风物', '综合大考']
]
function defaultLevels() {
  const chapters = ['启蒙', '进阶', '博学', '大儒']
  const out = []
  for (let i = 1; i <= 120; i++) {
    const ch = Math.floor((i - 1) / 30)
    out.push({
      id: i, chapter: chapters[ch], zone: CHAPTER_ZONES[ch][Math.floor(((i - 1) % 30) / 5)],
      levelNo: i, boardSize: Math.min(8, 4 + Math.floor((i - 1) / 30)),
      targetWords: Math.min(8, 3 + Math.floor((i - 1) / 24)),
      timeLimitSec: Math.max(60, 90 - Math.floor((i - 1) / 4)),
      maxDifficulty: 2, exam: false
    })
  }
  return out
}

// ---------- 棋盘（闯关 / 历史人物共用） ----------
// 统一重置一局状态：进度、失误、选择、提示、结果、旧定时器全部清零，
// 避免倒计时结束点「再来一次」时残留上一局的消除进度/格子状态。
function resetPlayState() {
  clearInterval(state.timer)
  state.timer = null
  state.done = 0
  state.errors = 0
  state.sel = []
  state.toast = ''
  state.result = null
  state.finished = false
  state.tiles = []
  state.targetQueue = []
  state.usedWords = new Set()
  state.eliminatedWords = new Set()
  state.seededWords = []
  state.geoHintWord = ''
  if (state.zone) state.zone.hintWord = ''
  state.popup = null
  state.inputLock = false
  state.wrongFlash = false
  state.toastRed = false
  clearTimeout(state.wrongTimer); state.wrongTimer = null
  clearTimeout(state.pkTimer); state.pkTimer = null
  // 道具次数每局重置：每种免费 1 次
  state.props = { hint: 1, shuffle: 1, time: 1 }
  state.hintTiles = []
  clearInterval(state.hintTimer); state.hintTimer = null
  state.propConfirm = null
  state.adPlaying = false
}

function startTimer(onTimeout) {
  clearInterval(state.timer)
  state.timer = setInterval(() => {
    if (state.finished || state.atlasPopup || state.popup || state.inputLock || state.propConfirm || state.adPlaying) return
    state.timeLeft--
    if (state.timeLeft <= 0) { state.timeLeft = 0; onTimeout() }
    else draw()
  }, 1000)
}

function startLevel(idx) {
  const lv = state.levels[idx]
  resetPlayState()
  state.mode = 'level'
  state.levelIdx = idx
  state.target = lv.targetWords
  state.timeLeft = lv.timeLimitSec
  state.boardSize = lv.boardSize
  state.playWords = state.words
  state.playWordSet = state.wordSet
  state.screen = 'play'
  buildBoard(lv.boardSize, state.playWords)
  startTimer(() => finishLevel(false))
  draw()
}

// 历史人物：随机抽一个朝代直接开局，4×4 拼人名消除，目标 4 人 / 限时 90 秒
// 优先后端数据，拉取失败/离线时用本地 figures.js（986人）兜底，保证真机离线也能玩
function localFigures(dynasty) {
  return FIGURES.filter((r) => r[1] === dynasty).map((r) => ({
    name: r[0], dynasty: r[1], identity: r[2], intro: r[3], rarity: r[4], keyword: r[5]
  }))
}
function startRandomAtlasPlay() {
  const dynasty = DYNASTY_ORDER[Math.floor(Math.random() * DYNASTY_ORDER.length)]
  const cached = figuresCache[dynasty]
  if (cached && cached.length) return startAtlasPlay(dynasty, cached)
  const useLocal = () => {
    const rows = localFigures(dynasty)
    figuresCache[dynasty] = rows
    startAtlasPlay(dynasty, rows)
  }
  if (!state.online) return useLocal()
  api.figures(dynasty).then((rows) => {
    if (rows && rows.length) {
      figuresCache[dynasty] = rows
      startAtlasPlay(dynasty, rows)
    } else useLocal()
  }).catch(useLocal)
}

function startAtlasPlay(dynasty, figures) {
  if (!figures || !figures.length) figures = localFigures(dynasty)
  resetPlayState()
  state.mode = 'atlas'
  state.atlasPlayDynasty = dynasty
  state.atlasPlayFigures = figures
  state.atlasNameMap = {}
  figures.forEach((f) => { state.atlasNameMap[f.name] = f })
  state.atlasFound = []
  state.atlasPopup = null
  state.atlasHint = null
  state.target = Math.min(4, figures.length)
  state.timeLeft = 90
  state.boardSize = 4
  state.playWords = [...new Set(figures.map((f) => f.name).filter((n) => n.length >= 2 && n.length <= 4))]
  state.playWordSet = new Set(state.playWords)
  state.screen = 'play'
  buildBoard(state.boardSize, pickAtlasNames(state.boardSize))
  updateAtlasHint()
  startTimer(() => finishAtlasPlay(false))
  draw()
}

// 典故提示：从棋盘已种入、尚未拼出的人物中选一位，显示其典故词
function updateAtlasHint() {
  const found = new Set(state.atlasFound.map((f) => f.name))
  const seeded = (state.seededWords || [])
    .map((n) => state.atlasNameMap[n])
    .filter((f) => f && f.keyword && !found.has(f.name))
  state.atlasHint = seeded[0] || null
}

// 选种入棋盘的人名：传说低概率、稀有略低，其余随机（4×4 种约 4 个）
function pickAtlasNames(boardSize) {
  const want = Math.ceil(boardSize * boardSize / 5)
  const seenName = new Set()
  const pool = state.atlasPlayFigures.filter((f) => {
    if (f.name.length < 2 || f.name.length > 4 || seenName.has(f.name)) return false
    seenName.add(f.name)
    return !(state.usedWords && state.usedWords.has(f.name)) &&
      !(state.atlasFound || []).some((x) => x.name === f.name)
  })
  const weight = (f) => {
    let w = Math.random()
    if (f.rarity === '传说') w *= 0.25
    else if (f.rarity === '稀有') w *= 0.7
    return w
  }
  return pool.map((f) => ({ f, w: weight(f) })).sort((a, b) => b.w - a.w)
    .slice(0, want).map((x) => x.f.name)
}

// 当前空格子数：与答案字数相符
// 诗词=下句长；历史人物=典故提示人物名长；神州大地=类别提示词长；
// 闯关/每日/PK=目标队列队首词长；无目标时按 4 格。选字超过格数（拼更长词）时格子随选字扩展。
function baseSlotCount() {
  if (state.mode === 'poem') return curPoem() ? curPoem().lowerLine.length : 4
  if (state.mode === 'atlas') return state.atlasHint ? state.atlasHint.name.length : 4
  if (state.mode === 'geo') return state.geoHintWord ? state.geoHintWord.length : 4
  if (isZoneMode()) return state.zone && state.zone.hintWord ? state.zone.hintWord.length : 4
  const head = (state.targetQueue || [])[0]
  return head ? head.length : 4
}
function slotCount() {
  return Math.max(baseSlotCount(), state.sel.length)
}
// 消除后维护目标队列：拼出的词在队列中则移除，否则队首出队
function dequeueTarget(word) {
  const q = state.targetQueue || []
  const i = q.indexOf(word)
  if (i >= 0) q.splice(i, 1)
  else if (q.length) q.shift()
}

function buildBoard(size, seedWords) {
  // 种词：互不重叠格子，保证有词可拼（防死局）
  const total = size * size
  const cells = new Array(total).fill('')
  const uniq = [...new Set((seedWords || []).filter((w) => w && w.length >= 2 && w.length <= 4))]
  let candidates = shuffle(uniq.filter((w) => !(state.usedWords && state.usedWords.has(w))))
  // 未用词不够种满时才允许复用本局已消除的词（防小词库卡死），仍不与本盘重复
  if (candidates.length < Math.ceil(total / 5)) {
    const reuse = shuffle(uniq.filter((w) => state.eliminatedWords && state.eliminatedWords.has(w) && !candidates.includes(w)))
    candidates = candidates.concat(reuse)
  }
  let placed = 0
  const placedWords = []
  for (const w of candidates) {
    if (placedWords.includes(w)) continue
    if (placed >= Math.ceil(total / 5)) break
    const free = []
    for (let i = 0; i < total; i++) if (!cells[i]) free.push(i)
    if (free.length < w.length) break
    const picks = shuffle(free).slice(0, w.length)
    picks.forEach((pos, k) => { cells[pos] = w[k] })
    placedWords.push(w)
    if (state.usedWords) state.usedWords.add(w)
    placed++
  }
  const pool = shuffle(state.playWords.join('').split(''))
  for (let i = 0; i < total; i++) if (!cells[i]) cells[i] = pool[i % pool.length]
  const margin = 18
  const gap = 8
  const top = 240 + TOP
  // 按可用高度（H-TOP，底部留返回按钮区）钳制格子大小，避免大 TOP/小屏时溢出底部
  const availH = H - top - 96
  const tileSize = Math.min((W - margin * 2 - gap * (size - 1)) / size,
    (availH - gap * (size - 1)) / size)
  const left = (W - tileSize * size - gap * (size - 1)) / 2
  // 全新生成所有格子，gone 一律 false，不带上一局残留
  state.tiles = cells.map((ch, i) => ({
    ch,
    x: left + (i % size) * (tileSize + gap),
    y: top + Math.floor(i / size) * (tileSize + gap),
    size: tileSize,
    gone: false
  }))
  state.sel = []
  state.hintTiles = []
  state.seededWords = placedWords
  // 闯关/每日/PK：实际种入的词即目标队列，队首决定空格子数
  if (state.mode === 'level' || state.mode === 'daily' || state.mode === 'pk') {
    state.targetQueue = placedWords.slice()
  }
}

function refillTiles() {
  if (state.mode === 'atlas') return refillAtlasTiles()
  // 补位种入一个新目标词并入队，保证队列不空、格子数有据
  const goneIdx = state.tiles.map((t, i) => (t.gone ? i : -1)).filter((i) => i >= 0)
  const refillPool = [...new Set(state.playWords)].filter((w) => w.length >= 2 && w.length <= 4 &&
    !(state.targetQueue || []).includes(w) && !(state.seededWords || []).includes(w))
  const next = shuffle(refillPool.filter((w) => !(state.usedWords && state.usedWords.has(w))))[0] ||
    shuffle(refillPool.filter((w) => state.eliminatedWords && state.eliminatedWords.has(w)))[0]
  const pool = shuffle(state.playWords.join('').split(''))
  if (next && goneIdx.length) {
    const others = shuffle(state.tiles.map((t, i) => i).filter((i) => !state.tiles[i].gone))
    const positions = shuffle(goneIdx).concat(others)
    next.split('').forEach((ch, k) => {
      const t = state.tiles[positions[k]]
      t.ch = ch; t.gone = false
    })
    state.targetQueue = (state.targetQueue || []).concat(next)
    state.seededWords = (state.seededWords || []).concat(next)
    if (state.usedWords) state.usedWords.add(next)
  }
  state.tiles.forEach((t, i) => {
    if (t.gone) { t.ch = pool[i % pool.length]; t.gone = false }
  })
}

// 历史人物消除后补位：把一个本局还没拼出的人名种回空位，保证始终有人名可拼
function refillAtlasTiles() {
  const goneIdx = state.tiles.map((t, i) => (t.gone ? i : -1)).filter((i) => i >= 0)
  const next = pickAtlasNames(state.boardSize)
    .find((n) => !state.atlasFound.some((f) => f.name === n) && !(state.seededWords || []).includes(n)) ||
    shuffle([...(state.eliminatedWords || [])].filter((n) => !(state.seededWords || []).includes(n)))[0]
  const pool = shuffle(state.playWords.join('').split(''))
  if (next) {
    const others = shuffle(state.tiles.map((t, i) => i).filter((i) => !state.tiles[i].gone))
    const positions = shuffle(goneIdx).concat(others)
    next.split('').forEach((ch, k) => {
      const t = state.tiles[positions[k]]
      t.ch = ch; t.gone = false
    })
    state.seededWords = (state.seededWords || []).concat(next)
    if (state.usedWords) state.usedWords.add(next)
  }
  state.tiles.forEach((t, i) => {
    if (t.gone) { t.ch = pool[i % pool.length]; t.gone = false }
  })
}


// 放宽判定模式：闯关/每日/PK 认词库+目标队列+常用词校验词典；
// 历史人物/神州大地/诗词只认本模式答案，不放宽
function relaxedMode() {
  return state.mode === 'level' || state.mode === 'daily' || state.mode === 'pk'
}
function isAcceptedWord(word) {
  if (state.playWordSet.has(word)) return true
  return relaxedMode() && DICT_SET.has(word)
}
function canExtendWord(word) {
  if (state.playWords.some((w) => w.length > word.length && w.startsWith(word))) return true
  return relaxedMode() && DICT_PREFIX.has(word)
}
// 判错反馈：空格子红闪 + toast 说明，锁定点选约900ms 后再执行 after（刷新棋盘/清选择）
function wrongFeedback(word, after) {
  state.inputLock = true
  state.wrongFlash = true
  state.toastRed = true
  state.toast = state.mode === 'poem'
    ? '下句不对，再想想（扣2秒）'
    : '「' + word + '」不是词语，扣2秒'
  draw()
  let n = 0
  const blink = setInterval(() => { state.wrongFlash = !state.wrongFlash; draw(); if (++n >= 5) clearInterval(blink) }, 150)
  clearTimeout(state.wrongTimer)
  state.wrongTimer = setTimeout(() => {
    clearInterval(blink)
    state.wrongFlash = false
    state.inputLock = false
    state.toastRed = false
    if (after) after()
    draw()
  }, 900)
}

// ---------- 辅助道具：提示 / 洗牌 / 加时 ----------
// 每局每种免费 1 次，超出后观看激励视频获得一次
const PROP_DEFS = [
  { type: 'hint', icon: '提', label: '提示', color: '#F5A623' },
  { type: 'shuffle', icon: '洗', label: '洗牌', color: '#1fae8a' },
  { type: 'time', icon: '时', label: '加时', color: '#8B5CF6' }
]
function propToast(msg) {
  state.toast = msg; state.toastRed = false
  clearTimeout(state.propToastTimer)
  state.propToastTimer = setTimeout(() => { if (state.toast === msg) { state.toast = ''; draw() } }, 1800)
}
// 当前提示目标词：诗词=下句，历史人物=典故提示人物，神州大地=类别提示词，其余=目标队列队首
function hintTargetWord() {
  if (state.mode === 'poem') return curPoem() ? curPoem().lowerLine : ''
  if (state.mode === 'atlas') return state.atlasHint ? state.atlasHint.name : ''
  if (state.mode === 'geo') return state.geoHintWord || ''
  if (isZoneMode()) return state.zone ? state.zone.hintWord || '' : ''
  return (state.targetQueue || [])[0] || (state.seededWords || [])[0] || ''
}
// 在棋盘上找一组能拼出目标词的字块下标（诗词只高亮尚未选中的字）
function findHintTiles() {
  const word = hintTargetWord()
  if (!word) return []
  let chars = word.split('')
  if (state.mode === 'poem' && state.sel.length) {
    const picked = state.sel.map((j) => state.tiles[j].ch)
    chars = chars.filter((ch) => { const i = picked.indexOf(ch); if (i >= 0) { picked.splice(i, 1); return false } return true })
  }
  const used = new Set(state.sel)
  const out = []
  for (const ch of chars) {
    const idx = state.tiles.findIndex((t, i) => !t.gone && !used.has(i) && t.ch === ch)
    if (idx < 0) return []
    used.add(idx); out.push(idx)
  }
  return out
}
function doHint() {
  const idxs = findHintTiles()
  if (!idxs.length) { propToast('暂无可提示的字块'); draw(); return false }
  state.hintTiles = idxs
  propToast('已高亮一组可拼字块')
  clearInterval(state.hintTimer)
  let n = 0
  state.hintTimer = setInterval(() => {
    draw()
    if (++n >= 13) { clearInterval(state.hintTimer); state.hintTimer = null; state.hintTiles = []; draw() }
  }, 160)
  draw()
  return true
}
function doShuffle() {
  // 现有字块位置随机重排：字集合不变，目标词的字仍在盘面
  const alive = state.tiles.filter((t) => !t.gone)
  const chars = shuffle(alive.map((t) => t.ch))
  alive.forEach((t, i) => { t.ch = chars[i] })
  state.sel = []
  state.hintTiles = []
  propToast('已重新排列字块')
  draw()
  return true
}
function doAddTime() {
  state.timeLeft += 15 // PK 模式只加自己时间，对手进度不变
  propToast('剩余时间 +15 秒')
  draw()
  return true
}
function executeProp(type) {
  if (type === 'hint') return doHint()
  if (type === 'shuffle') return doShuffle()
  if (type === 'time') return doAddTime()
  return false
}
function useProp(type) {
  if (state.screen !== 'play' || state.finished || state.atlasPopup || state.popup ||
      state.inputLock || state.propConfirm || state.adPlaying) return
  if (type === 'hint' && !findHintTiles().length) { propToast('暂无可提示的字块'); draw(); return }
  if (state.props[type] > 0) {
    state.props[type]--
    executeProp(type)
  } else {
    state.propConfirm = { type } // 免费次数用完，弹看广告确认框（暂停计时）
    draw()
  }
}
// 激励视频：AD_UNIT_ID 为空或广告拉取失败时模拟播放 2 秒后发放；填真实 ID 后走微信广告，完整看完才发放
function grantPropByAd(type) {
  state.propConfirm = null
  state.adPlaying = true
  draw()
  const finish = (ok) => {
    state.adPlaying = false
    if (ok) executeProp(type)
    else { propToast('未完整观看，未获得道具'); draw() }
  }
  const simulate = () => {
    propToast('广告模拟播放中…')
    draw()
    setTimeout(() => finish(true), 2000)
  }
  if (!AD_UNIT_ID || typeof wx.createRewardedVideoAd !== 'function') return simulate()
  try {
    const ad = wx.createRewardedVideoAd({ adUnitId: AD_UNIT_ID })
    ad.onClose((res) => finish(!res || res.isEnded))
    ad.onError(() => simulate())
    ad.show().catch(() => ad.load().then(() => ad.show()).catch(simulate))
  } catch (e) { simulate() }
}

function onTapTile(i) {
  if (state.finished || state.atlasPopup || state.popup || state.inputLock || state.propConfirm || state.adPlaying) return
  if (state.mode === 'poem') return onTapPoemTile(i)
  const at = state.sel.indexOf(i)
  if (at >= 0) state.sel.splice(at, 1)
  else state.sel.push(i)
  const word = state.sel.map((j) => state.tiles[j].ch).join('')
  // 命中且不可延长时消除
  const canExtend = canExtendWord(word)
  if (isAcceptedWord(word) && !canExtend) {
    if (state.usedWords) state.usedWords.add(word)
    if (state.eliminatedWords) state.eliminatedWords.add(word)
    state.sel.forEach((j) => { state.tiles[j].gone = true })
    state.sel = []
    state.done++
    dequeueTarget(word)
    if (state.mode === 'atlas') return onAtlasEliminate(word)
    if (state.mode === 'geo') return onGeoEliminate(word)
    if (isZoneMode()) return onZoneEliminate(word)
    if (state.mode === 'pk') {
      state.toast = '消除「' + word + '」'
      refillTiles()
      if (state.done >= state.target) return finishPk(true)
      draw(); return
    }
    state.toast = '消除「' + word + '」'
    refillTiles()
    if (state.done >= state.target) return state.mode==='daily' ? finishDaily(true) : finishLevel(true)
  } else if (state.sel.length >= baseSlotCount() && !canExtend) {
    // 填满当前空格子仍未命中才判错：先红闪+toast 说明并锁定约900ms，再刷新棋盘扣 2 秒
    state.errors++
    state.timeLeft = Math.max(0, state.timeLeft - 2)
    const wrongWord = word
    wrongFeedback(wrongWord, () => {
      if (state.finished) return
      if (state.timeLeft <= 0) {
        return state.mode === 'atlas' ? finishAtlasPlay(false) : state.mode === 'geo' ? finishGeo(false) : isZoneMode() ? finishZone(false)
          : state.mode === 'pk' ? finishPk(state.done > state.pkOpp)
          : state.mode==='daily' ? finishDaily(false) : finishLevel(false)
      }
      state.toast = ''
      if (state.mode === 'atlas') { buildBoard(state.boardSize, pickAtlasNames(state.boardSize)); updateAtlasHint() }
      else if (state.mode === 'geo') { buildBoard(state.boardSize, pickGeoWords()); updateGeoHint() }
      else if (isZoneMode()) { buildBoard(state.boardSize, pickZoneWords()); updateZoneHint() }
      else buildBoard(state.boardSize, state.playWords)
    })
    return
  }
  draw()
}

// 拼对人名：弹人物卡展示（暂停计时），记入本局名单
function onAtlasEliminate(name) {
  const fig = state.atlasNameMap[name]
  refillTiles()
  if (fig && !state.atlasFound.some((f) => f.name === fig.name)) {
    state.atlasFound.push(fig)
  }
  state.toast = ''
  updateAtlasHint()
  state.atlasPopup = fig || null
  if (!state.atlasPopup && state.done >= state.target) return finishAtlasPlay(true)
  draw()
}

function closeAtlasPopup() {
  state.atlasPopup = null
  if (state.done >= state.target) return finishAtlasPlay(true)
  if (state.timeLeft <= 0) return finishAtlasPlay(false)
  draw()
}

function finishAtlasPlay(win) {
  if (state.finished) return
  state.finished = true
  clearInterval(state.timer)
  state.timer = null
  state.atlasPopup = null
  state.result = { win, stars: win ? (state.errors === 0 ? 3 : 2) : 0, used: 90 - state.timeLeft }
  state.screen = 'result'
  draw()
}

// 成绩上报：带上微信授权（或手动设置）的昵称头像，排行榜展示用
function submitScore(mode, score, timeSec) {
  if (!state.online || !state.openid) return
  const prof = state.userProfile || {}
  api.submitScore({
    openid: state.openid,
    nickname: prof.nickName || '汉字玩家',
    avatarUrl: prof.avatarUrl || '',
    mode, score, timeSec
  }).catch(() => {})
}

function finishLevel(win) {
  if (state.finished) return
  state.finished = true
  clearInterval(state.timer)
  state.timer = null
  const lv = state.levels[state.levelIdx]
  const used = lv.timeLimitSec - state.timeLeft
  const stars = win ? (state.errors === 0 ? 3 : state.timeLeft >= lv.timeLimitSec * 0.4 ? 2 : 1) : 0
  state.result = { win, stars, used }
  state.screen = 'result'
  if (win) {
    const prev = state.progress.levelStars[lv.levelNo] || 0
    if (stars > prev) { state.progress.levelStars[lv.levelNo] = stars; state.progress.totalStars += stars - prev }
    state.progress.currentLevel = Math.max(state.progress.currentLevel || 1, Math.min(120, lv.levelNo + 1))
    saveProgress()
  }
  if (state.online && state.openid) {
    if (win) api.saveProgress({ openid: state.openid, levelId: lv.id, stars, timeSec: used }).catch(() => {})
    submitScore('SPRINT', state.done * 100 + stars * 50, used)
  }
  draw()
}


// ---------- 玩家进度（本地存储） ----------
const RANKS = [[0,'童生'],[10,'秀才'],[30,'举人'],[60,'进士'],[100,'探花'],[150,'榜眼'],[220,'状元']]
function rankOf(stars){ let r=RANKS[0][1]; for(const [t,n] of RANKS) if(stars>=t) r=n; return r }
function loadProgress(){
  try{
    const p = wx.getStorageSync('playerProgress')
    if(p && typeof p==='object') state.progress = Object.assign(state.progress,p)
    state.dailyDoneDate = wx.getStorageSync('dailyDoneDate') || ''
  }catch(e){}
  state.levelIdx = Math.max(0, Math.min(119,(state.progress.currentLevel||1)-1))
}
function saveProgress(){ try{ wx.setStorageSync('playerProgress', state.progress) }catch(e){} }
function todayStr(){ const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0') }

// 每日一题：日期种子选词，4x4 消4词 90秒，不影响闯关进度
function startDaily(){
  const begin = () => {
    resetPlayState()
    state.mode='daily'; state.target=4; state.timeLeft=90; state.boardSize=4
    state.playWords=state.words; state.playWordSet=state.wordSet
    state.screen='play'
    let seed=0; for(const c of todayStr()) seed=(seed*31+c.charCodeAt(0))>>>0
    const rnd=()=>{ seed=(seed*1664525+1013904223)>>>0; return seed/4294967296 }
    const pool=[...new Set(state.words)].filter(w=>w.length>=2&&w.length<=4)
    const picks=[]; const used=new Set()
    while(picks.length<4 && used.size<pool.length){ const i=Math.floor(rnd()*pool.length); if(!used.has(i)){used.add(i);picks.push(pool[i])} }
    buildBoard(4,picks)
    startTimer(()=>finishDaily(false))
    draw()
  }
  if(state.online) api.daily().then(begin).catch(begin); else begin()
}
function finishDaily(win){
  if(state.finished) return
  state.finished=true; clearInterval(state.timer); state.timer=null
  const stars=win?(state.errors===0?3:state.timeLeft>=36?2:1):0
  state.result={win,stars,used:90-state.timeLeft}
  state.screen='result'
  if(win){ state.dailyDoneDate=todayStr(); try{wx.setStorageSync('dailyDoneDate',state.dailyDoneDate)}catch(e){} }
  submitScore('DAILY', state.done*100+stars*50, state.result.used)
  draw()
}


// ---------- 诗词：给上句拼下句，一局3联 / 120秒 ----------
let poemsCache = null
const POEM_FALLBACK = [
  { upperLine:'床前明月光', lowerLine:'疑是地上霜', author:'李白', dynasty:'唐', title:'静夜思', note:'月光洒在床前，仿佛地上泛起一层秋霜。' },
  { upperLine:'白日依山尽', lowerLine:'黄河入海流', author:'王之涣', dynasty:'唐', title:'登鹳雀楼', note:'落日傍山而没，黄河奔腾入海，气象壮阔。' },
  { upperLine:'海内存知己', lowerLine:'天涯若比邻', author:'王勃', dynasty:'唐', title:'送杜少府之任蜀州', note:'只要有知己在，四海之内天涯也如近邻。' },
  { upperLine:'欲穷千里目', lowerLine:'更上一层楼', author:'王之涣', dynasty:'唐', title:'登鹳雀楼', note:'想看得更远，就要再登高一层。' },
  { upperLine:'春眠不觉晓', lowerLine:'处处闻啼鸟', author:'孟浩然', dynasty:'唐', title:'春晓', note:'春夜酣睡不知天亮，醒来处处鸟鸣。' },
  { upperLine:'明月几时有', lowerLine:'把酒问青天', author:'苏轼', dynasty:'宋', title:'水调歌头', note:'举杯向青天发问，明月何时才有。' }
]
function startPoem() {
  const begin = (rows) => {
    const usable = (rows || []).filter((r) => r && r.upperLine && r.lowerLine &&
      (r.lowerLine.length === 5 || r.lowerLine.length === 7))
    const pool = usable.length >= 3 ? usable : POEM_FALLBACK
    resetPlayState()
    state.mode = 'poem'; state.target = 3; state.timeLeft = 120; state.boardSize = 4
    const seenPoem = new Set()
    const uniqPool = pool.filter((r) => { const k = r.upperLine + '|' + r.lowerLine; if (seenPoem.has(k)) return false; seenPoem.add(k); return true })
    state.poemQueue = shuffle(uniqPool).slice(0, 3)
    state.poemIdx = 0; state.poemFound = []
    state.playWords = state.words; state.playWordSet = state.wordSet
    state.screen = 'play'
    buildPoemBoard()
    startTimer(() => finishPoem(false))
    draw()
  }
  if (poemsCache) return begin(poemsCache)
  if (state.online) api.poems().then((rows) => { poemsCache = rows; begin(rows) }).catch(() => begin(null))
  else begin(null)
}
function curPoem() { return state.poemQueue[state.poemIdx] }
function buildPoemBoard() {
  const poem = curPoem(); if (!poem) return
  const size = 4, total = 16
  const cells = new Array(total).fill('')
  const positions = shuffle([...Array(total).keys()])
  poem.lowerLine.split('').forEach((ch, k) => { cells[positions[k]] = ch })
  // 干扰字：其他诗句与词库单字
  const disturb = shuffle((poemsCache || POEM_FALLBACK).map((r) => r.lowerLine).join('').split('')
    .concat(state.words.join('').split('')))
  let di = 0
  for (let i = 0; i < total; i++) if (!cells[i]) cells[i] = disturb[di++ % disturb.length]
  const margin = 18, gap = 8
  const top = 252 + TOP
  const tileSize = Math.min((W - margin * 2 - gap * (size - 1)) / size,
    (H - top - 96 - gap * (size - 1)) / size)
  const left = (W - tileSize * size - gap * (size - 1)) / 2
  state.tiles = cells.map((ch, i) => ({
    ch, x: left + (i % size) * (tileSize + gap),
    y: top + Math.floor(i / size) * (tileSize + gap), size: tileSize, gone: false
  }))
  state.sel = []
  state.hintTiles = []
}
function onTapPoemTile(i) {
  if (state.inputLock) return
  const at = state.sel.indexOf(i)
  if (at >= 0) state.sel.splice(at, 1)
  else state.sel.push(i)
  const poem = curPoem()
  if (state.sel.length >= poem.lowerLine.length) {
    const word = state.sel.map((j) => state.tiles[j].ch).join('')
    if (word === poem.lowerLine) {
      state.sel.forEach((j) => { state.tiles[j].gone = true })
      state.sel = []; state.done++; state.poemFound.push(poem); state.toast = ''
      state.popup = {
        title: '赏析', main: poem.upperLine + '，' + poem.lowerLine,
        sub: (poem.dynasty || '') + ' · ' + (poem.author || '') + (poem.title ? '《' + poem.title + '》' : ''),
        body: poem.note || '', foot: '',
        btn: state.done >= state.target ? '完成本局' : '下一联',
        onClose: () => {
          if (state.done >= state.target) return finishPoem(true)
          state.poemIdx++; buildPoemBoard(); draw()
        }
      }
    } else {
      state.errors++
      state.timeLeft = Math.max(0, state.timeLeft - 2)
      const wrongWord = word
      // 红闪+toast 反馈约900ms（保留已选字展示），之后只清选择、不刷新棋盘
      wrongFeedback(wrongWord, () => {
        state.sel = []
        state.toast = ''
        if (state.timeLeft <= 0) return finishPoem(false)
      })
      return
    }
  }
  draw()
}
function finishPoem(win) {
  if (state.finished) return
  state.finished = true; clearInterval(state.timer); state.timer = null; state.popup = null
  state.result = { win, stars: win ? (state.errors === 0 ? 3 : 2) : 0, used: 120 - state.timeLeft }
  state.screen = 'result'; draw()
}

// ---------- 神州大地：随机省份拼词，消4词 / 90秒 ----------
// 词库优先后端 /api/game/geo（后台可维护），失败/离线用本地 geo.js 兜底
let geoCache = null // 省份 -> {词: 类别}
function startGeo() {
  const begin = (data) => {
  const provs = Object.keys(data).filter((p) => Object.keys(data[p]).length >= 4)
  const prov = provs[Math.floor(Math.random() * provs.length)]
  resetPlayState()
  state.mode = 'geo'; state.geoProv = prov; state.geoFound = []; state.geoHintCat = ''
  state.geoWordCat = Object.assign({}, data[prov])
  state.playWords = Object.keys(state.geoWordCat)
  state.playWordSet = new Set(state.playWords)
  state.target = 4; state.timeLeft = 90; state.boardSize = 4
  state.screen = 'play'
  buildBoard(4, pickGeoWords()); updateGeoHint()
  startTimer(() => finishGeo(false))
  draw()
  }
  if (geoCache) return begin(geoCache)
  const local = {}
  Object.keys(GEO).forEach((prov) => {
    local[prov] = {}
    Object.keys(GEO[prov]).forEach((cat) => GEO[prov][cat].forEach((w) => { local[prov][w] = cat }))
  })
  if (state.online) {
    api.geo().then((rows) => {
      const data = {}
      ;(rows || []).forEach((r) => {
        if (!r || !r.province || !r.text) return
        if (!data[r.province]) data[r.province] = {}
        data[r.province][r.text] = r.category || ''
      })
      if (Object.keys(data).length) { geoCache = data; begin(data) } else begin(local)
    }).catch(() => begin(local))
  } else begin(local)
}
// 通用专区引擎（神州大地/国粹/山河湖海共用）：选词、提示、补位、弹卡、结算参数化
function isZoneMode() { return state.mode === 'guocui' || state.mode === 'shanhe' }
function pickSeedWords(foundWords) {
  const found = new Set(foundWords)
  const uniq = [...new Set(state.playWords)].filter((w) => !found.has(w) &&
    !(state.usedWords && state.usedWords.has(w)) && !(state.seededWords || []).includes(w))
  if (uniq.length) return shuffle(uniq).slice(0, 4)
  return shuffle([...(state.eliminatedWords || [])].filter((w) => !(state.seededWords || []).includes(w))).slice(0, 4)
}
function refillSeededWord(next) {
  const goneIdx = state.tiles.map((t, i) => (t.gone ? i : -1)).filter((i) => i >= 0)
  const pool = shuffle(state.playWords.join('').split(''))
  if (next) {
    const others = shuffle(state.tiles.map((t, i) => i).filter((i) => !state.tiles[i].gone))
    const positions = shuffle(goneIdx).concat(others)
    next.split('').forEach((ch, k) => {
      const t = state.tiles[positions[k]]; t.ch = ch; t.gone = false
    })
    state.seededWords = (state.seededWords || []).concat(next)
    if (state.usedWords) state.usedWords.add(next)
  }
  state.tiles.forEach((t, i) => {
    if (t.gone) { t.ch = pool[i % pool.length]; t.gone = false }
  })
}
function hintFromSeeded(foundWords) {
  const found = new Set(foundWords)
  const seeded = (state.seededWords || []).filter((w) => !found.has(w))
  return seeded.length ? seeded[0] : ''
}
function pickGeoWords() { return pickSeedWords(state.geoFound.map((x) => x.word)) }
function updateGeoHint() {
  state.geoHintWord = hintFromSeeded(state.geoFound.map((x) => x.word))
  state.geoHintCat = state.geoHintWord ? state.geoWordCat[state.geoHintWord] : ''
}
function onGeoEliminate(word) {
  const cat = state.geoWordCat[word] || ''
  if (!state.geoFound.some((x) => x.word === word)) state.geoFound.push({ word, cat })
  refillSeededWord(pickGeoWords()[0])
  state.toast = ''; updateGeoHint()
  state.popup = {
    title: '神州大地 · ' + state.geoProv, main: word, sub: state.geoProv + ' · ' + cat,
    body: '', foot: '已拼 ' + state.done + '/' + state.target + ' 词',
    btn: state.done >= state.target ? '点亮' + state.geoProv : '继续',
    onClose: () => { if (state.done >= state.target) return finishGeo(true); draw() }
  }
  draw()
}
function finishGeo(win) {
  if (state.finished) return
  state.finished = true; clearInterval(state.timer); state.timer = null; state.popup = null
  state.result = { win, stars: win ? (state.errors === 0 ? 3 : 2) : 0, used: 90 - state.timeLeft }
  state.screen = 'result'; draw()
}

// ---------- 国粹专区 / 山河湖海专区（随机分区 -> 直接消） ----------
const ZONE_DEFS = {
  guocui: { title: '国粹专区', data: GUOCUI, winText: '国粹达人', againLabel: '再来一局 · 随机分区' },
  shanhe: { title: '山河湖海', data: SHANHE, winText: '踏遍山河', againLabel: '再来一局 · 随机类别' }
}
const zoneCache = {} // key -> {分区: [词]}，后端词库缓存
function startZone(key) {
  const def = ZONE_DEFS[key]
  const begin = (data) => {
    const sections = Object.keys(data).filter((sec) =>
      [...new Set((data[sec] || []).filter((w) => w.length >= 2 && w.length <= 4))].length >= 4)
    const section = sections[Math.floor(Math.random() * sections.length)]
    const words = [...new Set((data[section] || []).filter((w) => w.length >= 2 && w.length <= 4))]
    resetPlayState()
    state.mode = key
    state.zone = { key, title: def.title, section, words, found: [], hintWord: '',
      winText: def.winText, againLabel: def.againLabel, againAction: () => startZone(key) }
    state.playWords = words
    state.playWordSet = new Set(words)
    state.target = 4; state.timeLeft = 90; state.boardSize = 4
    state.screen = 'play'
    buildBoard(4, pickZoneWords()); updateZoneHint()
    startTimer(() => finishZone(false))
    draw()
  }
  if (zoneCache[key]) return begin(zoneCache[key])
  if (state.online && api.zone) {
    api.zone(key.toUpperCase()).then((rows) => {
      const data = {}
      ;(rows || []).forEach((r) => {
        if (!r || !r.category || !r.text) return
        if (!data[r.category]) data[r.category] = []
        if (!data[r.category].includes(r.text)) data[r.category].push(r.text)
      })
      if (Object.keys(data).length) { zoneCache[key] = data; begin(data) } else begin(def.data)
    }).catch(() => begin(def.data))
  } else begin(def.data)
}
function pickZoneWords() { return pickSeedWords(state.zone.found) }
function updateZoneHint() { state.zone.hintWord = hintFromSeeded(state.zone.found) }
function onZoneEliminate(word) {
  const z = state.zone
  if (!z.found.includes(word)) z.found.push(word)
  refillSeededWord(pickZoneWords()[0])
  state.toast = ''; updateZoneHint()
  state.popup = {
    title: z.title + ' · ' + z.section, main: word, sub: z.section,
    body: '', foot: '已拼 ' + state.done + '/' + state.target + ' 词',
    btn: state.done >= state.target ? '完成本局' : '继续',
    onClose: () => { if (state.done >= state.target) return finishZone(true); draw() }
  }
  draw()
}
function finishZone(win) {
  if (state.finished) return
  state.finished = true; clearInterval(state.timer); state.timer = null; state.popup = null
  state.result = { win, stars: win ? (state.errors === 0 ? 3 : 2) : 0, used: 90 - state.timeLeft }
  state.screen = 'result'; draw()
}

// ---------- PK对战：人机1v1同题竞速，先消5词 / 120秒 ----------
function startPk() {
  resetPlayState()
  state.mode = 'pk'; state.target = 5; state.timeLeft = 120; state.boardSize = 4
  state.pkOpp = 0; state.pkDelta = 0
  try { state.pkScore = wx.getStorageSync('pkScore') || 0 } catch (e) { state.pkScore = 0 }
  state.playWords = state.words; state.playWordSet = state.wordSet
  state.screen = 'play'
  buildBoard(4, state.playWords)
  startTimer(() => finishPk(state.done > state.pkOpp))
  schedulePkOpp()
  draw()
}
function schedulePkOpp() {
  clearTimeout(state.pkTimer)
  state.pkTimer = setTimeout(() => {
    if (state.finished || state.mode !== 'pk' || state.screen !== 'play') return
    if (!state.popup && !state.inputLock && !state.propConfirm && !state.adPlaying) {
      state.pkOpp++
      if (state.pkOpp >= state.target) return finishPk(false)
      draw()
    }
    schedulePkOpp()
  }, 2500 + Math.random() * 2000)
}
function finishPk(win) {
  if (state.finished) return
  state.finished = true; clearInterval(state.timer); state.timer = null
  clearTimeout(state.pkTimer); state.pkTimer = null; state.popup = null
  const drawGame = state.done === state.pkOpp && !win && state.done < state.target
  state.pkDelta = win ? 20 : drawGame ? 0 : -10
  state.pkScore = Math.max(0, (state.pkScore || 0) + state.pkDelta)
  try { wx.setStorageSync('pkScore', state.pkScore) } catch (e) {}
  state.result = { win, drawGame, stars: win ? 3 : 0, used: 120 - state.timeLeft }
  submitScore('PK', state.done * 100 + (win ? 200 : drawGame ? 50 : 0), state.result.used)
  state.screen = 'result'; draw()
}

// ---------- 排行榜 ----------
const RANK_TABS = [['ALL', '全部'], ['SPRINT', '闯关'], ['DAILY', '每日'], ['PK', 'PK']]
// 离线兜底模拟数据（界面会标注「模拟数据」，不冒充真实排名）
const RANK_MOCK = [
  { nickname: '状元郎', avatarUrl: '', score: 650, mode: 'SPRINT', createdAt: '' },
  { nickname: '翰林学士', avatarUrl: '', score: 580, mode: 'SPRINT', createdAt: '' },
  { nickname: '探花娘子', avatarUrl: '', score: 520, mode: 'DAILY', createdAt: '' },
  { nickname: '汉字玩家', avatarUrl: '', score: 450, mode: 'PK', createdAt: '' },
  { nickname: '秀才公', avatarUrl: '', score: 380, mode: 'SPRINT', createdAt: '' }
]
const rankAvatarCache = {} // url -> {img, ok}
function rankAvatar(url) {
  if (!url) return null
  const hit = rankAvatarCache[url]
  if (hit) return hit.ok ? hit.img : null
  const entry = { img: null, ok: false }
  rankAvatarCache[url] = entry
  try {
    const img = wx.createImage()
    img.onload = () => { entry.img = img; entry.ok = true; if (state.screen === 'rank') draw() }
    img.onerror = () => { entry.ok = false }
    img.src = url
  } catch (e) {}
  return null
}
function loadRank(tab) {
  state.screen = 'rank'
  if (tab) state.rankTab = tab
  state.rankRows = []
  state.rankLoading = true
  state.rankOffline = false
  state.rankScroll = 0
  draw()
  api.rank(state.rankTab, state.openid)
    .then((rows) => {
      state.rankLoading = false
      state.rankRows = Array.isArray(rows) ? rows : []
      state.rankRows.forEach((r) => rankAvatar(r.avatarUrl))
      draw()
    })
    .catch(() => {
      state.rankLoading = false
      state.rankOffline = true
      state.rankRows = RANK_MOCK.slice()
      draw()
    })
}
function isMyRankRow(row) {
  if (!row) return false
  if (row.mine) return true
  const prof = state.userProfile
  return !!(prof && prof.nickName && row.nickname === prof.nickName &&
    (row.avatarUrl || '') === (prof.avatarUrl || ''))
}


// ---------- 历史人物 ----------
const DYNASTY_ORDER = ['商', '西周', '东周（春秋/战国）', '秦', '西汉', '东汉', '三国', '西晋',
  '东晋十六国', '南北朝', '隋', '唐', '五代十国', '宋（北宋/南宋）', '辽金西夏', '元', '明', '清', '近代']
const RARITY_COLORS = { '传说': '#c9971c', '稀有': '#7a4fa3', '普通': '#8a7a63' }
const figuresCache = {} // dynasty -> 人物数组

// ---------- 绘制 ----------
function roundRect(x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function text(str, x, y, size, color, align) {
  ctx.fillStyle = color || COLORS.ink
  ctx.font = size + 'px "Songti SC", SimSun, serif'
  ctx.textAlign = align || 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(str, x, y)
}

function purpleGrad(x, y, w) {
  const g = ctx.createLinearGradient(x, y, x + w, y)
  g.addColorStop(0, COLORS.purple); g.addColorStop(1, COLORS.purple2)
  return g
}
// 白色圆角卡片 + 柔和投影 + 细描边
function card(x, y, w, h, r) {
  ctx.save()
  ctx.shadowColor = 'rgba(90,80,160,0.13)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 5
  ctx.fillStyle = COLORS.card
  roundRect(x, y, w, h, r || 18); ctx.fill()
  ctx.restore()
  ctx.strokeStyle = 'rgba(230,218,196,0.9)'; ctx.lineWidth = 1
  roundRect(x, y, w, h, r || 18); ctx.stroke()
}
function button(label, x, y, w, h, primary) {
  ctx.save()
  ctx.shadowColor = primary ? 'rgba(106,92,255,0.38)' : 'rgba(90,80,160,0.14)'
  ctx.shadowBlur = primary ? 14 : 10; ctx.shadowOffsetY = 5
  ctx.fillStyle = primary ? purpleGrad(x, y, w) : COLORS.card
  roundRect(x, y, w, h, Math.min(18, h / 2)); ctx.fill()
  ctx.restore()
  if (!primary) { ctx.strokeStyle = COLORS.line; roundRect(x, y, w, h, Math.min(18, h / 2)); ctx.stroke() }
  text(label, x + w / 2, y + h / 2 + 1, 17, primary ? '#ffffff' : COLORS.navy)
  return { x, y, w, h }
}
// 淡山水/云纹/亭台剪影装饰（低透明度，浅色屏通用）
function drawScenery() {
  ctx.save()
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#fdf8ee'); g.addColorStop(0.55, COLORS.bg); g.addColorStop(1, '#f6ead6')
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  // 远山多层
  ;[[H-150,120,'rgba(139,92,246,0.07)',0],[H-105,95,'rgba(59,130,246,0.08)',60],[H-62,70,'rgba(34,160,107,0.09)',20]].forEach(([base,hh,color,off])=>{
    ctx.fillStyle=color; ctx.beginPath(); ctx.moveTo(-10,base)
    for(let i=0;i<=5;i++){const x=-10+(W+20)*i/5;const y=base-hh*(0.45+0.55*Math.abs(Math.sin(i*1.7+off)))
      ctx.lineTo(x-(W/5)/2,base-hh*0.25);ctx.lineTo(x,y)}
    ctx.lineTo(W+10,H);ctx.lineTo(-10,H);ctx.closePath();ctx.fill()
  })
  // 云纹
  ctx.strokeStyle='rgba(139,92,246,0.16)'; ctx.lineWidth=2.2; ctx.lineCap='round'
  ;[[52,TOP+16],[W-58,TOP+30],[40,H*0.55]].forEach(([cx,cy],k)=>{
    ctx.beginPath();ctx.moveTo(cx-34,cy)
    ctx.quadraticCurveTo(cx-16,cy-11,cx,cy);ctx.quadraticCurveTo(cx+18,cy+9,cx+36,cy-2);ctx.stroke()
    ctx.beginPath();ctx.arc(cx+(k?14:-14),cy-8,7,Math.PI*0.9,Math.PI*2.2);ctx.stroke()
  })
  // 亭台剪影（左下/右下淡）
  const pavilion=(x,y,sc,color)=>{ctx.fillStyle=color;ctx.save();ctx.translate(x,y);ctx.scale(sc,sc)
    ctx.beginPath();ctx.moveTo(-30,0);ctx.quadraticCurveTo(0,-14,30,0);ctx.lineTo(20,4);ctx.lineTo(-20,4);ctx.closePath();ctx.fill()
    ctx.fillRect(-16,4,4,22);ctx.fillRect(12,4,4,22);ctx.fillRect(-20,26,40,3)
    ctx.beginPath();ctx.moveTo(-22,34);ctx.quadraticCurveTo(0,24,22,34);ctx.lineTo(15,38);ctx.lineTo(-15,38);ctx.closePath();ctx.fill()
    ctx.fillRect(-12,38,3,18);ctx.fillRect(9,38,3,18);ctx.restore()}
  pavilion(38,H-118,1,'rgba(106,92,255,0.10)')
  pavilion(W-40,H-96,0.8,'rgba(229,72,77,0.08)')
  // 荷叶小点缀
  ctx.fillStyle='rgba(34,160,107,0.14)'
  ;[[W-52,H-52,16],[W-86,H-40,11],[54,H-44,12]].forEach(([x,y,r])=>{
    ctx.beginPath();ctx.ellipse(x,y,r,r*0.45,-0.3,0,Math.PI*2);ctx.fill()})
  ctx.restore()
}
function pill(x, y, w, h, fill) {
  ctx.save(); ctx.shadowColor='rgba(90,80,160,0.12)'; ctx.shadowBlur=8; ctx.shadowOffsetY=3
  ctx.fillStyle = fill || '#ffffff'; roundRect(x,y,w,h,h/2); ctx.fill(); ctx.restore()
  ctx.strokeStyle=COLORS.line; roundRect(x,y,w,h,h/2); ctx.stroke()
}


// ---------- 玩法屏模式背景（纯 Canvas 装饰，低对比不干扰字块） ----------
// 闯关/每日保持原宣纸底；神州大地=青绿山水，诗词=水墨梅花，历史人物=竹简古铜
// 国粹=朱红金纹，山河湖海=藏青水墨，PK=深色竞技场红蓝对抗
function drawModeBackground() {
  if (state.mode === 'pk') {
    const g = ctx.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, '#2a2160'); g.addColorStop(0.55, '#1d1850'); g.addColorStop(1, '#120e38')
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
    ctx.save()
    // 红蓝对抗光晕（左红右蓝）
    ;[[W * 0.08, H * 0.34, 'rgba(59,130,246,0.38)'], [W * 0.92, H * 0.34, 'rgba(168,85,247,0.40)'],
      [W * 0.05, H * 0.85, 'rgba(59,130,246,0.20)'], [W * 0.95, H * 0.85, 'rgba(229,72,77,0.22)']].forEach(([x, y, c]) => {
      const rg = ctx.createRadialGradient(x, y, 6, x, y, W * 0.62)
      rg.addColorStop(0, c); rg.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H)
    })
    // 中央 VS 水印
    ctx.globalAlpha = 0.10; text('VS', W / 2, H * 0.56, 150, '#ffffff'); ctx.globalAlpha = 1
    // 金色奖杯装饰（右上）
    ctx.save(); ctx.translate(W - 52, TOP + 150); ctx.globalAlpha = 0.9
    ctx.fillStyle = '#F5A623'
    ctx.beginPath(); ctx.moveTo(-16,-20); ctx.lineTo(16,-20); ctx.lineTo(12,6); ctx.quadraticCurveTo(0,16,-12,6); ctx.closePath(); ctx.fill()
    ctx.strokeStyle = '#F5A623'; ctx.lineWidth = 4
    ctx.beginPath(); ctx.arc(-19,-12,8,Math.PI*0.5,Math.PI*1.6); ctx.stroke()
    ctx.beginPath(); ctx.arc(19,-12,8,-Math.PI*0.6,Math.PI*0.5); ctx.stroke()
    ctx.fillRect(-3,12,6,10); ctx.fillRect(-12,22,24,5)
    text('★',0,-6,15,'#fff3d6'); ctx.restore()
    // 竞技场斜纹光带
    ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 14
    for (let i = -2; i < 7; i++) {
      ctx.beginPath(); ctx.moveTo(i * 90, H + 20); ctx.lineTo(i * 90 + 220, -20); ctx.stroke()
    }
    ctx.restore()
  } else if (state.mode === 'guocui') {
    const g = ctx.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, '#fdf3e9'); g.addColorStop(0.5, '#fbe9dc'); g.addColorStop(1, '#f7dcc8')
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
    ctx.save()
    // 淡朱红祥云团纹（散布卷云弧线）
    ctx.strokeStyle = 'rgba(176,58,46,0.20)'; ctx.lineWidth = 2.4
    ;[[52, TOP + 90], [W - 52, TOP + 130], [44, H * 0.62], [W - 44, H * 0.78], [W / 2, H - 130]].forEach(([cx, cy], k) => {
      for (let r = 10; r <= 34; r += 8) {
        ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI * (k % 2 ? 0.2 : 0.8), Math.PI * (k % 2 ? 1.6 : 2.4)); ctx.stroke()
      }
    })
    ctx.globalAlpha = 0.06; text('粹', W * 0.86, H * 0.40, 170, '#8f2418'); ctx.globalAlpha = 1
    // 金回纹双边框
    ctx.strokeStyle = 'rgba(245,166,35,0.55)'; ctx.lineWidth = 2; roundRect(10, 10, W - 20, H - 20, 20); ctx.stroke()
    ctx.strokeStyle = 'rgba(229,72,77,0.35)'; ctx.lineWidth = 1; roundRect(17, 17, W - 34, H - 34, 16); ctx.stroke()
    ctx.strokeStyle = 'rgba(160,110,30,0.9)'; ctx.lineWidth = 2.2
    ;[[10, 10, 1, 1], [W - 10, 10, -1, 1], [10, H - 10, 1, -1], [W - 10, H - 10, -1, -1]].forEach(([x, y, sx, sy]) => {
      ctx.beginPath()
      ctx.moveTo(x + 38 * sx, y); ctx.lineTo(x, y); ctx.lineTo(x, y + 38 * sy)
      ctx.moveTo(x + 28 * sx, y + 9 * sy); ctx.lineTo(x + 9 * sx, y + 9 * sy); ctx.lineTo(x + 9 * sx, y + 28 * sy)
      ctx.moveTo(x + 19 * sx, y + 18 * sy); ctx.lineTo(x + 18 * sx, y + 18 * sy)
      ctx.stroke()
    })
    ctx.restore()
  } else if (state.mode === 'shanhe') {
    const g = ctx.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, '#eef3fb'); g.addColorStop(0.5, '#d7e5f4'); g.addColorStop(1, '#b3cbe6')
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
    ctx.save()
    // 白色淡远山剪影（多层）
    const layers = [
      { base: H - 170, h: 150, color: 'rgba(255,255,255,0.38)', off: 30 },
      { base: H - 120, h: 115, color: 'rgba(70,110,160,0.28)', off: 90 },
      { base: H - 76, h: 80, color: 'rgba(35,70,120,0.34)', off: 10 }
    ]
    layers.forEach((L) => {
      ctx.fillStyle = L.color; ctx.beginPath(); ctx.moveTo(-10, L.base)
      const peaks = 5
      for (let i = 0; i <= peaks; i++) {
        const x = -10 + (W + 20) * i / peaks
        const y = L.base - L.h * (0.45 + 0.55 * Math.abs(Math.sin(i * 1.9 + L.off)))
        ctx.lineTo(x - (W / peaks) / 2, L.base - L.h * 0.22)
        ctx.lineTo(x, y)
      }
      ctx.lineTo(W + 10, H); ctx.lineTo(-10, H); ctx.closePath(); ctx.fill()
    })
    // 波浪纹（多行藏青弧线）
    ctx.strokeStyle = 'rgba(35,70,120,0.42)'; ctx.lineWidth = 1.8
    for (let row = 0; row < 3; row++) {
      ctx.beginPath()
      for (let x = 0; x <= W; x += 6) {
        const y = H - 52 + row * 16 + Math.sin(x / 18 + row * 1.4) * 4
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
    // 顶部云气横带
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 3
    ;[[70, TOP + 34], [W - 80, TOP + 52]].forEach(([cx, cy]) => {
      ctx.beginPath(); ctx.moveTo(cx - 44, cy)
      ctx.quadraticCurveTo(cx - 20, cy - 12, cx, cy)
      ctx.quadraticCurveTo(cx + 22, cy + 10, cx + 46, cy - 2); ctx.stroke()
    })
    ctx.restore()
  } else if (state.mode === 'geo') {
    const g = ctx.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, '#f2f8ec'); g.addColorStop(0.55, '#e2f0e0'); g.addColorStop(1, '#cde6d2')
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
    ctx.save()
    // 远山多层剪影（底部，半透明青绿）
    const layers = [
      { base: H - 150, h: 120, color: 'rgba(61,122,95,0.16)', off: 0 },
      { base: H - 110, h: 95, color: 'rgba(46,125,107,0.20)', off: 60 },
      { base: H - 70, h: 70, color: 'rgba(31,77,63,0.22)', off: 20 }
    ]
    layers.forEach((L) => {
      ctx.fillStyle = L.color; ctx.beginPath(); ctx.moveTo(-10, L.base)
      const peaks = 5
      for (let i = 0; i <= peaks; i++) {
        const x = -10 + (W + 20) * i / peaks
        const y = L.base - L.h * (0.45 + 0.55 * Math.abs(Math.sin(i * 1.7 + L.off)))
        ctx.lineTo(x - (W / peaks) / 2, L.base - L.h * 0.25)
        ctx.lineTo(x, y)
      }
      ctx.lineTo(W + 10, H); ctx.lineTo(-10, H); ctx.closePath(); ctx.fill()
    })
    // 云纹（顶部两侧卷云弧线）
    ctx.strokeStyle = 'rgba(61,122,95,0.35)'; ctx.lineWidth = 2
    ;[[36, TOP + 30], [W - 36, TOP + 44]].forEach(([cx, cy], k) => {
      for (let r = 8; r <= 24; r += 8) {
        ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI * (k ? 0.1 : 0.9), Math.PI * (k ? 1.5 : 2.3)); ctx.stroke()
      }
    })
    // 水波纹底边
    ctx.strokeStyle = 'rgba(46,125,107,0.4)'; ctx.lineWidth = 1.6
    for (let row = 0; row < 2; row++) {
      ctx.beginPath()
      for (let x = 0; x <= W; x += 6) {
        const y = H - 34 + row * 14 + Math.sin(x / 22 + row) * 3
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
    ctx.restore()
  } else if (state.mode === 'poem') {
    const pg = ctx.createLinearGradient(0,0,0,H); pg.addColorStop(0,'#fdfaf2'); pg.addColorStop(1,'#f3ecdd'); ctx.fillStyle = pg; ctx.fillRect(0, 0, W, H)
    ctx.save()
    // 淡墨晕染
    ;[[W * 0.16, H * 0.2, 90], [W * 0.88, H * 0.62, 120], [W * 0.3, H * 0.88, 80]].forEach(([x, y, r]) => {
      const rg = ctx.createRadialGradient(x, y, 4, x, y, r)
      rg.addColorStop(0, 'rgba(70,70,78,0.13)'); rg.addColorStop(1, 'rgba(70,70,78,0)')
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
    })
    // 竖排诗句水印 + 大字「诗」
    ctx.globalAlpha = 0.07; text('诗', W * 0.86, H * 0.42, 170, '#3a3a42'); ctx.globalAlpha = 1
    ctx.globalAlpha = 0.28
    '春江花月夜'.split('').forEach((ch, i) => text(ch, 26, TOP + 150 + i * 30, 17, '#6a6a72'))
    ctx.globalAlpha = 1
    // 梅花枝（右上角枝干 + 朱红小梅）
    ctx.strokeStyle = 'rgba(74,52,40,0.75)'; ctx.lineCap = 'round'
    ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(W + 4, TOP + 6)
    ctx.quadraticCurveTo(W - 70, TOP + 46, W - 128, TOP + 40); ctx.stroke()
    ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(W - 56, TOP + 40)
    ctx.quadraticCurveTo(W - 84, TOP + 78, W - 122, TOP + 88); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(W - 96, TOP + 42)
    ctx.quadraticCurveTo(W - 110, TOP + 16, W - 142, TOP + 12); ctx.stroke()
    const plums = [[W-30,TOP+24],[W-66,TOP+44],[W-104,TOP+36],[W-128,TOP+44],[W-88,TOP+72],[W-118,TOP+88],[W-140,TOP+14],[W-46,TOP+58]]
    plums.forEach(([x, y], i) => {
      ctx.fillStyle = i % 3 ? 'rgba(176,58,46,0.85)' : 'rgba(201,110,100,0.9)'
      for (let k = 0; k < 5; k++) {
        const a = k * Math.PI * 2 / 5
        ctx.beginPath(); ctx.arc(x + Math.cos(a) * 4.5, y + Math.sin(a) * 4.5, 4, 0, Math.PI * 2); ctx.fill()
      }
      ctx.fillStyle = '#e8c97a'; ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI * 2); ctx.fill()
    })
    ctx.restore()
  } else if (state.mode === 'atlas') {
    const g = ctx.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, '#fbf3df'); g.addColorStop(1, '#f0dfba')
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
    ctx.save()
    // 竹简竖条纹理
    for (let x = 14; x < W; x += 30) {
      ctx.fillStyle = 'rgba(160,120,60,0.13)'; ctx.fillRect(x, 0, 15, H)
      ctx.strokeStyle = 'rgba(120,88,40,0.28)'; ctx.lineWidth = 1
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke()
      ctx.fillStyle = 'rgba(120,88,40,0.20)'
      for (let y = 90; y < H; y += 150) ctx.fillRect(x, y + (x % 60), 15, 3)
    }
    // 青铜纹样双边框 + 四角回纹
    ctx.strokeStyle = 'rgba(180,140,70,0.5)'; ctx.lineWidth = 2
    roundRect(10, 10, W - 20, H - 20, 20); ctx.stroke()
    ctx.strokeStyle = 'rgba(180,140,70,0.32)'; ctx.lineWidth = 1
    roundRect(17, 17, W - 34, H - 34, 16); ctx.stroke()
    ctx.strokeStyle = 'rgba(122,90,42,0.8)'; ctx.lineWidth = 2.2
    ;[[10, 10, 1, 1], [W - 10, 10, -1, 1], [10, H - 10, 1, -1], [W - 10, H - 10, -1, -1]].forEach(([x, y, sx, sy]) => {
      ctx.beginPath()
      ctx.moveTo(x + 34 * sx, y); ctx.lineTo(x, y); ctx.lineTo(x, y + 34 * sy)
      ctx.moveTo(x + 24 * sx, y + 8 * sy); ctx.lineTo(x + 8 * sx, y + 8 * sy); ctx.lineTo(x + 8 * sx, y + 24 * sy)
      ctx.stroke()
    })
    // 朝代时间轴装饰线（底部道具栏上方）
    const ty = H - 112
    ctx.strokeStyle = 'rgba(122,90,42,0.55)'; ctx.lineWidth = 2
    ctx.beginPath(); ctx.moveTo(34, ty); ctx.lineTo(W - 34, ty); ctx.stroke()
    for (let i = 0; i < 9; i++) {
      const x = 34 + (W - 68) * i / 8
      ctx.fillStyle = i % 4 === 0 ? 'rgba(176,58,46,0.75)' : 'rgba(122,90,42,0.7)'
      ctx.beginPath(); ctx.arc(x, ty, i % 4 === 0 ? 4.5 : 3, 0, Math.PI * 2); ctx.fill()
    }
    ctx.restore()
  } else {
    drawScenery() // 闯关/每日：宣纸 + 淡山水
  }
}

// ---------- 首页（正式版：玩家卡/每日一题/闯关/六宫格） ----------
const DAILY_POEMS = ['春江潮水连海平','海上生明月','山重水复疑无路','欲穷千里目','落霞与孤鹜齐飞','明月松间照','大漠孤烟直','长河落日圆','会当凌绝顶','不畏浮云遮望眼','春风又绿江南岸','小荷才露尖尖角','接天莲叶无穷碧','映日荷花别样红','停车坐爱枫林晚','霜叶红于二月花','千山鸟飞绝','万径人踪灭','孤舟蓑笠翁','独钓寒江雪','日照香炉生紫烟','飞流直下三千尺','两岸猿声啼不住','轻舟已过万重山']
function drawHome() {
  const u = Math.min(1.05, Math.max(0.66, (H - TOP) / 812))
  const mx = 24, mw = W - 48
  let y = TOP + 34
  const lv = state.levels[state.levelIdx] || state.levels[0] || { chapter: '启蒙', levelNo: 1, targetWords: 3 }
  const stars = state.progress.totalStars || 0

  // 1. 玩家卡（白卡）
  const ph = 68 * u
  state.profileCardRect = { x: mx, y, w: mw, h: ph }
  card(mx, y, mw, ph, 20)
  const prof = state.userProfile
  if (prof && state.avatarImg) {
    ctx.save()
    ctx.beginPath(); ctx.arc(mx + 38, y + ph/2, 23, 0, Math.PI*2); ctx.clip()
    try { ctx.drawImage(state.avatarImg, mx + 15, y + ph/2 - 23, 46, 46) } catch (e) {}
    ctx.restore()
    ctx.strokeStyle = COLORS.purple2; ctx.lineWidth = 2
    ctx.beginPath(); ctx.arc(mx + 38, y + ph/2, 23, 0, Math.PI*2); ctx.stroke(); ctx.lineWidth = 1
  } else {
    const ag = ctx.createLinearGradient(mx+15, y, mx+61, y+ph)
    ag.addColorStop(0, COLORS.purple); ag.addColorStop(1, COLORS.purple2)
    ctx.fillStyle = ag
    ctx.beginPath(); ctx.arc(mx + 38, y + ph/2, 23, 0, Math.PI*2); ctx.fill()
    text(prof && prof.nickName ? prof.nickName[0] : '玩', mx + 38, y + ph/2 + 1, 20, '#ffffff')
  }
  const nick = prof && prof.nickName ? prof.nickName : '点击授权头像昵称'
  text(nick.length > 8 ? nick.slice(0, 8) + '…' : nick, mx + 72, y + ph/2 - 14,
    prof && prof.nickName ? 17 : 15, prof && prof.nickName ? COLORS.navy : COLORS.red, 'left')
  buttons.push({ x: mx, y, w: mw, h: ph, action: authorizeUser })
  // 段位徽章（金）+ Lv（紫蓝淡）
  const rank = rankOf(stars)
  ctx.fillStyle = '#fff1d6'; roundRect(mx + 72, y + ph/2 + 4, 54, 20, 10); ctx.fill()
  text('♛ ' + rank, mx + 99, y + ph/2 + 15, 11.5, '#d98a06')
  ctx.fillStyle = '#ece9ff'; roundRect(mx + 132, y + ph/2 + 4, 44, 20, 10); ctx.fill()
  text('Lv.' + Math.max(1, Math.floor(stars / 10) + 1), mx + 154, y + ph/2 + 15, 11.5, COLORS.purple)
  text(state.online ? '已连接' : '离线', mx + 184, y + ph/2 + 14, 11, state.online ? COLORS.green : COLORS.sub, 'left')
  text('★ ' + stars, mx + mw - 16, y + ph/2 - 14, 18, COLORS.gold, 'right')
  text('成就 › 排行 ›', mx + mw - 16, y + ph/2 + 15, 11.5, COLORS.sub, 'right')
  y += ph + 12 * u

  // 2. 标题区：深蓝大字 + 朱红印章字
  const titleY = y + 34 * u
  text('汉字极速', W/2 - 34, titleY, 42, COLORS.navy)
  ctx.save(); ctx.translate(W/2 + 76, titleY - 2); ctx.rotate(0.03)
  ctx.shadowColor = 'rgba(229,72,77,0.4)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3
  ctx.fillStyle = COLORS.red; roundRect(-19, -19, 38, 38, 10); ctx.fill()
  ctx.restore()
  text('消', W/2 + 76, titleY - 1, 24, '#ffffff')
  text('— 拼字成词 · 消除下落 —', W/2, titleY + 38 * u, 14, COLORS.sub)
  y = titleY + 54 * u

  // 3. 每日一题白卡 + 朱红去挑战
  const dh = 66 * u
  const now = new Date()
  const week = ['日','一','二','三','四','五','六'][now.getDay()]
  const doneToday = state.dailyDoneDate === todayStr()
  const poem = DAILY_POEMS[(now.getMonth()*31 + now.getDate()) % DAILY_POEMS.length]
  card(mx, y, mw, dh, 18)
  ctx.fillStyle = '#fff1d6'; roundRect(mx + 14, y + (dh-40)/2, 40, 40, 12); ctx.fill()
  text('日', mx + 34, y + dh/2 - 6, 17, '#d98a06')
  text((now.getDate()) + '', mx + 34, y + dh/2 + 13, 10, COLORS.red)
  text('每日一题', mx + 66, y + dh/2 - 14, 17, COLORS.navy, 'left')
  text((now.getMonth()+1) + '月' + now.getDate() + '日 星期' + week + ' · ' + poem, mx + 66, y + dh/2 + 15, 11.5, COLORS.sub, 'left')
  const dbw = 78, dbh = 38
  ctx.save(); ctx.shadowColor = 'rgba(229,72,77,0.35)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4
  ctx.fillStyle = doneToday ? COLORS.green : COLORS.red
  roundRect(mx + mw - dbw - 14, y + (dh-dbh)/2, dbw, dbh, 19); ctx.fill(); ctx.restore()
  text(doneToday ? '已完成' : '去挑战', mx + mw - dbw/2 - 14, y + dh/2 + 1, 15, '#ffffff')
  if (!doneToday) { ctx.fillStyle = COLORS.red; ctx.beginPath(); ctx.arc(mx + mw - 14, y + 12, 6, 0, Math.PI*2); ctx.fill()
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1 }
  buttons.push({ x: mx, y, w: mw, h: dh, action: startDaily })
  y += dh + 12 * u

  // 4. 开始闯关紫蓝渐变 + 选关白卡
  const bh = 66 * u
  const selW = 80, mainW = mw - selW - 10
  ctx.save()
  ctx.shadowColor = 'rgba(106,92,255,0.42)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 6
  ctx.fillStyle = purpleGrad(mx, y, mainW); roundRect(mx, y, mainW, bh, 20); ctx.fill()
  ctx.restore()
  text('▶  开始闯关', mx + mainW/2, y + bh/2 - 11, 21, '#ffffff')
  text(lv.chapter + ' · 第' + lv.levelNo + '关 · 目标消' + lv.targetWords + '词', mx + mainW/2, y + bh/2 + 16, 11.5, 'rgba(255,255,255,0.88)')
  buttons.push({ x: mx, y, w: mainW, h: bh, action: () => startLevel(state.levelIdx) })
  card(mx + mainW + 10, y, selW, bh, 20)
  text('♛', mx + mainW + 10 + selW/2, y + bh/2 - 14, 20, COLORS.gold)
  text('选关', mx + mainW + 10 + selW/2, y + bh/2 + 8, 15, COLORS.navy)
  text('120关', mx + mainW + 10 + selW/2, y + bh/2 + 24, 10, COLORS.sub)
  buttons.push({ x: mx + mainW + 10, y, w: selW, h: bh, action: () => {
    destroyProfileBtn()
    state.levelChapter = Math.floor(state.levelIdx / 30)
    state.levelsToast = ''; state.screen = 'levels'; draw()
  } })
  y += bh + 12 * u

  // 5. 六宫格入口：左侧彩色图标字块 + 标题副文案 + 右箭头
  const gap = 10, gw = (mw - gap) / 2
  const sbh0 = 50 * u
  const gridAvail = (H - 42) - y - sbh0 - 12 * u
  const gh = Math.max(56, Math.min(88 * u, (gridAvail - gap * 2) / 3))
  const cells = [
    { icon:'历', name:'历史人物', sub:'风流才俊 · 传世名人', color:'#22a06b', action: startRandomAtlasPlay },
    { icon:'诗', name:'诗词', sub:'唐诗宋词 · 诗意人生', color:'#F5A623', action: startPoem },
    { icon:'州', name:'神州大地', sub:'遇见中华 · 大美山河', color:'#E5484D', action: startGeo },
    { icon:'粹', name:'国粹专区', sub:'国家记忆 · 时代篇章', color:'#d93a3e', action: () => startZone('guocui') },
    { icon:'川', name:'山河湖海', sub:'名山大川 · 壮丽河山', color:'#3b82f6', action: () => startZone('shanhe') },
    { icon:'战', name:'PK对战', sub:'真人对战 · 一较高下', color:'#8B5CF6', action: startPk }
  ]
  cells.forEach((c, i) => {
    const x = mx + (i % 2) * (gw + gap), cy = y + Math.floor(i/2) * (gh + gap)
    card(x, cy, gw, gh, 18)
    const isz = Math.min(42, gh - 22)
    ctx.save(); ctx.shadowColor = 'rgba(90,80,160,0.22)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3
    ctx.fillStyle = c.color; roundRect(x + 12, cy + (gh-isz)/2, isz, isz, 13); ctx.fill(); ctx.restore()
    text(c.icon, x + 12 + isz/2, cy + gh/2 + 1, 20, '#ffffff')
    const tx = x + 12 + isz + 10
    text(c.name, tx, cy + gh/2 - 11, 16, COLORS.navy, 'left')
    text(c.sub, tx, cy + gh/2 + 13, 10, COLORS.sub, 'left')
    text('›', x + gw - 14, cy + gh/2, 18, '#c9cdd9')
    buttons.push({ x, y: cy, w: gw, h: gh, action: c.action })
  })
  y += gh * 3 + gap * 2 + 12 * u

  // 6. 底部排行榜 / 分享白卡
  const sbh = sbh0, sbw = (mw - gap) / 2
  const smallBtn = (x, icon, label, color, action) => {
    card(x, y, sbw, sbh, 16)
    ctx.fillStyle = color; roundRect(x + 14, y + (sbh-30)/2, 30, 30, 10); ctx.fill()
    text(icon, x + 29, y + sbh/2 + 1, 15, '#ffffff')
    text(label, x + 54, y + sbh/2 + 1, 16, COLORS.navy, 'left')
    buttons.push({ x, y, w: sbw, h: sbh, action })
  }
  smallBtn(mx, '★', '排行榜', COLORS.gold, loadRank)
  smallBtn(mx + sbw + gap, '享', '分享给好友', COLORS.red,
    () => wx.shareAppMessage({ title: '汉字极速消：拼字成词，你能过几关？' }))

  if (state.homeToast) {
    const tw = Math.min(W - 32, Math.max(240, state.homeToast.length * 14 + 36))
    ctx.fillStyle = 'rgba(35,38,77,0.92)'; roundRect((W-tw)/2, H - 118, tw, 40, 20); ctx.fill()
    text(state.homeToast, W/2, H - 97, state.homeToast.length > 18 ? 13 : 14, '#ffffff')
  }
  ensureProfileButton()
  text('版本号：1.0.0 · 祝您游戏愉快！', W/2, H - 26, 11, COLORS.sub)
}


// ---------- 品牌加载页 ----------
function drawLoading() {
  const cy = TOP + (H - TOP) * 0.28
  text('汉字极速', W/2 - 36, cy, 46, COLORS.navy)
  ctx.save(); ctx.translate(W/2 + 84, cy - 2); ctx.rotate(0.03)
  ctx.shadowColor = 'rgba(229,72,77,0.4)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3
  ctx.fillStyle = COLORS.red; roundRect(-20, -20, 40, 40, 11); ctx.fill(); ctx.restore()
  text('消', W/2 + 84, cy - 1, 25, '#ffffff')
  text('— 拼字成词 · 消除下落 —', W/2, cy + 46, 14, COLORS.sub)
  const demo = '龙马精神', ts = 58, gap = 10
  const sx = (W - ts * 4 - gap * 3) / 2, sy = cy + 92
  const hot = state.loadTick % 4
  for (let i = 0; i < 4; i++) {
    const bounce = i === hot ? -7 : 0
    ctx.save()
    ctx.shadowColor = i === hot ? 'rgba(106,92,255,0.4)' : 'rgba(90,80,160,0.16)'
    ctx.shadowBlur = 12; ctx.shadowOffsetY = 5
    ctx.fillStyle = i === hot ? purpleGrad(sx + i*(ts+gap), sy, ts) : '#FFF9EC'
    roundRect(sx + i * (ts + gap), sy + bounce, ts, ts, 16); ctx.fill()
    ctx.restore()
    if (i !== hot) { ctx.strokeStyle = COLORS.line; roundRect(sx + i*(ts+gap), sy + bounce, ts, ts, 16); ctx.stroke() }
    text(demo[i], sx + i * (ts + gap) + ts/2, sy + bounce + ts/2 + 1, 30, i === hot ? '#ffffff' : COLORS.navy)
  }
  const bw = W - 110, bx = 55, by = sy + ts + 58
  ctx.fillStyle = '#ece5ff'; roundRect(bx, by, bw, 12, 6); ctx.fill()
  if (state.loadPct > 0) {
    ctx.fillStyle = purpleGrad(bx, by, bw)
    roundRect(bx, by, Math.max(12, bw * state.loadPct / 100), 12, 6); ctx.fill()
  }
  text(LOAD_STAGES[state.loadStage] + ' ' + state.loadPct + '%', W/2, by + 34, 14, COLORS.sub)
  text('腹有诗书气自华', W/2, H - 72, 16, COLORS.gold)
  text('适龄提示 8+  ·  汉字极速消 v1.0.0', W/2, H - 40, 11, COLORS.sub)
}

// ---------- 全部关卡（选关） ----------
function drawLevels() {
  const ch = state.levelChapter
  const cur = state.progress.currentLevel || 1
  const levelStars = state.progress.levelStars || {}
  text('选 关', W/2, TOP + 30, 28, COLORS.navy)
  text('选择关卡，挑战更高难度 · 已解锁至第' + cur + '关', W/2, TOP + 60, 12.5, COLORS.sub)
  const mx = 20, mw = W - 40, tabGap = 8, tabW = (mw - tabGap * 3) / 4, tabH = 52
  const tabY = TOP + 80
  const tabSub = ['入门篇', '进阶篇', '挑战篇', '大师篇']
  CHAPTERS.forEach((name, i) => {
    const x = mx + i * (tabW + tabGap)
    if (i === ch) {
      ctx.save(); ctx.shadowColor = 'rgba(229,72,77,0.35)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4
      ctx.fillStyle = COLORS.red; roundRect(x, tabY, tabW, tabH, 14); ctx.fill(); ctx.restore()
    } else card(x, tabY, tabW, tabH, 14)
    text((i * 30 + 1) + '-' + (i * 30 + 30) + '关', x + tabW/2, tabY + 17, 13.5, i === ch ? '#ffffff' : COLORS.navy)
    text(name + ' · ' + tabSub[i], x + tabW/2, tabY + 37, 10.5, i === ch ? 'rgba(255,255,255,0.9)' : COLORS.sub)
    buttons.push({ x, y: tabY, w: tabW, h: tabH, action: () => { state.levelChapter = i; state.levelsToast = ''; draw() } })
  })
  const zones = CHAPTER_ZONES[ch]
  const areaY = tabY + tabH + 14
  const bottomH = 118
  const rowH = Math.min(84, (H - areaY - bottomH) / 6)
  const cellGap = 8, cellW = (mw - 52 - cellGap * 4) / 5
  zones.forEach((zone, zi) => {
    const ry = areaY + zi * rowH
    text(zone, mx + 22, ry + rowH/2, 12, COLORS.gold)
    for (let k = 0; k < 5; k++) {
      const levelNo = ch * 30 + zi * 5 + k + 1
      const idx = levelNo - 1
      const stars = levelStars[levelNo] || levelStars[String(levelNo)] || 0
      const unlocked = levelNo <= cur || stars > 0
      const isCur = levelNo === cur
      const x = mx + 52 + k * (cellW + cellGap), cellH = rowH - 10
      if (isCur) {
        ctx.save(); ctx.shadowColor = 'rgba(245,166,35,0.35)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4
        ctx.fillStyle = '#fff8e8'; roundRect(x, ry + 3, cellW, cellH, 14); ctx.fill(); ctx.restore()
        ctx.strokeStyle = COLORS.gold; ctx.lineWidth = 2; roundRect(x, ry + 3, cellW, cellH, 14); ctx.stroke(); ctx.lineWidth = 1
      } else card(x, ry + 3, cellW, cellH, 14)
      if (unlocked) {
        if (stars > 0 || isCur) text('♛', x + cellW/2, ry + 3 + 13, 13, COLORS.gold)
        text(String(levelNo), x + cellW/2, ry + 3 + cellH/2 + (stars > 0 || isCur ? 2 : -8), 18, isCur ? COLORS.red : COLORS.navy)
        text(stars > 0 ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : (isCur ? '★☆☆' : '☆☆☆'),
          x + cellW/2, ry + 3 + cellH - 13, 10, COLORS.gold)
      } else {
        text('🔒', x + cellW/2, ry + 3 + cellH/2 - 9, 14, COLORS.sub)
        text(String(levelNo), x + cellW/2, ry + 3 + cellH/2 + 14, 11, COLORS.sub)
      }
      buttons.push({ x, y: ry + 3, w: cellW, h: cellH, action: () => {
        if (unlocked) startLevel(idx)
        else { state.levelsToast = '第' + levelNo + '关未解锁，先通关前面的关卡'; draw() }
      } })
    }
  })
  if (state.levelsToast) text(state.levelsToast, W/2, H - 112, 13.5, COLORS.red)
  buttons.push({ ...button('▶  开始挑战', 52, H - 96, W - 104, 54, true),
    action: () => startLevel(Math.min(state.levels.length - 1, cur - 1)) })
  pill(24, TOP + 14, 84, 38)
  buttons.push({ x: 24, y: TOP + 14, w: 84, h: 38, action: () => { state.screen = 'home'; draw() } })
  text('‹ 返回', 66, TOP + 34, 15, COLORS.navy)
}


let buttons = []
function draw() {
  buttons = []
  ctx.fillStyle = COLORS.bg
  ctx.fillRect(0, 0, W, H)
  if (state.screen === 'play' || state.screen === 'result') drawModeBackground()
  else drawScenery()

  if (state.screen !== 'home') destroyProfileBtn()
  if (state.screen === 'loading') { drawLoading(); return }
  if (state.screen === 'levels') { drawLevels(); return }

  if (state.screen === 'home') {
    drawHome()
    return
  }

  if (state.screen === 'play') {
    if (state.mode !== 'pk' && state.mode !== 'poem') pill(W/2 - 118, TOP + 45, 236, 34)
    if (state.mode === 'daily') {
      text('每日一题', W / 2, TOP + 28, 22, COLORS.navy)
      text('已消 ' + state.done + '/' + state.target + '   ⏱ ' + state.timeLeft + 's', W / 2, TOP + 62, 16, COLORS.red)
    } else if (state.mode === 'atlas') {
      text('历史人物', W / 2, TOP + 28, 22, COLORS.navy)
      text('朝代 · ' + state.atlasPlayDynasty + '   已拼 ' + state.done + '/' + state.target + ' 人   ⏱ ' + state.timeLeft + 's', W / 2, TOP + 62, 16, COLORS.red)
    } else if (state.mode === 'poem') {
      const poem = curPoem() || {}
      text('诗 词', W / 2, TOP + 24, 22, COLORS.navy)
      text('第 ' + (state.poemIdx + 1) + '/' + state.target + ' 联   ⏱ ' + state.timeLeft + 's', W / 2, TOP + 52, 14, COLORS.red)
      text(poem.upperLine || '', W / 2, TOP + 82, 26, COLORS.ink)
      text(((poem.dynasty || '') + ' · ' + (poem.author || '')), W / 2, TOP + 108, 13, COLORS.sub)
    } else if (state.mode === 'geo') {
      text('神 州 大 地', W / 2, TOP + 28, 22, COLORS.navy)
      // 标题旁小地图针装饰
      ctx.save(); ctx.fillStyle = COLORS.red
      ctx.beginPath(); ctx.arc(W / 2 + 88, TOP + 22, 9, 0, Math.PI * 2); ctx.fill()
      ctx.beginPath(); ctx.moveTo(W / 2 + 81, TOP + 28); ctx.lineTo(W / 2 + 95, TOP + 28); ctx.lineTo(W / 2 + 88, TOP + 44); ctx.closePath(); ctx.fill()
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(W / 2 + 88, TOP + 22, 3.5, 0, Math.PI * 2); ctx.fill(); ctx.restore()
      text(state.geoProv + '   已拼 ' + state.done + '/' + state.target + ' 词   ⏱ ' + state.timeLeft + 's', W / 2, TOP + 62, 16, COLORS.red)
    } else if (isZoneMode()) {
      const z = state.zone
      text(z.title, W / 2, TOP + 28, 22, COLORS.navy)
      text(z.section + '   已拼 ' + state.done + '/' + state.target + ' 词   ⏱ ' + state.timeLeft + 's',
        W / 2, TOP + 62, 16, state.mode === 'guocui' ? COLORS.red : '#234678')
    } else if (state.mode === 'pk') {
      text('⚔ PK 对战', W / 2, TOP + 24, 24, '#ffffff')
      text('与好友或全网玩家一决高下', W / 2, TOP + 46, 12, 'rgba(255,255,255,0.72)')
      // 双方进度条
      const barW = W - 150, bx = 78
      const bar = (y, label, n, color) => {
        text(label, 40, y + 8, 14, '#f2ead8')
        ctx.fillStyle = 'rgba(255,255,255,0.18)'; roundRect(bx, y, barW, 16, 8); ctx.fill()
        ctx.fillStyle = color
        if (n > 0) { roundRect(bx, y, Math.max(16, barW * n / state.target), 16, 8); ctx.fill() }
        text(n + '/' + state.target, bx + barW + 22, y + 8, 13, '#cfc8b8')
      }
      bar(TOP + 62, '我方', state.done, '#3b82f6')
      bar(TOP + 88, '文曲星', state.pkOpp, '#a855f7')
      text('⚡ ' + (state.done > state.pkOpp ? '领先！' : state.done < state.pkOpp ? '落后，加油' : '势均力敌') +
        '   ⏱ ' + state.timeLeft + 's', W / 2, TOP + 118, 14, '#fbbf24')
      text('人机对战，好友PK即将开放', W / 2, H - 96, 11, 'rgba(255,255,255,0.65)')
    } else {
      const lv = state.levels[state.levelIdx]
      text('汉字 · ' + lv.chapter + ' 第' + lv.levelNo + '关', W / 2, TOP + 28, 22, COLORS.navy)
      text('已消 ' + state.done + '/' + state.target + '   ⏱ ' + state.timeLeft + 's', W / 2, TOP + 62, 16, COLORS.red)
    }
    // 空格子数与答案字数相符（见 baseSlotCount），居中排布
    const slots = slotCount()
    const slotY = TOP + (state.mode === 'poem' ? 124 : state.mode === 'pk' ? 138 : 96)
    const gap = 8
    const slot = Math.min(52, (W - 36 - gap * (slots - 1)) / slots)
    const sx = (W - slot * slots - gap * (slots - 1)) / 2
    const shake = state.wrongFlash ? (Math.floor(Date.now() / 75) % 2 ? 3 : -3) : 0
    for (let i = 0; i < slots; i++) {
      const x = sx + i * (slot + gap) + shake
      ctx.save(); ctx.shadowColor = 'rgba(90,80,160,0.14)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3
      ctx.fillStyle = state.wrongFlash ? '#ffe1e1' : '#ffffff'
      roundRect(x, slotY, slot, slot, 14); ctx.fill(); ctx.restore()
      ctx.strokeStyle = state.wrongFlash ? COLORS.red : '#c9bfe8'
      ctx.lineWidth = state.wrongFlash ? 3 : 1
      if (!state.wrongFlash) ctx.setLineDash([5, 4])
      ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1
      const t = state.sel[i] != null ? state.tiles[state.sel[i]] : null
      if (t) text(t.ch, x + slot / 2, slotY + slot / 2, Math.min(30, slot * 0.58), COLORS.purple)
    }
    if (state.mode === 'atlas' && state.atlasHint) {
      text('典故提示：' + state.atlasHint.keyword, W / 2, TOP + 168, 15, '#8a5a14')
    }
    if (state.mode === 'geo' && state.geoHintCat) {
      text('提示：' + state.geoHintCat, W / 2, TOP + 168, 15, '#1f6b4f')
    }
    if (isZoneMode() && state.zone.hintWord) {
      text('提示：' + state.zone.section + ' · ' + state.zone.hintWord.length + '字词',
        W / 2, TOP + 168, 15, state.mode === 'guocui' ? '#8a5a14' : '#234678')
    }
    if (state.mode === 'poem') {
      text('拼出下句', W / 2, TOP + 200, 14, '#8a6d1f')
    }
    if ((state.mode === 'level' || state.mode === 'daily' || state.mode === 'pk') && (state.targetQueue || []).length) {
      const head = state.targetQueue[0]
      text('★ 目标：' + (head.length === 4 ? '成语' : head.length + '字词'), W / 2, TOP + (state.mode === 'pk' ? 212 : 168), 15, state.mode === 'pk' ? '#fbbf24' : COLORS.gold)
    }
    if (state.toast) text(state.toast, W / 2, TOP + ((state.mode === 'atlas' || state.mode === 'geo' || isZoneMode()) ? 194 : state.mode === 'poem' ? 216 : state.mode === 'pk' ? 228 : 194), 15, state.toastRed ? COLORS.red : COLORS.gold)
    state.tiles.forEach((t, ti) => {
      if (t.gone) return
      const selected = state.sel.includes(ti)
      const hinted = (state.hintTiles || []).includes(ti)
      const blinkOn = Math.floor(Date.now() / 160) % 2 === 0
      ctx.save()
      ctx.shadowColor = selected ? 'rgba(106,92,255,0.4)' : 'rgba(90,80,160,0.16)'
      ctx.shadowBlur = 10; ctx.shadowOffsetY = 4
      ctx.fillStyle = selected ? '#ece9ff' : hinted && blinkOn ? '#ffedb8' : COLORS.tile
      roundRect(t.x, t.y, t.size, t.size, 16); ctx.fill()
      ctx.restore()
      ctx.strokeStyle = selected ? COLORS.purple : hinted ? COLORS.gold : '#eee3cd'
      ctx.lineWidth = selected || hinted ? 2.5 : 1
      roundRect(t.x, t.y, t.size, t.size, 16); ctx.stroke(); ctx.lineWidth = 1
      text(t.ch, t.x + t.size / 2, t.y + t.size / 2 + 1, Math.min(32, t.size * 0.54),
        selected ? COLORS.purple : COLORS.navy)
    })
    buttons.push({ ...button('‹ 返回', 18, H - 70, 90, 44, false), action: () => {
      clearInterval(state.timer); state.timer = null; state.atlasPopup = null; state.popup = null
      clearTimeout(state.pkTimer); state.pkTimer = null
      state.propConfirm = null; state.adPlaying = false
      state.screen = 'home'; draw()
    } })
    // 道具栏（醒目版）：大按钮主题色填充+白字+投影，免费次数红色角标；返回保持素色小按钮拉开层级
    const propW = Math.min(86, (W - 132) / 3), propGap = 6, propH = 60
    const propX0 = W - 14 - propW * 3 - propGap * 2
    PROP_DEFS.forEach((def, i) => {
      const x = propX0 + i * (propW + propGap), y = H - 84
      const free = state.props[def.type] > 0
      ctx.save()
      ctx.shadowColor = 'rgba(90,80,160,0.35)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 5
      ctx.fillStyle = def.color
      roundRect(x, y, propW, propH, 18); ctx.fill()
      ctx.restore()
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.5
      roundRect(x + 2, y + 2, propW - 4, propH - 4, 16); ctx.stroke(); ctx.lineWidth = 1
      // 图标白圈 + 标签白字
      ctx.fillStyle = 'rgba(255,255,255,0.25)'
      ctx.beginPath(); ctx.arc(x + 22, y + propH / 2, 15, 0, Math.PI * 2); ctx.fill()
      text(def.icon, x + 22, y + propH / 2 + 1, 17, '#ffffff')
      text(def.label, x + 42 + (propW - 42) / 2, y + propH / 2 + 1, 17, '#ffffff')
      // 角标：免费1（红）/ 看视频（深棕）
      const badge = free ? '免费1' : '看视频'
      const bw2 = 40, bx2 = x + propW - bw2 + 6, by2 = y - 9
      ctx.save()
      ctx.shadowColor = 'rgba(43,33,24,0.3)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 2
      ctx.fillStyle = free ? COLORS.red : '#6b7280'
      roundRect(bx2, by2, bw2, 18, 9); ctx.fill()
      ctx.restore()
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5
      roundRect(bx2, by2, bw2, 18, 9); ctx.stroke(); ctx.lineWidth = 1
      text(badge, bx2 + bw2 / 2, by2 + 9.5, 11, '#ffffff')
      buttons.push({ x, y: y - 9, w: propW, h: propH + 9, action: () => useProp(def.type) })
    })
    if (state.propConfirm) {
      const def = PROP_DEFS.find((d) => d.type === state.propConfirm.type)
      ctx.fillStyle = 'rgba(35,38,77,0.5)'
      ctx.fillRect(0, 0, W, H)
      const bw = W - 80, bh = 210, bx = 40, by = (H - bh) / 2
      card(bx, by, bw, bh, 22)
      ctx.fillStyle = def.color; ctx.beginPath(); ctx.arc(W/2, by + 42, 20, 0, Math.PI*2); ctx.fill()
      text(def.icon, W/2, by + 43, 18, '#ffffff')
      text('「' + def.label + '」免费次数已用完', W / 2, by + 84, 17, COLORS.navy)
      text('观看激励视频可获得一次', W / 2, by + 112, 15, COLORS.sub)
      buttons.push({ ...button('观看视频', bx + 24, by + bh - 72, (bw - 64) / 2, 50, true),
        action: () => grantPropByAd(def.type) })
      buttons.push({ ...button('取消', bx + bw / 2 + 8, by + bh - 72, (bw - 64) / 2, 50, false),
        action: () => { state.propConfirm = null; draw() } })
    }
    if (state.adPlaying) {
      ctx.fillStyle = 'rgba(35,38,77,0.5)'
      ctx.fillRect(0, 0, W, H)
      text('广告模拟播放中…', W / 2, H / 2, 18, '#ffffff')
    }
    if (state.atlasPopup) drawUnlockPopup(state.atlasPopup)
    if (state.popup) drawCardPopup(state.popup)
    return
  }

  if (state.screen === 'result') {
    const r = state.result || { win: false, stars: 0, used: 0 }
    if (state.mode !== 'pk') card(24, TOP + 104, W - 48, Math.min(500, H - TOP - 140), 24)
    if (state.mode === 'daily') {
      text('每日一题', W / 2, TOP + 52, 20, COLORS.ink)
      text('已消 ' + state.done + '/' + state.target + '   ⏱ ' + state.timeLeft + 's', W / 2, TOP + 86, 16, COLORS.red)
    } else if (state.mode === 'poem') {
      text(r.win ? '对 句 完 成' : '时 间 到', W / 2, TOP + 140, 42, COLORS.red)
      text('本局拼出 ' + state.poemFound.length + '/' + state.target + ' 联', W / 2, TOP + 192, 16, COLORS.sub)
      state.poemFound.forEach((pm, i) => {
        text(pm.upperLine + '，' + pm.lowerLine, W / 2, TOP + 228 + i * 32, 16, COLORS.gold)
      })
      text('用时 ' + r.used + ' 秒 · 失误 ' + state.errors + ' 次', W / 2, TOP + 228 + state.poemFound.length * 32 + 14, 16, COLORS.sub)
      buttons.push({ ...button('再来一局', 60, TOP + 380, W - 120, 56, true), action: startPoem })
      buttons.push({ ...button('返回首页', 60, TOP + 452, W - 120, 52, false), action: () => { state.screen = 'home'; draw() } })
      return
    } else if (state.mode === 'geo') {
      text(r.win ? '点 亮 ' + state.geoProv : '时 间 到', W / 2, TOP + 150, 42, COLORS.red)
      text(state.geoProv + ' · 本局拼出 ' + state.geoFound.length + ' 词', W / 2, TOP + 205, 16, COLORS.sub)
      text(state.geoFound.map((x) => x.word).join('、') || '暂无', W / 2, TOP + 240, 15, COLORS.gold)
      text('用时 ' + r.used + ' 秒 · 失误 ' + state.errors + ' 次', W / 2, TOP + 278, 16, COLORS.sub)
      buttons.push({ ...button('再来一局 · 随机省份', 60, TOP + 330, W - 120, 56, true), action: startGeo })
      buttons.push({ ...button('返回首页', 60, TOP + 402, W - 120, 52, false), action: () => { state.screen = 'home'; draw() } })
      return
    } else if (isZoneMode()) {
      const z = state.zone
      text(r.win ? z.winText : '时 间 到', W / 2, TOP + 150, 42, COLORS.red)
      text(z.title + ' · ' + z.section + ' · 本局拼出 ' + z.found.length + ' 词', W / 2, TOP + 205, 16,
        state.mode === 'shanhe' ? '#33506e' : COLORS.sub)
      text(z.found.join('、') || '暂无', W / 2, TOP + 240, 15, state.mode === 'shanhe' ? '#234678' : COLORS.gold)
      text('用时 ' + r.used + ' 秒 · 失误 ' + state.errors + ' 次', W / 2, TOP + 278, 16,
        state.mode === 'shanhe' ? '#33506e' : COLORS.sub)
      buttons.push({ ...button(z.againLabel, 60, TOP + 330, W - 120, 56, true), action: z.againAction })
      buttons.push({ ...button('返回首页', 60, TOP + 402, W - 120, 52, false), action: () => { state.screen = 'home'; draw() } })
      return
    } else if (state.mode === 'pk') {
      text(r.win ? '胜 利' : r.drawGame ? '平 局' : '惜 败', W / 2, TOP + 150, 46, r.win ? '#f0c75e' : '#cfc8b8')
      text('我 ' + state.done + ' : ' + state.pkOpp + ' 文曲星', W / 2, TOP + 208, 20, '#ffffff')
      text('用时 ' + r.used + ' 秒 · 段位分 ' + (state.pkDelta >= 0 ? '+' : '') + state.pkDelta + '（当前 ' + state.pkScore + '）', W / 2, TOP + 246, 16, '#f0c75e')
      text('人机对战，好友PK即将开放', W / 2, TOP + 282, 12, 'rgba(255,255,255,0.65)')
      buttons.push({ ...button('再来一局', 60, TOP + 330, W - 120, 56, true), action: startPk })
      buttons.push({ ...button('返回首页', 60, TOP + 402, W - 120, 52, false), action: () => { state.screen = 'home'; draw() } })
      return
    } else if (state.mode === 'atlas') {
      text(r.win ? '拼 人 完 成' : '时 间 到', W / 2, TOP + 150, 42, COLORS.red)
      text(state.atlasPlayDynasty + ' · 本局拼出 ' + state.atlasFound.length + ' 人', W / 2, TOP + 205, 16, COLORS.sub)
      text(state.atlasFound.map((f) => f.name).join('、') || '暂无', W / 2, TOP + 240, 15, COLORS.gold)
      text('用时 ' + r.used + ' 秒 · 失误 ' + state.errors + ' 次', W / 2, TOP + 278, 16, COLORS.sub)
      buttons.push({ ...button('再来一局 · 随机朝代', 60, TOP + 330, W - 120, 56, true), action: startRandomAtlasPlay })
      buttons.push({ ...button('返回首页', 60, TOP + 402, W - 120, 52, false), action: () => { state.screen = 'home'; draw() } })
      return
    }
    text(r.win ? '过 关' : '时 间 到', W / 2, TOP + 180, 46, COLORS.red)
    if (r.win) text('★'.repeat(r.stars) + '☆'.repeat(3 - r.stars), W / 2, TOP + 240, 36, COLORS.gold)
    text('用时 ' + r.used + ' 秒 · 失误 ' + state.errors + ' 次', W / 2, TOP + 295, 16, COLORS.sub)
    if (r.win && state.levelIdx + 1 < state.levels.length) {
      buttons.push({ ...button('下一关', 60, TOP + 360, W - 120, 56, true), action: () => startLevel(state.levelIdx + 1) })
    }
    buttons.push({ ...button('再来一次', 60, TOP + 430, W - 120, 52, false), action: () => startLevel(state.levelIdx) })
    buttons.push({ ...button('返回首页', 60, TOP + 497, W - 120, 52, false), action: () => { state.screen = 'home'; draw() } })
    return
  }


  if (state.screen === 'rank') drawRank()
}


// 排行榜屏：宣纸国潮风，页签 + 前三领奖台 + 列表（可上下滑）+ 底部我的排名
function drawRankAvatar(row, cx, cy, r, ring) {
  const img = rankAvatar(row.avatarUrl)
  if (img) {
    ctx.save()
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip()
    try { ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2) } catch (e) {}
    ctx.restore()
  } else {
    ctx.fillStyle = COLORS.purple2
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill()
    text((row.nickname || '玩')[0], cx, cy + 1, Math.round(r * 0.95), '#ffffff')
  }
  ctx.strokeStyle = ring || COLORS.gold; ctx.lineWidth = ring ? 3 : 1.5
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1
}
function truncNick(name, maxW, size) {
  name = name || '汉字玩家'
  ctx.font = size + 'px "Songti SC", SimSun, serif'
  if (ctx.measureText(name).width <= maxW) return name
  while (name.length > 1 && ctx.measureText(name + '…').width > maxW) name = name.slice(0, -1)
  return name + '…'
}
function rankDate(row) {
  const d = (row.createdAt || '').slice(5, 10)
  return d ? d.replace('-', '月') + '日' : ''
}
function drawRank() {
  ctx.globalAlpha = 0.05; text('榜', W * 0.86, H * 0.34, 180, COLORS.purple); ctx.globalAlpha = 1

  // 标题 + 印章 + 返回
  text('排 行 榜', W / 2, TOP + 34, 30, COLORS.navy)
  ctx.fillStyle = COLORS.red; roundRect(W / 2 + 72, TOP + 18, 30, 30, 6); ctx.fill()
  text('榜', W / 2 + 87, TOP + 34, 17, '#ffffff')
  buttons.push({ ...button('‹ 返回', 24, TOP + 14, 76, 40, false),
    action: () => { state.screen = 'home'; draw() } })

  // 模式页签（等分）
  const tabY = TOP + 64, tabH = 38, tabW = (W - 48) / RANK_TABS.length
  RANK_TABS.forEach(([key, label], i) => {
    const x = 24 + i * tabW, active = state.rankTab === key
    ctx.fillStyle = active ? purpleGrad(x, tabY, tabW) : COLORS.card
    roundRect(x + 3, tabY, tabW - 6, tabH, 19); ctx.fill()
    if (!active) { ctx.strokeStyle = COLORS.line; ctx.stroke() }
    text(label, x + tabW / 2, tabY + tabH / 2, 15, active ? '#ffffff' : COLORS.sub)
    buttons.push({ x: x + 3, y: tabY, w: tabW - 6, h: tabH, action: () => loadRank(key) })
  })

  const rows = state.rankRows
  const myIdx = rows.findIndex(isMyRankRow)
  const listTop = tabY + tabH + 14
  const myBarH = 62, myBarY = H - myBarH - 18
  const listBottom = myBarY - 10

  if (state.rankLoading) {
    text('加载中…', W / 2, listTop + 90, 16, COLORS.sub)
  } else if (!rows.length) {
    text('虚位以待', W / 2, listTop + 80, 26, COLORS.gold)
    text('还没有成绩记录，去闯一关拿下榜首吧', W / 2, listTop + 122, 14, COLORS.sub)
  } else {
    if (state.rankOffline) text('离线预览 · 以下为模拟数据', W / 2, listTop + 2, 12, COLORS.red)
    const contentTop = listTop + (state.rankOffline ? 16 : 0)
    // 前三名领奖台（2-1-3 排列，中间最高）
    const podiumH = 168
    const order = [1, 0, 2].filter((i) => i < rows.length)
    const colW = (W - 48) / 3
    const medals = [['#F5A623', '状元'], ['#9aa5b1', '榜眼'], ['#cd7f32', '探花']]
    const baseY = contentTop + podiumH
    order.forEach((idx, pos) => {
      const row = rows[idx]
      const cx = 24 + colW * pos + colW / 2
      const lift = idx === 0 ? 34 : idx === 1 ? 16 : 0
      const r = idx === 0 ? 34 : 28
      const avatarCy = baseY - 62 - lift
      drawRankAvatar(row, cx, avatarCy, r, isMyRankRow(row) ? COLORS.red : medals[idx][0])
      // 名次徽章
      ctx.fillStyle = medals[idx][0]
      ctx.beginPath(); ctx.arc(cx + r * 0.72, avatarCy + r * 0.72, 11, 0, Math.PI * 2); ctx.fill()
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1
      text(String(idx + 1), cx + r * 0.72, avatarCy + r * 0.72 + 1, 12, '#ffffff')
      text(truncNick(row.nickname, colW - 10, 15), cx, avatarCy + r + 16, 15,
        isMyRankRow(row) ? COLORS.red : COLORS.ink)
      text(medals[idx][1] + ' · ' + row.score + '分', cx, avatarCy + r + 38, 13, medals[idx][0])
      // 台座
      ctx.fillStyle = idx === 0 ? 'rgba(245,166,35,0.22)' : 'rgba(139,92,246,0.12)'
      roundRect(cx - colW / 2 + 8, baseY - 8 - lift / 2, colW - 16, 8 + lift / 2, 4); ctx.fill()
    })
    // 4 名以下列表（可上下滑动）
    const rest = rows.slice(3)
    const rowH = 54
    const restTop = baseY + 12
    const maxScroll = Math.max(0, rest.length * rowH - (listBottom - restTop))
    state.rankScroll = Math.max(0, Math.min(maxScroll, state.rankScroll || 0))
    ctx.save()
    ctx.beginPath(); ctx.rect(0, restTop - 4, W, listBottom - restTop + 4); ctx.clip()
    rest.forEach((row, i) => {
      const y = restTop + i * rowH - state.rankScroll
      if (y + rowH < restTop || y > listBottom) return
      const mine = isMyRankRow(row)
      ctx.fillStyle = mine ? '#f1edff' : COLORS.card
      roundRect(24, y, W - 48, rowH - 8, 16); ctx.fill()
      ctx.strokeStyle = mine ? COLORS.purple2 : COLORS.line
      ctx.lineWidth = mine ? 2 : 1; ctx.stroke(); ctx.lineWidth = 1
      text(String(i + 4), 52, y + (rowH - 8) / 2, 17, mine ? COLORS.red : COLORS.gold)
      drawRankAvatar(row, 92, y + (rowH - 8) / 2, 18, mine ? COLORS.red : null)
      text(truncNick(row.nickname, W - 250, 16) + (mine ? '（我）' : ''), 120, y + (rowH - 8) / 2, 16,
        mine ? COLORS.red : COLORS.ink, 'left')
      const date = rankDate(row)
      if (date) text(date, W - 118, y + (rowH - 8) / 2, 12, COLORS.sub, 'right')
      text(row.score + ' 分', W - 40, y + (rowH - 8) / 2, 16, COLORS.purple, 'right')
    })
    ctx.restore()
    if (maxScroll > 0) text('上下滑动查看更多', W / 2, listBottom - 2, 11, 'rgba(138,122,99,0.8)')
  }

  // 底部固定「我的排名」条
  card(24, myBarY, W - 48, myBarH, 18)
  ctx.strokeStyle = COLORS.purple2; ctx.lineWidth = 2; roundRect(24, myBarY, W - 48, myBarH, 18); ctx.stroke(); ctx.lineWidth = 1
  const prof = state.userProfile || {}
  drawRankAvatar({ nickname: prof.nickName || '汉字玩家', avatarUrl: prof.avatarUrl || '' },
    58, myBarY + myBarH / 2, 20, COLORS.red)
  text(truncNick(prof.nickName || '汉字玩家', 130, 16), 88, myBarY + myBarH / 2 - 11, 16, COLORS.ink, 'left')
  if (myIdx >= 0) {
    text('我的排名', 88, myBarY + myBarH / 2 + 14, 12, COLORS.sub, 'left')
    text('第 ' + (myIdx + 1) + ' 名 · ' + rows[myIdx].score + ' 分', W - 40, myBarY + myBarH / 2, 17, COLORS.purple, 'right')
  } else {
    text(state.rankOffline ? '离线中，连上后端看真实排名' : '未上榜 · 闯一关就来占个位置', 88, myBarY + myBarH / 2 + 14, 12, COLORS.sub, 'left')
    text('加油', W - 40, myBarY + myBarH / 2, 17, COLORS.gold, 'right')
  }
}


// 通用卡片弹层（诗词赏析/神州大地小卡，计时暂停）
function drawCardPopup(pop) {
  ctx.fillStyle = 'rgba(35,38,77,0.5)'
  ctx.fillRect(0, 0, W, H)
  const bw = W - 80, bh = 320, x = 40, y = (H - bh) / 2
  card(x, y, bw, bh, 24)
  ctx.fillStyle = '#fff1d6'; roundRect(W/2 - 52, y + 22, 104, 30, 15); ctx.fill()
  text(pop.title, W / 2, y + 38, 14, '#d98a06')
  wrapText(pop.main, W / 2, y + 86, bw - 48, 34, pop.main.length > 8 ? 24 : 34, COLORS.ink)
  if (pop.sub) text(pop.sub, W / 2, y + 140, 15, COLORS.sub)
  if (pop.body) wrapText(pop.body, W / 2, y + 178, bw - 56, 24, 16, COLORS.ink)
  if (pop.foot) text(pop.foot, W / 2, y + 232, 15, COLORS.red)
  buttons.push({ ...button(pop.btn, x + 40, y + bh - 72, bw - 80, 50, true),
    action: () => { const cb = pop.onClose; state.popup = null; if (cb) cb(); else draw() } })
}

// 人物卡弹层（计时暂停，点继续恢复）
function drawUnlockPopup(fig) {
  ctx.fillStyle = 'rgba(35,38,77,0.5)'
  ctx.fillRect(0, 0, W, H)
  const bw = W - 80, bh = 340, x = 40, y = (H - bh) / 2
  card(x, y, bw, bh, 24)
  ctx.strokeStyle = RARITY_COLORS[fig.rarity] || COLORS.purple2
  ctx.lineWidth = 2; roundRect(x, y, bw, bh, 24); ctx.stroke(); ctx.lineWidth = 1
  ctx.fillStyle = '#ece9ff'; roundRect(W/2 - 52, y + 22, 104, 30, 15); ctx.fill()
  text('人物卡', W / 2, y + 38, 14, COLORS.purple)
  text(fig.name, W / 2, y + 88, 38, COLORS.navy)
  text((fig.dynasty || '') + ' · ' + (fig.identity || '') + ' · ' + (fig.rarity || ''),
    W / 2, y + 128, 15, RARITY_COLORS[fig.rarity] || COLORS.sub)
  wrapText(fig.intro || '', W / 2, y + 168, bw - 56, 24, 16, COLORS.ink)
  text('典故：' + (fig.keyword || ''), W / 2, y + 248, 16, COLORS.red)
  buttons.push({ ...button(state.done >= state.target ? '完成本局' : '继续拼人', x + 40, y + bh - 72, bw - 80, 50, true),
    action: closeAtlasPopup })
}

function wrapText(str, cx, y, maxWidth, lineHeight, size, color) {
  ctx.font = size + 'px "Songti SC", SimSun, serif'
  let line = '', yy = y
  for (const ch of str) {
    if (ctx.measureText(line + ch).width > maxWidth && line) {
      text(line, cx, yy, size, color); yy += lineHeight; line = ch
    } else line += ch
  }
  if (line) text(line, cx, yy, size, color)
}

// ---------- 触摸 ----------
wx.onTouchStart((e) => {
  const t = e.touches[0]
  const x = t.clientX, y = t.clientY
  // 弹层打开时只响应弹层按钮（最后一个），避免误触下层按钮
  const active = state.propConfirm ? buttons.slice(-2) : (state.popup || state.atlasPopup) ? buttons.slice(-1) : buttons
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
