// 汉字极速消 · 微信小游戏入口（原生 Canvas，无引擎依赖）
// 闭环：wx.login -> 拉关卡/词库 -> 组棋盘游玩 -> 回传进度与成绩 -> 排行榜
const api = require('./js/api')
const fallback = require('./js/fallback')
const GEO = require('./js/geo')
const FIGURES = require('./js/figures')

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

const COLORS = {
  bg: '#f5eedd', card: '#fffdf6', ink: '#2b2118', sub: '#8a7a63',
  red: '#b03a2e', gold: '#c9971c', line: '#d8c49c', tile: '#fbf4df'
}

const state = {
  screen: 'loading', // loading | home | play | result | rank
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
  rankRows: [],
  online: false,
  // 消消玩法共用（闯关 / 历史人物）
  mode: 'level',          // level | atlas | daily | poem | geo | pk
  targetQueue: [],        // 闯关/每日/PK 目标词队列，队首字数决定空格子数
  geoHintWord: '',        // 山河图类别提示对应的目标词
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
  pkOpp: 0, pkTimer: null, pkScore: 0, pkDelta: 0,
  progress: { totalStars: 0, currentLevel: 1, levelStars: {} },
  dailyDoneDate: '',
  homeToast: ''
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
function boot() {
  wx.login({
    success: (res) => {
      api.wxLogin(res.code)
        .then((d) => { state.openid = d.openid; state.online = true; loadData() })
        .catch(() => { state.openid = 'offline'; loadData() })
    },
    fail: () => { state.openid = 'offline'; loadData() }
  })
}

function loadData() {
  Promise.all([
    api.levels().catch(() => []),
    api.words(2).catch(() => null)
  ]).then(([levels, words]) => {
    state.levels = levels && levels.length ? levels : defaultLevels()
    if (words && words.length) {
      state.words = words.map((w) => w.text)
      state.online = true
    } else {
      state.words = fallback.idioms.concat(fallback.words)
      state.online = false
    }
    state.wordSet = new Set(state.words)
    loadProgress()
    if (state.levelIdx >= state.levels.length) state.levelIdx = state.levels.length - 1
    state.screen = 'home'
    draw()
  })
}

function defaultLevels() {
  const chapters = ['启蒙', '进阶', '博学', '大儒']
  const out = []
  for (let i = 1; i <= 120; i++) {
    out.push({
      id: i, chapter: chapters[Math.floor((i - 1) / 30)], zone: '',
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
  state.geoHintWord = ''
  state.popup = null
  clearTimeout(state.pkTimer); state.pkTimer = null
}

function startTimer(onTimeout) {
  clearInterval(state.timer)
  state.timer = setInterval(() => {
    if (state.finished || state.atlasPopup || state.popup) return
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
  state.playWords = figures.map((f) => f.name).filter((n) => n.length >= 2 && n.length <= 4)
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
  const pool = state.atlasPlayFigures.filter((f) => f.name.length >= 2 && f.name.length <= 4)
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
// 诗词=下句长；历史人物=典故提示人物名长；山河图=类别提示词长；
// 闯关/每日/PK=目标队列队首词长；无目标时按 4 格。选字超过格数（拼更长词）时格子随选字扩展。
function baseSlotCount() {
  if (state.mode === 'poem') return curPoem() ? curPoem().lowerLine.length : 4
  if (state.mode === 'atlas') return state.atlasHint ? state.atlasHint.name.length : 4
  if (state.mode === 'geo') return state.geoHintWord ? state.geoHintWord.length : 4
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
  const candidates = shuffle((seedWords || []).filter((w) => w.length >= 2 && w.length <= 4))
  let placed = 0
  const placedWords = []
  for (const w of candidates) {
    if (placed >= Math.ceil(total / 5)) break
    const free = []
    for (let i = 0; i < total; i++) if (!cells[i]) free.push(i)
    if (free.length < w.length) break
    const picks = shuffle(free).slice(0, w.length)
    picks.forEach((pos, k) => { cells[pos] = w[k] })
    placedWords.push(w)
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
  const next = shuffle(state.playWords.filter((w) => w.length >= 2 && w.length <= 4 &&
    !(state.targetQueue || []).includes(w)))[0]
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
  }
  state.tiles.forEach((t, i) => {
    if (t.gone) { t.ch = pool[i % pool.length]; t.gone = false }
  })
}

// 历史人物消除后补位：把一个本局还没拼出的人名种回空位，保证始终有人名可拼
function refillAtlasTiles() {
  const goneIdx = state.tiles.map((t, i) => (t.gone ? i : -1)).filter((i) => i >= 0)
  const next = pickAtlasNames(state.boardSize)
    .find((n) => !state.atlasFound.some((f) => f.name === n))
  const pool = shuffle(state.playWords.join('').split(''))
  if (next) {
    const others = shuffle(state.tiles.map((t, i) => i).filter((i) => !state.tiles[i].gone))
    const positions = shuffle(goneIdx).concat(others)
    next.split('').forEach((ch, k) => {
      const t = state.tiles[positions[k]]
      t.ch = ch; t.gone = false
    })
    state.seededWords = (state.seededWords || []).concat(next)
  }
  state.tiles.forEach((t, i) => {
    if (t.gone) { t.ch = pool[i % pool.length]; t.gone = false }
  })
}

function onTapTile(i) {
  if (state.finished || state.atlasPopup || state.popup) return
  if (state.mode === 'poem') return onTapPoemTile(i)
  const at = state.sel.indexOf(i)
  if (at >= 0) state.sel.splice(at, 1)
  else state.sel.push(i)
  const word = state.sel.map((j) => state.tiles[j].ch).join('')
  // 命中且不可延长时消除
  const canExtend = state.playWords.some((w) => w.length > word.length && w.startsWith(word))
  if (state.playWordSet.has(word) && !canExtend) {
    state.sel.forEach((j) => { state.tiles[j].gone = true })
    state.sel = []
    state.done++
    dequeueTarget(word)
    if (state.mode === 'atlas') return onAtlasEliminate(word)
    if (state.mode === 'geo') return onGeoEliminate(word)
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
    // 填满当前空格子仍未命中才判错（若是更长正确词的前缀则继续选字，格子随之扩展）：刷新棋盘扣 2 秒
    state.errors++
    state.timeLeft = Math.max(0, state.timeLeft - 2)
    state.toast = '未命中，扣 2 秒'
    if (state.mode === 'atlas') { buildBoard(state.boardSize, pickAtlasNames(state.boardSize)); updateAtlasHint() }
    else if (state.mode === 'geo') { buildBoard(state.boardSize, pickGeoWords()); updateGeoHint() }
    else buildBoard(state.boardSize, state.playWords)
    if (state.timeLeft <= 0) {
      return state.mode === 'atlas' ? finishAtlasPlay(false) : state.mode === 'geo' ? finishGeo(false)
        : state.mode === 'pk' ? finishPk(state.done > state.pkOpp)
        : state.mode==='daily' ? finishDaily(false) : finishLevel(false)
    }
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
    api.submitScore({
      openid: state.openid, nickname: '玩家', mode: 'SPRINT',
      score: state.done * 100 + stars * 50, timeSec: used
    }).catch(() => {})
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
    const pool=state.words.filter(w=>w.length>=2&&w.length<=4)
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
  if(state.online&&state.openid) api.submitScore({openid:state.openid,nickname:'玩家',mode:'DAILY',score:state.done*100+stars*50,timeSec:state.result.used}).catch(()=>{})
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
    state.poemQueue = shuffle(pool).slice(0, 3)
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
}
function onTapPoemTile(i) {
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
      state.sel = []
      state.toast = '下句不对，扣 2 秒'
      if (state.timeLeft <= 0) return finishPoem(false)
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

// ---------- 山河图：随机省份拼词，消4词 / 90秒 ----------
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
function pickGeoWords() {
  const found = new Set(state.geoFound.map((x) => x.word))
  return shuffle(state.playWords.filter((w) => !found.has(w))).slice(0, 4)
}
function updateGeoHint() {
  const found = new Set(state.geoFound.map((x) => x.word))
  const seeded = (state.seededWords || []).filter((w) => !found.has(w))
  state.geoHintWord = seeded.length ? seeded[0] : ''
  state.geoHintCat = seeded.length ? state.geoWordCat[seeded[0]] : ''
}
function onGeoEliminate(word) {
  const cat = state.geoWordCat[word] || ''
  if (!state.geoFound.some((x) => x.word === word)) state.geoFound.push({ word, cat })
  // 补位：种一个还没拼出的省内词回空位
  const goneIdx = state.tiles.map((t, i) => (t.gone ? i : -1)).filter((i) => i >= 0)
  const next = pickGeoWords()[0]
  const pool = shuffle(state.playWords.join('').split(''))
  if (next) {
    const others = shuffle(state.tiles.map((t, i) => i).filter((i) => !state.tiles[i].gone))
    const positions = shuffle(goneIdx).concat(others)
    next.split('').forEach((ch, k) => { const t = state.tiles[positions[k]]; t.ch = ch; t.gone = false })
    state.seededWords = (state.seededWords || []).concat(next)
  }
  state.tiles.forEach((t, i) => { if (t.gone) { t.ch = pool[i % pool.length]; t.gone = false } })
  state.toast = ''; updateGeoHint()
  state.popup = {
    title: '山河图 · ' + state.geoProv, main: word, sub: state.geoProv + ' · ' + cat,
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
    if (!state.popup) {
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
  state.screen = 'result'; draw()
}

function loadRank() {
  state.screen = 'rank'
  state.rankRows = []
  draw()
  api.rank('SPRINT')
    .then((rows) => { state.rankRows = rows; draw() })
    .catch(() => { state.rankRows = [{ nickname: '（离线）', score: 0, timeSec: 0 }]; draw() })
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

function button(label, x, y, w, h, primary) {
  ctx.fillStyle = primary ? COLORS.red : COLORS.card
  roundRect(x, y, w, h, 12); ctx.fill()
  if (!primary) { ctx.strokeStyle = COLORS.line; ctx.stroke() }
  text(label, x + w / 2, y + h / 2, 18, primary ? '#ffffff' : COLORS.ink)
  return { x, y, w, h }
}

// ---------- 首页（正式版：玩家卡/每日一题/闯关/四宫格） ----------
const DAILY_POEMS = ['春江潮水连海平','海上生明月','山重水复疑无路','欲穷千里目','落霞与孤鹜齐飞','明月松间照','大漠孤烟直','长河落日圆','会当凌绝顶','不畏浮云遮望眼','春风又绿江南岸','小荷才露尖尖角','接天莲叶无穷碧','映日荷花别样红','停车坐爱枫林晚','霜叶红于二月花','千山鸟飞绝','万径人踪灭','孤舟蓑笠翁','独钓寒江雪','日照香炉生紫烟','飞流直下三千尺','两岸猿声啼不住','轻舟已过万重山']
function drawHome() {
  const GREEN = '#3d7a5f'
  const u = Math.min(1.05, Math.max(0.66, (H - TOP) / 812)) // 纵向缩放（按可用高度 H-TOP）
  // 背景纹理水印边框（保留）
  ctx.save()
  ctx.strokeStyle = 'rgba(180,150,100,0.10)'; ctx.lineWidth = 1
  for (let y = 28; y < H; y += 28) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke() }
  ctx.globalAlpha = 0.05
  text('字', W * 0.85, H * 0.30, 190, COLORS.ink)
  text('消', W * 0.12, H * 0.82, 150, COLORS.ink)
  ctx.globalAlpha = 1
  ctx.strokeStyle = COLORS.line; ctx.lineWidth = 1.5
  ctx.strokeRect(12, 12, W - 24, H - 24)
  ctx.lineWidth = 0.8; ctx.strokeRect(18, 18, W - 36, H - 36)
  ctx.strokeStyle = COLORS.gold; ctx.lineWidth = 2
  ;[[12,12,1,1],[W-12,12,-1,1],[12,H-12,1,-1],[W-12,H-12,-1,-1]].forEach(([cx,cy,dx,dy]) => {
    ctx.beginPath()
    ctx.moveTo(cx+dx*26,cy); ctx.lineTo(cx,cy); ctx.lineTo(cx,cy+dy*26)
    ctx.moveTo(cx+dx*26,cy+dy*8); ctx.lineTo(cx+dx*8,cy+dy*8); ctx.lineTo(cx+dx*8,cy+dy*26)
    ctx.stroke()
  })
  ctx.restore()

  const mx = 30, mw = W - 60
  let y = TOP + 40 // 玩家卡下移到胶囊按钮下方，右侧星数/章节不与胶囊重叠
  const lv = state.levels[state.levelIdx] || state.levels[0]
  const stars = state.progress.totalStars || 0

  // 1. 玩家卡
  const ph = 62 * u
  ctx.fillStyle = COLORS.card; roundRect(mx, y, mw, ph, 14); ctx.fill()
  ctx.strokeStyle = COLORS.line; ctx.stroke()
  ctx.fillStyle = COLORS.red
  ctx.beginPath(); ctx.arc(mx + 36, y + ph/2, 22, 0, Math.PI*2); ctx.fill()
  text('玩', mx + 36, y + ph/2 + 1, 20, '#ffffff')
  text('玩家', mx + 68, y + ph/2 - 13, 17, COLORS.ink, 'left')
  // 段位徽章
  const rank = rankOf(stars)
  ctx.fillStyle = COLORS.gold; roundRect(mx + 68, y + ph/2 + 3, 52, 20, 10); ctx.fill()
  text(rank, mx + 94, y + ph/2 + 14, 12, '#ffffff')
  text(state.online ? '已连接' : '离线', mx + 128, y + ph/2 + 13, 11, state.online ? GREEN : COLORS.sub, 'left')
  text('★ ' + stars, mx + mw - 16, y + ph/2 - 13, 18, COLORS.gold, 'right')
  text(lv.chapter + ' · 第' + lv.levelNo + '关', mx + mw - 16, y + ph/2 + 14, 12, COLORS.sub, 'right')
  y += ph + 14 * u

  // 2. 标题区（缩小）
  const titleY = y + 30 * u
  text('汉字极速消', W/2 - 12, titleY, 40, COLORS.ink)
  ctx.save(); ctx.translate(W/2 + 96, titleY); ctx.rotate(0.04)
  ctx.fillStyle = COLORS.red; roundRect(-15, -15, 30, 30, 5); ctx.fill()
  text('消', 0, 1, 19, '#ffffff'); ctx.restore()
  text('拼 字 成 词 · 消 除 下 落', W/2, titleY + 36 * u, 14, COLORS.sub)
  y = titleY + 52 * u

  // 3. 每日一题横幅
  const dh = 64 * u
  const now = new Date()
  const week = ['日','一','二','三','四','五','六'][now.getDay()]
  const doneToday = state.dailyDoneDate === todayStr()
  const poem = DAILY_POEMS[(now.getMonth()*31 + now.getDate()) % DAILY_POEMS.length]
  ctx.fillStyle = '#fdf6e0'; roundRect(mx, y, mw, dh, 14); ctx.fill()
  ctx.strokeStyle = COLORS.gold; ctx.stroke()
  text('每日一题', mx + 18, y + dh/2 - 14, 18, COLORS.red, 'left')
  text((now.getMonth()+1) + '月' + now.getDate() + '日 星期' + week + ' · ' + poem, mx + 18, y + dh/2 + 15, 12, COLORS.sub, 'left')
  const dbw = 76, dbh = 36
  ctx.fillStyle = doneToday ? GREEN : COLORS.red
  roundRect(mx + mw - dbw - 14, y + (dh-dbh)/2, dbw, dbh, 18); ctx.fill()
  text(doneToday ? '已完成' : '去挑战', mx + mw - dbw/2 - 14, y + dh/2 + 1, 15, '#ffffff')
  if (!doneToday) { ctx.fillStyle = COLORS.red; ctx.beginPath(); ctx.arc(mx + mw - 14, y + 12, 6, 0, Math.PI*2); ctx.fill() }
  buttons.push({ x: mx, y, w: mw, h: dh, action: startDaily })
  y += dh + 14 * u

  // 4. 开始闯关大按钮
  const bh = 62 * u
  ctx.save()
  ctx.shadowColor = 'rgba(176,58,46,0.35)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4
  ctx.fillStyle = COLORS.red; roundRect(mx, y, mw, bh, 14); ctx.fill()
  ctx.restore()
  text('▶  开始闯关', W/2, y + bh/2 - 11, 21, '#ffffff')
  text(lv.chapter + ' · 第' + lv.levelNo + '关 · 目标消' + lv.targetWords + '词', W/2, y + bh/2 + 16, 12, 'rgba(255,255,255,0.85)')
  buttons.push({ x: mx, y, w: mw, h: bh, action: () => startLevel(state.levelIdx) })
  y += bh + 14 * u

  // 5. 四宫格玩法入口
  const gap = 12, gw = (mw - gap) / 2, gh = 92 * u
  const cells = [
    { icon:'册', name:'历史人物', sub:'随机朝代 · 拼人名', color:GREEN, action: startRandomAtlasPlay },
    { icon:'诗', name:'诗词', sub:'1132联 · 对句', color:COLORS.gold, action: startPoem },
    { icon:'图', name:'山河图', sub:'34省 · 点亮家乡', color:COLORS.red, action: startGeo },
    { icon:'战', name:'PK对战', sub:'人机竞速', color:'#7a4fa3', action: startPk }
  ]
  cells.forEach((c, i) => {
    const x = mx + (i % 2) * (gw + gap), cy = y + Math.floor(i/2) * (gh + gap)
    ctx.save()
    ctx.fillStyle = COLORS.card; roundRect(x, cy, gw, gh, 14); ctx.fill()
    ctx.strokeStyle = COLORS.line; ctx.stroke()
    ctx.fillStyle = c.color; roundRect(x + 14, cy + 14, 34, 34, 8); ctx.fill()
    text(c.icon, x + 31, cy + 32, 18, '#ffffff')
    text(c.name, x + 14, cy + gh - 32, 16, COLORS.ink, 'left')
    text(c.sub, x + 14, cy + gh - 13, 11, COLORS.sub, 'left')
    ctx.restore()
    buttons.push({ x, y: cy, w: gw, h: gh, action: c.action })
  })
  y += gh * 2 + gap + 14 * u

  // 6. 底部小按钮：排行榜 / 分享
  const sbh = 46 * u, sbw = (mw - gap) / 2
  const smallBtn = (x, icon, label, color, action) => {
    ctx.fillStyle = COLORS.card; roundRect(x, y, sbw, sbh, 12); ctx.fill()
    ctx.strokeStyle = COLORS.line; ctx.stroke()
    ctx.fillStyle = color; roundRect(x + 14, y + (sbh-28)/2, 28, 28, 7); ctx.fill()
    text(icon, x + 28, y + sbh/2 + 1, 15, '#ffffff')
    text(label, x + sbw/2 + 16, y + sbh/2 + 1, 16, COLORS.ink)
    buttons.push({ x, y, w: sbw, h: sbh, action })
  }
  smallBtn(mx, '榜', '排行榜', COLORS.gold, loadRank)
  smallBtn(mx + sbw + gap, '享', '分享给好友', COLORS.red,
    () => wx.shareAppMessage({ title: '汉字极速消：拼字成词，你能过几关？' }))

  if (state.homeToast) {
    const tw = 240
    ctx.fillStyle = 'rgba(43,33,24,0.88)'; roundRect((W-tw)/2, H - 120, tw, 40, 20); ctx.fill()
    text(state.homeToast, W/2, H - 99, 14, '#ffffff')
  }
  text('适龄提示 8+  ·  汉字极速消 v0.1.0', W/2, H - 34, 11, COLORS.sub)
}

let buttons = []
function draw() {
  buttons = []
  ctx.fillStyle = COLORS.bg
  ctx.fillRect(0, 0, W, H)

  if (state.screen === 'loading') {
    text('汉字极速消', W / 2, H / 2 - 30, 44, COLORS.ink)
    text('加载中…', W / 2, H / 2 + 30, 16, COLORS.sub)
    return
  }

  if (state.screen === 'home') {
    drawHome()
    return
  }

  if (state.screen === 'play') {
    if (state.mode === 'daily') {
      text('每日一题', W / 2, TOP + 28, 20, COLORS.ink)
      text('已消 ' + state.done + '/' + state.target + '   ⏱ ' + state.timeLeft + 's', W / 2, TOP + 62, 16, COLORS.red)
    } else if (state.mode === 'atlas') {
      text('历史人物', W / 2, TOP + 28, 20, COLORS.ink)
      text('朝代 · ' + state.atlasPlayDynasty + '   已拼 ' + state.done + '/' + state.target + ' 人   ⏱ ' + state.timeLeft + 's', W / 2, TOP + 62, 16, COLORS.red)
    } else if (state.mode === 'poem') {
      const poem = curPoem() || {}
      text('诗 词', W / 2, TOP + 24, 20, COLORS.ink)
      text('第 ' + (state.poemIdx + 1) + '/' + state.target + ' 联   ⏱ ' + state.timeLeft + 's', W / 2, TOP + 52, 14, COLORS.red)
      text(poem.upperLine || '', W / 2, TOP + 82, 26, COLORS.ink)
      text(((poem.dynasty || '') + ' · ' + (poem.author || '')), W / 2, TOP + 108, 13, COLORS.sub)
    } else if (state.mode === 'geo') {
      text('山 河 图', W / 2, TOP + 28, 20, COLORS.ink)
      text(state.geoProv + '   已拼 ' + state.done + '/' + state.target + ' 词   ⏱ ' + state.timeLeft + 's', W / 2, TOP + 62, 16, COLORS.red)
    } else if (state.mode === 'pk') {
      text('PK 对 战', W / 2, TOP + 24, 20, COLORS.ink)
      // 双方进度条
      const barW = W - 150, bx = 78
      const bar = (y, label, n, color) => {
        text(label, 40, y + 8, 14, COLORS.ink)
        ctx.fillStyle = '#e8dcc0'; roundRect(bx, y, barW, 16, 8); ctx.fill()
        ctx.fillStyle = color
        if (n > 0) { roundRect(bx, y, Math.max(16, barW * n / state.target), 16, 8); ctx.fill() }
        text(n + '/' + state.target, bx + barW + 22, y + 8, 13, COLORS.sub)
      }
      bar(TOP + 46, '我', state.done, COLORS.red)
      bar(TOP + 72, '文曲星', state.pkOpp, '#7a4fa3')
      text((state.done > state.pkOpp ? '领先！' : state.done < state.pkOpp ? '落后，加油' : '势均力敌') +
        '   ⏱ ' + state.timeLeft + 's', W / 2, TOP + 106, 14, COLORS.red)
      text('人机对战，好友PK即将开放', W / 2, H - 96, 11, COLORS.sub)
    } else {
      const lv = state.levels[state.levelIdx]
      text(lv.chapter + ' · 第' + lv.levelNo + '关', W / 2, TOP + 28, 20, COLORS.ink)
      text('已消 ' + state.done + '/' + state.target + '   ⏱ ' + state.timeLeft + 's', W / 2, TOP + 62, 16, COLORS.red)
    }
    // 空格子数与答案字数相符（见 baseSlotCount），居中排布
    const slots = slotCount()
    const slotY = TOP + (state.mode === 'poem' ? 124 : state.mode === 'pk' ? 124 : 96)
    const gap = 8
    const slot = Math.min(52, (W - 36 - gap * (slots - 1)) / slots)
    const sx = (W - slot * slots - gap * (slots - 1)) / 2
    for (let i = 0; i < slots; i++) {
      const x = sx + i * (slot + gap)
      ctx.fillStyle = COLORS.card
      roundRect(x, slotY, slot, slot, 10); ctx.fill()
      ctx.strokeStyle = COLORS.red; ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([])
      const t = state.sel[i] != null ? state.tiles[state.sel[i]] : null
      if (t) text(t.ch, x + slot / 2, slotY + slot / 2, Math.min(30, slot * 0.58), COLORS.red)
    }
    if (state.mode === 'atlas' && state.atlasHint) {
      text('典故提示：' + state.atlasHint.keyword, W / 2, TOP + 168, 15, COLORS.gold)
    }
    if (state.mode === 'geo' && state.geoHintCat) {
      text('提示：' + state.geoHintCat, W / 2, TOP + 168, 15, COLORS.gold)
    }
    if (state.mode === 'poem') {
      text('拼出下句', W / 2, TOP + 200, 14, COLORS.gold)
    }
    if ((state.mode === 'level' || state.mode === 'daily' || state.mode === 'pk') && (state.targetQueue || []).length) {
      const head = state.targetQueue[0]
      text('目标：' + (head.length === 4 ? '成语' : head.length + '字词'), W / 2, TOP + (state.mode === 'pk' ? 196 : 168), 15, COLORS.gold)
    }
    if (state.toast) text(state.toast, W / 2, TOP + ((state.mode === 'atlas' || state.mode === 'geo') ? 194 : state.mode === 'poem' ? 216 : state.mode === 'pk' ? 212 : 194), 15, COLORS.gold)
    state.tiles.forEach((t) => {
      if (t.gone) return
      const selected = state.sel.includes(state.tiles.indexOf(t))
      ctx.fillStyle = selected ? COLORS.red : COLORS.tile
      roundRect(t.x, t.y, t.size, t.size, 10); ctx.fill()
      ctx.strokeStyle = COLORS.line; ctx.stroke()
      text(t.ch, t.x + t.size / 2, t.y + t.size / 2, Math.min(30, t.size * 0.52),
        selected ? '#ffffff' : COLORS.ink)
    })
    buttons.push({ ...button('返回', 18, H - 70, 90, 44, false), action: () => {
      clearInterval(state.timer); state.timer = null; state.atlasPopup = null; state.popup = null
      clearTimeout(state.pkTimer); state.pkTimer = null
      state.screen = 'home'; draw()
    } })
    if (state.atlasPopup) drawUnlockPopup(state.atlasPopup)
    if (state.popup) drawCardPopup(state.popup)
    return
  }

  if (state.screen === 'result') {
    const r = state.result || { win: false, stars: 0, used: 0 }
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
    } else if (state.mode === 'pk') {
      text(r.win ? '胜 利' : r.drawGame ? '平 局' : '惜 败', W / 2, TOP + 150, 46, r.win ? COLORS.red : COLORS.sub)
      text('我 ' + state.done + ' : ' + state.pkOpp + ' 文曲星', W / 2, TOP + 208, 20, COLORS.ink)
      text('用时 ' + r.used + ' 秒 · 段位分 ' + (state.pkDelta >= 0 ? '+' : '') + state.pkDelta + '（当前 ' + state.pkScore + '）', W / 2, TOP + 246, 16, COLORS.gold)
      text('人机对战，好友PK即将开放', W / 2, TOP + 282, 12, COLORS.sub)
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


  if (state.screen === 'rank') {
    text('排 行 榜', W / 2, TOP + 46, 30, COLORS.ink)
    if (!state.rankRows.length) text('加载中…', W / 2, TOP + 126, 15, COLORS.sub)
    const rowStep = Math.min(52, (H - TOP - 230) / 10)
    state.rankRows.slice(0, 10).forEach((row, i) => {
      const y = TOP + 106 + i * rowStep
      ctx.fillStyle = COLORS.card
      roundRect(30, y, W - 60, Math.min(44, rowStep - 6), 10); ctx.fill()
      text(String(i + 1), 62, y + 22, 17, COLORS.gold)
      text(row.nickname || '玩家', 110, y + 22, 16, COLORS.ink, 'left')
      text(row.score + ' 分', W - 55, y + 22, 16, COLORS.red, 'right')
    })
    buttons.push({ ...button('返回', 60, H - 90, W - 120, 52, false), action: () => { state.screen = 'home'; draw() } })
  }
}


// 通用卡片弹层（诗词赏析/山河图小卡，计时暂停）
function drawCardPopup(pop) {
  ctx.fillStyle = 'rgba(43,33,24,0.55)'
  ctx.fillRect(0, 0, W, H)
  const bw = W - 80, bh = 320, x = 40, y = (H - bh) / 2
  ctx.fillStyle = COLORS.card
  roundRect(x, y, bw, bh, 18); ctx.fill()
  ctx.strokeStyle = COLORS.gold; ctx.lineWidth = 2.5; ctx.stroke(); ctx.lineWidth = 1
  text(pop.title, W / 2, y + 40, 15, COLORS.gold)
  wrapText(pop.main, W / 2, y + 86, bw - 48, 34, pop.main.length > 8 ? 24 : 34, COLORS.ink)
  if (pop.sub) text(pop.sub, W / 2, y + 140, 15, COLORS.sub)
  if (pop.body) wrapText(pop.body, W / 2, y + 178, bw - 56, 24, 16, COLORS.ink)
  if (pop.foot) text(pop.foot, W / 2, y + 232, 15, COLORS.red)
  buttons.push({ ...button(pop.btn, x + 40, y + bh - 72, bw - 80, 50, true),
    action: () => { const cb = pop.onClose; state.popup = null; if (cb) cb(); else draw() } })
}

// 人物卡弹层（计时暂停，点继续恢复）
function drawUnlockPopup(fig) {
  ctx.fillStyle = 'rgba(43,33,24,0.55)'
  ctx.fillRect(0, 0, W, H)
  const bw = W - 80, bh = 340, x = 40, y = (H - bh) / 2
  ctx.fillStyle = COLORS.card
  roundRect(x, y, bw, bh, 18); ctx.fill()
  ctx.strokeStyle = RARITY_COLORS[fig.rarity] || COLORS.line
  ctx.lineWidth = 2.5; ctx.stroke(); ctx.lineWidth = 1
  text('人物卡', W / 2, y + 40, 15, COLORS.gold)
  text(fig.name, W / 2, y + 86, 38, COLORS.ink)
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
  const active = (state.popup || state.atlasPopup) ? buttons.slice(-1) : buttons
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

wx.showShareMenu({ withShareTicket: true })
wx.onShareAppMessage(() => ({ title: '汉字极速消：拼字成词，你能过几关？' }))

draw()
boot()
