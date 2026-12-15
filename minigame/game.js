// 汉字极速消 · 微信小游戏入口（原生 Canvas，无引擎依赖）
// 闭环：wx.login -> 拉关卡/词库 -> 组棋盘游玩 -> 回传进度与成绩 -> 排行榜
const api = require('./js/api')
const fallback = require('./js/fallback')

const canvas = wx.createCanvas()
const ctx = canvas.getContext('2d')
const info = wx.getSystemInfoSync()
const W = info.windowWidth
const H = info.windowHeight
const dpr = info.pixelRatio || 1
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
  mode: 'level',          // level | atlas | daily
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
}

function startTimer(onTimeout) {
  clearInterval(state.timer)
  state.timer = setInterval(() => {
    if (state.finished || state.atlasPopup) return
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
function startRandomAtlasPlay() {
  const tried = new Set()
  const attempt = () => {
    const rest = DYNASTY_ORDER.filter((d) => !tried.has(d))
    if (!rest.length) return atlasLoadFail()
    const dynasty = rest[Math.floor(Math.random() * rest.length)]
    tried.add(dynasty)
    const cached = figuresCache[dynasty]
    if (cached && cached.length) return startAtlasPlay(dynasty, cached)
    api.figures(dynasty).then((rows) => {
      if (rows && rows.length) {
        figuresCache[dynasty] = rows
        startAtlasPlay(dynasty, rows)
      } else if (tried.size < 3) attempt()
      else atlasLoadFail()
    }).catch(() => {
      if (tried.size < 3 && state.online) attempt()
      else atlasLoadFail()
    })
  }
  attempt()
}

function atlasLoadFail() {
  state.screen = 'home'
  state.homeToast = '人物数据未加载，请连接服务器后重试'
  draw()
  setTimeout(() => { state.homeToast = ''; if (state.screen === 'home') draw() }, 2000)
}

function startAtlasPlay(dynasty, figures) {
  if (!figures || !figures.length) return atlasLoadFail()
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
  const tileSize = (W - margin * 2 - gap * (size - 1)) / size
  const top = 240
  // 全新生成所有格子，gone 一律 false，不带上一局残留
  state.tiles = cells.map((ch, i) => ({
    ch,
    x: margin + (i % size) * (tileSize + gap),
    y: top + Math.floor(i / size) * (tileSize + gap),
    size: tileSize,
    gone: false
  }))
  state.sel = []
  state.seededWords = placedWords
}

function refillTiles() {
  if (state.mode === 'atlas') return refillAtlasTiles()
  const pool = shuffle(state.playWords.join('').split(''))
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
  if (state.finished || state.atlasPopup) return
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
    if (state.mode === 'atlas') return onAtlasEliminate(word)
    state.toast = '消除「' + word + '」'
    refillTiles()
    if (state.done >= state.target) return state.mode==='daily' ? finishDaily(true) : finishLevel(true)
  } else if (state.sel.length >= 4) {
    // 填满未命中才判错：刷新棋盘扣 2 秒（两模式一致）
    state.errors++
    state.timeLeft = Math.max(0, state.timeLeft - 2)
    state.toast = '未命中，扣 2 秒'
    if (state.mode === 'atlas') { buildBoard(state.boardSize, pickAtlasNames(state.boardSize)); updateAtlasHint() }
    else buildBoard(state.boardSize, state.playWords)
    if (state.timeLeft <= 0) {
      return state.mode === 'atlas' ? finishAtlasPlay(false) : state.mode==='daily' ? finishDaily(false) : finishLevel(false)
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
  const u = Math.min(1.05, Math.max(0.72, H / 812)) // 纵向缩放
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
  let y = 34 * u + 8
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
  const soon = (name) => () => {
    state.homeToast = name + '即将开放，敬请期待'
    draw()
    setTimeout(() => { state.homeToast = ''; if (state.screen === 'home') draw() }, 1600)
  }
  const cells = [
    { icon:'册', name:'历史人物', sub:'随机朝代 · 拼人名', color:GREEN, action: startRandomAtlasPlay },
    { icon:'诗', name:'诗词图鉴', sub:'1132联名句', color:COLORS.gold, action: soon('诗词图鉴'), dim:true },
    { icon:'图', name:'山河图', sub:'点亮34省', color:COLORS.red, action: soon('山河图'), dim:true },
    { icon:'战', name:'PK对战', sub:'好友竞速', color:'#7a4fa3', action: soon('PK对战'), dim:true }
  ]
  cells.forEach((c, i) => {
    const x = mx + (i % 2) * (gw + gap), cy = y + Math.floor(i/2) * (gh + gap)
    ctx.save(); if (c.dim) ctx.globalAlpha = 0.62
    ctx.fillStyle = COLORS.card; roundRect(x, cy, gw, gh, 14); ctx.fill()
    ctx.strokeStyle = COLORS.line; ctx.stroke()
    ctx.fillStyle = c.color; roundRect(x + 14, cy + 14, 34, 34, 8); ctx.fill()
    text(c.icon, x + 31, cy + 32, 18, '#ffffff')
    text(c.name, x + 14, cy + gh - 32, 16, COLORS.ink, 'left')
    text(c.sub, x + 14, cy + gh - 13, 11, COLORS.sub, 'left')
    if (c.dim) {
      ctx.fillStyle = COLORS.sub; roundRect(x + gw - 62, cy + 12, 50, 20, 10); ctx.fill()
      text('即将开放', x + gw - 37, cy + 23, 10, '#ffffff')
    }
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
      text('每日一题', W / 2, 52, 20, COLORS.ink)
      text('已消 ' + state.done + '/' + state.target + '   ⏱ ' + state.timeLeft + 's', W / 2, 86, 16, COLORS.red)
    } else if (state.mode === 'atlas') {
      text('历史人物', W / 2, 52, 20, COLORS.ink)
      text('朝代 · ' + state.atlasPlayDynasty + '   已拼 ' + state.done + '/' + state.target + ' 人   ⏱ ' + state.timeLeft + 's', W / 2, 86, 16, COLORS.red)
    } else {
      const lv = state.levels[state.levelIdx]
      text(lv.chapter + ' · 第' + lv.levelNo + '关', W / 2, 52, 20, COLORS.ink)
      text('已消 ' + state.done + '/' + state.target + '   ⏱ ' + state.timeLeft + 's', W / 2, 86, 16, COLORS.red)
    }
    // 空格子
    const slot = 52, gap = 10
    const sx = (W - slot * 4 - gap * 3) / 2
    for (let i = 0; i < 4; i++) {
      const x = sx + i * (slot + gap)
      ctx.fillStyle = COLORS.card
      roundRect(x, 120, slot, slot, 10); ctx.fill()
      ctx.strokeStyle = COLORS.red; ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([])
      const t = state.sel[i] != null ? state.tiles[state.sel[i]] : null
      if (t) text(t.ch, x + slot / 2, 120 + slot / 2, 30, COLORS.red)
    }
    if (state.mode === 'atlas' && state.atlasHint) {
      text('典故提示：' + state.atlasHint.keyword, W / 2, 192, 15, COLORS.gold)
    }
    if (state.toast) text(state.toast, W / 2, state.mode === 'atlas' ? 218 : 205, 15, COLORS.gold)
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
      clearInterval(state.timer); state.timer = null; state.atlasPopup = null
      state.screen = 'home'; draw()
    } })
    if (state.atlasPopup) drawUnlockPopup(state.atlasPopup)
    return
  }

  if (state.screen === 'result') {
    const r = state.result || { win: false, stars: 0, used: 0 }
    if (state.mode === 'daily') {
      text('每日一题', W / 2, 52, 20, COLORS.ink)
      text('已消 ' + state.done + '/' + state.target + '   ⏱ ' + state.timeLeft + 's', W / 2, 86, 16, COLORS.red)
    } else if (state.mode === 'atlas') {
      text(r.win ? '拼 人 完 成' : '时 间 到', W / 2, 150, 42, COLORS.red)
      text(state.atlasPlayDynasty + ' · 本局拼出 ' + state.atlasFound.length + ' 人', W / 2, 205, 16, COLORS.sub)
      text(state.atlasFound.map((f) => f.name).join('、') || '暂无', W / 2, 240, 15, COLORS.gold)
      text('用时 ' + r.used + ' 秒 · 失误 ' + state.errors + ' 次', W / 2, 278, 16, COLORS.sub)
      buttons.push({ ...button('再来一局 · 随机朝代', 60, 330, W - 120, 56, true), action: startRandomAtlasPlay })
      buttons.push({ ...button('返回首页', 60, 402, W - 120, 52, false), action: () => { state.screen = 'home'; draw() } })
      return
    }
    text(r.win ? '过 关' : '时 间 到', W / 2, 180, 46, COLORS.red)
    if (r.win) text('★'.repeat(r.stars) + '☆'.repeat(3 - r.stars), W / 2, 240, 36, COLORS.gold)
    text('用时 ' + r.used + ' 秒 · 失误 ' + state.errors + ' 次', W / 2, 295, 16, COLORS.sub)
    if (r.win && state.levelIdx + 1 < state.levels.length) {
      buttons.push({ ...button('下一关', 60, 360, W - 120, 56, true), action: () => startLevel(state.levelIdx + 1) })
    }
    buttons.push({ ...button('再来一次', 60, 430, W - 120, 52, false), action: () => startLevel(state.levelIdx) })
    buttons.push({ ...button('返回首页', 60, 497, W - 120, 52, false), action: () => { state.screen = 'home'; draw() } })
    return
  }


  if (state.screen === 'rank') {
    text('排 行 榜', W / 2, 70, 30, COLORS.ink)
    if (!state.rankRows.length) text('加载中…', W / 2, 150, 15, COLORS.sub)
    state.rankRows.slice(0, 10).forEach((row, i) => {
      const y = 130 + i * 52
      ctx.fillStyle = COLORS.card
      roundRect(30, y, W - 60, 44, 10); ctx.fill()
      text(String(i + 1), 62, y + 22, 17, COLORS.gold)
      text(row.nickname || '玩家', 110, y + 22, 16, COLORS.ink, 'left')
      text(row.score + ' 分', W - 55, y + 22, 16, COLORS.red, 'right')
    })
    buttons.push({ ...button('返回', 60, H - 90, W - 120, 52, false), action: () => { state.screen = 'home'; draw() } })
  }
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
  for (const b of buttons) {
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
