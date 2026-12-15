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
  screen: 'loading', // loading | home | play | result | rank | atlas | atlasList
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
  // 历史人物图鉴
  dynasties: [],          // [{dynasty, count}]
  atlasPage: 0,
  atlasDynasty: '',
  atlasFigures: [],       // 当前分区人物
  atlasListPage: 0,
  atlasDetail: null,      // 当前查看的人物
  collectedIds: new Set(JSON.parse(wx.getStorageSync('collectedFigures') || '[]')),
  atlasMsg: ''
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

// ---------- 棋盘 ----------
function startLevel(idx) {
  const lv = state.levels[idx]
  state.levelIdx = idx
  state.target = lv.targetWords
  state.done = 0
  state.errors = 0
  state.timeLeft = lv.timeLimitSec
  state.screen = 'play'
  buildBoard(lv.boardSize)
  clearInterval(state.timer)
  state.timer = setInterval(() => {
    state.timeLeft--
    if (state.timeLeft <= 0) finishLevel(false)
    else draw()
  }, 1000)
  draw()
}

function buildBoard(size) {
  // 种词：互不重叠格子，保证有词可拼（与原型一致的防死局策略）
  const total = size * size
  const cells = new Array(total).fill('')
  const candidates = shuffle(state.words.filter((w) => w.length >= 2 && w.length <= 4))
  let placed = 0
  for (const w of candidates) {
    if (placed >= Math.ceil(total / 6)) break
    const free = []
    for (let i = 0; i < total; i++) if (!cells[i]) free.push(i)
    if (free.length < w.length) break
    const picks = shuffle(free).slice(0, w.length)
    picks.forEach((pos, k) => { cells[pos] = w[k] })
    placed++
  }
  const pool = shuffle(state.words.join('').split(''))
  for (let i = 0; i < total; i++) if (!cells[i]) cells[i] = pool[i % pool.length]
  const margin = 18
  const gap = 8
  const tileSize = (W - margin * 2 - gap * (size - 1)) / size
  const top = 240
  state.tiles = cells.map((ch, i) => ({
    ch,
    x: margin + (i % size) * (tileSize + gap),
    y: top + Math.floor(i / size) * (tileSize + gap),
    size: tileSize,
    gone: false
  }))
  state.sel = []
}

function refillTiles() {
  // 消除后上方下落补齐的简化版：空位补新字并重新种一个词
  const pool = shuffle(state.words.join('').split(''))
  state.tiles.forEach((t, i) => {
    if (t.gone) { t.ch = pool[i % pool.length]; t.gone = false }
  })
}

function onTapTile(i) {
  const at = state.sel.indexOf(i)
  if (at >= 0) state.sel.splice(at, 1)
  else state.sel.push(i)
  const word = state.sel.map((j) => state.tiles[j].ch).join('')
  // 命中且不可延长时消除
  const canExtend = state.words.some((w) => w.length > word.length && w.startsWith(word))
  if (state.wordSet.has(word) && !canExtend) {
    state.sel.forEach((j) => { state.tiles[j].gone = true })
    state.sel = []
    state.done++
    state.toast = '消除「' + word + '」'
    refillTiles()
    if (state.done >= state.target) return finishLevel(true)
  } else if (state.sel.length >= 4) {
    // 填满未命中才判错：刷新棋盘扣时
    state.errors++
    state.timeLeft = Math.max(0, state.timeLeft - 2)
    state.toast = '未命中，扣 2 秒'
    buildBoard(state.levels[state.levelIdx].boardSize)
  }
  draw()
}

function finishLevel(win) {
  clearInterval(state.timer)
  const lv = state.levels[state.levelIdx]
  const used = lv.timeLimitSec - state.timeLeft
  const stars = win ? (state.errors === 0 ? 3 : state.timeLeft >= lv.timeLimitSec * 0.4 ? 2 : 1) : 0
  state.result = { win, stars, used }
  state.screen = 'result'
  if (state.online && state.openid) {
    if (win) api.saveProgress({ openid: state.openid, levelId: lv.id, stars, timeSec: used }).catch(() => {})
    api.submitScore({
      openid: state.openid, nickname: '玩家', mode: 'SPRINT',
      score: state.done * 100 + stars * 50, timeSec: used
    }).catch(() => {})
  }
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


// ---------- 历史人物图鉴 ----------
const DYNASTY_ORDER = ['商', '西周', '东周（春秋/战国）', '秦', '西汉', '东汉', '三国', '西晋',
  '东晋十六国', '南北朝', '隋', '唐', '五代十国', '宋（北宋/南宋）', '辽金西夏', '元', '明', '清', '近代']
const RARITY_COLORS = { '传说': '#c9971c', '稀有': '#7a4fa3', '普通': '#8a7a63' }
const figuresCache = {} // dynasty -> 人物数组

function saveCollectedCache() {
  wx.setStorageSync('collectedFigures', JSON.stringify([...state.collectedIds]))
}

function collectedInDynasty(dynasty) {
  const list = figuresCache[dynasty]
  if (!list) return null
  return list.filter((f) => state.collectedIds.has(f.id)).length
}

function loadAtlas() {
  state.screen = 'atlas'
  state.atlasPage = 0
  state.atlasDetail = null
  state.atlasMsg = '加载中…'
  draw()
  Promise.all([
    api.dynasties(),
    state.openid && state.openid !== 'offline' ? api.collected(state.openid).catch(() => null) : Promise.resolve(null)
  ]).then(([dynasties, collected]) => {
    state.dynasties = dynasties && dynasties.length
      ? dynasties : DYNASTY_ORDER.map((d) => ({ dynasty: d, count: 0 }))
    if (collected) {
      collected.forEach((r) => state.collectedIds.add(r.figureId))
      saveCollectedCache()
    }
    state.atlasMsg = ''
    draw()
  }).catch(() => {
    state.dynasties = DYNASTY_ORDER.map((d) => ({ dynasty: d, count: 0 }))
    state.atlasMsg = '未连接服务器，图鉴需联网查看'
    draw()
  })
}

function openDynasty(dynasty) {
  state.atlasDynasty = dynasty
  state.atlasListPage = 0
  state.atlasDetail = null
  state.screen = 'atlasList'
  if (figuresCache[dynasty]) {
    state.atlasFigures = figuresCache[dynasty]
    state.atlasMsg = ''
    draw()
    return
  }
  state.atlasFigures = []
  state.atlasMsg = '加载中…'
  draw()
  api.figures(dynasty).then((rows) => {
    figuresCache[dynasty] = rows || []
    state.atlasFigures = figuresCache[dynasty]
    state.atlasMsg = ''
    draw()
  }).catch(() => {
    state.atlasMsg = '未连接服务器，图鉴需联网查看'
    draw()
  })
}

function collectFigure(fig) {
  if (!state.openid || state.openid === 'offline') {
    state.atlasMsg = '离线状态，连接服务器后可收集'
    draw()
    return
  }
  api.collectFigure(state.openid, fig.id).then(() => {
    state.collectedIds.add(fig.id)
    saveCollectedCache()
    draw()
  }).catch(() => { state.atlasMsg = '收集失败，请检查网络'; draw() })
}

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
    text('字 消 消', W / 2, 110, 52, COLORS.ink)
    text('拼字成词 · 消除下落', W / 2, 155, 15, COLORS.sub)
    text(state.online ? '已连接服务器' : '离线模式（兜底词库）', W / 2, 185, 13, COLORS.gold)
    const lv = state.levels[state.levelIdx] || state.levels[0]
    buttons.push({ ...button('开始闯关 · 第' + lv.levelNo + '关', 60, 250, W - 120, 56, true), action: () => startLevel(state.levelIdx) })
    buttons.push({ ...button('历史人物图鉴', 60, 325, W - 120, 52, false), action: loadAtlas })
    buttons.push({ ...button('排行榜', 60, 392, W - 120, 52, false), action: loadRank })
    buttons.push({ ...button('分享给好友', 60, 459, W - 120, 52, false), action: () => wx.shareAppMessage({ title: '汉字极速消：拼字成词，你能过几关？' }) })
    text('主线120关 · 历史人物图鉴 · 诗词 · 山河图', W / 2, 550, 13, COLORS.sub)
    return
  }

  if (state.screen === 'play') {
    const lv = state.levels[state.levelIdx]
    text(lv.chapter + ' · 第' + lv.levelNo + '关', W / 2, 52, 20, COLORS.ink)
    text('已消 ' + state.done + '/' + state.target + '   ⏱ ' + state.timeLeft + 's', W / 2, 86, 16, COLORS.red)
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
    if (state.toast) text(state.toast, W / 2, 205, 15, COLORS.gold)
    state.tiles.forEach((t) => {
      if (t.gone) return
      const selected = state.sel.includes(state.tiles.indexOf(t))
      ctx.fillStyle = selected ? COLORS.red : COLORS.tile
      roundRect(t.x, t.y, t.size, t.size, 10); ctx.fill()
      ctx.strokeStyle = COLORS.line; ctx.stroke()
      text(t.ch, t.x + t.size / 2, t.y + t.size / 2, Math.min(30, t.size * 0.52),
        selected ? '#ffffff' : COLORS.ink)
    })
    buttons.push({ ...button('返回', 18, H - 70, 90, 44, false), action: () => { clearInterval(state.timer); state.screen = 'home'; draw() } })
    return
  }

  if (state.screen === 'result') {
    const r = state.result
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


  if (state.screen === 'atlas') {
    text('历史人物图鉴', W / 2, 58, 30, COLORS.ink)
    text('已收集 ' + state.collectedIds.size + ' 人', W / 2, 92, 14, COLORS.gold)
    if (state.atlasMsg) text(state.atlasMsg, W / 2, 122, 14, COLORS.red)
    const perPage = 10
    const pages = Math.max(1, Math.ceil(state.dynasties.length / perPage))
    const rows = state.dynasties.slice(state.atlasPage * perPage, state.atlasPage * perPage + perPage)
    rows.forEach((row, i) => {
      const col = i % 2, r = Math.floor(i / 2)
      const bw = (W - 60 - 14) / 2, bh = 74
      const x = 30 + col * (bw + 14), y = 145 + r * (bh + 14)
      ctx.fillStyle = COLORS.card
      roundRect(x, y, bw, bh, 12); ctx.fill()
      ctx.strokeStyle = COLORS.line; ctx.stroke()
      text(row.dynasty, x + bw / 2, y + 26, row.dynasty.length > 6 ? 16 : 19, COLORS.ink)
      const got = collectedInDynasty(row.dynasty)
      text(row.count ? (got == null ? '共 ' + row.count + ' 人' : '已收集 ' + got + '/' + row.count) : '—',
        x + bw / 2, y + 52, 13, COLORS.sub)
      buttons.push({ x, y, w: bw, h: bh, action: () => openDynasty(row.dynasty) })
    })
    const navY = 145 + 5 * 88 + 6
    if (state.atlasPage > 0) {
      buttons.push({ ...button('上一页', 30, navY, 110, 46, false), action: () => { state.atlasPage--; draw() } })
    }
    text((state.atlasPage + 1) + ' / ' + pages, W / 2, navY + 23, 14, COLORS.sub)
    if (state.atlasPage + 1 < pages) {
      buttons.push({ ...button('下一页', W - 140, navY, 110, 46, false), action: () => { state.atlasPage++; draw() } })
    }
    buttons.push({ ...button('返回首页', 60, H - 76, W - 120, 52, false), action: () => { state.screen = 'home'; draw() } })
    return
  }

  if (state.screen === 'atlasList') {
    text(state.atlasDynasty, W / 2, 58, 28, COLORS.ink)
    const got = state.atlasFigures.filter((f) => state.collectedIds.has(f.id)).length
    text('已收集 ' + got + ' / ' + state.atlasFigures.length, W / 2, 92, 14, COLORS.gold)
    if (state.atlasMsg) text(state.atlasMsg, W / 2, 122, 14, COLORS.red)
    const perPage = 12
    const pages = Math.max(1, Math.ceil(state.atlasFigures.length / perPage))
    const rows = state.atlasFigures.slice(state.atlasListPage * perPage, state.atlasListPage * perPage + perPage)
    rows.forEach((fig, i) => {
      const col = i % 3, r = Math.floor(i / 3)
      const bw = (W - 60 - 24) / 3, bh = 104
      const x = 30 + col * (bw + 12), y = 145 + r * (bh + 12)
      const owned = state.collectedIds.has(fig.id)
      ctx.fillStyle = owned ? COLORS.card : '#e8dfc9'
      roundRect(x, y, bw, bh, 12); ctx.fill()
      ctx.strokeStyle = owned ? (RARITY_COLORS[fig.rarity] || COLORS.line) : COLORS.line
      ctx.lineWidth = owned && fig.rarity === '传说' ? 2.5 : 1
      ctx.stroke(); ctx.lineWidth = 1
      text(owned ? fig.name : '？？？', x + bw / 2, y + 38, fig.name.length > 3 ? 18 : 22,
        owned ? COLORS.ink : COLORS.sub)
      text(fig.rarity || '', x + bw / 2, y + 72, 13, RARITY_COLORS[fig.rarity] || COLORS.sub)
      buttons.push({ x, y, w: bw, h: bh, action: () => { state.atlasDetail = fig; draw() } })
    })
    const navY = 145 + 4 * 116 + 6
    if (state.atlasListPage > 0) {
      buttons.push({ ...button('上一页', 30, navY, 110, 46, false), action: () => { state.atlasListPage--; draw() } })
    }
    text((state.atlasListPage + 1) + ' / ' + pages, W / 2, navY + 23, 14, COLORS.sub)
    if (state.atlasListPage + 1 < pages) {
      buttons.push({ ...button('下一页', W - 140, navY, 110, 46, false), action: () => { state.atlasListPage++; draw() } })
    }
    buttons.push({ ...button('返回图鉴', 60, H - 76, W - 120, 52, false), action: () => { state.screen = 'atlas'; draw() } })
    if (state.atlasDetail) drawFigureDetail(state.atlasDetail)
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


// 人物详情弹层
function drawFigureDetail(fig) {
  const owned = state.collectedIds.has(fig.id)
  ctx.fillStyle = 'rgba(43,33,24,0.55)'
  ctx.fillRect(0, 0, W, H)
  const bw = W - 80, bh = 330, x = 40, y = (H - bh) / 2
  ctx.fillStyle = COLORS.card
  roundRect(x, y, bw, bh, 18); ctx.fill()
  ctx.strokeStyle = RARITY_COLORS[fig.rarity] || COLORS.line
  ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1
  text(owned ? fig.name : '？？？', W / 2, y + 52, 36, COLORS.ink)
  text((fig.dynasty || '') + ' · ' + (owned ? (fig.identity || '') : '未收集') + ' · ' + (fig.rarity || ''),
    W / 2, y + 96, 15, RARITY_COLORS[fig.rarity] || COLORS.sub)
  if (owned) {
    wrapText(fig.intro || '', W / 2, y + 140, bw - 56, 24, 16, COLORS.ink)
    text('典故：' + (fig.keyword || ''), W / 2, y + 228, 16, COLORS.red)
  } else {
    text('在关卡中拼出此人名即可解锁', W / 2, y + 150, 15, COLORS.sub)
    buttons.push({ ...button('收集此人', x + 40, y + 196, bw - 80, 50, true), action: () => collectFigure(fig) })
  }
  buttons.push({ ...button('关闭', x + 40, y + bh - 72, bw - 80, 50, false),
    action: () => { state.atlasDetail = null; state.atlasMsg = ''; draw() } })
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
