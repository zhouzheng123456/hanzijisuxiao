// 玩法逻辑：种词/判定/道具/各模式 start-finish/进度/排行榜数据
// 由 game.js 拆分而来：工厂函数接收共享 context（C），跨模块调用经 C 晚绑定，避免循环依赖。
const ad = require('./ad')

module.exports = function (C) {
  const { state, W, H, TOP, GEO, GUOCUI, SHANHE, SHANHAI, BENCAO, FIGURES, LOCAL_POEMS, DICT_SET, DICT_PREFIX } = C
  let adRequestSeq = 0 // 区分不同对局的广告请求，旧请求完成时不得给新局发奖
  const draw = (...a) => C.draw(...a)
  const sfx = (name) => { try { if (C.audio && C.audio[name]) C.audio[name]() } catch (e) {} }
function shuffle(a) {
  a = a.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const t = a[i]; a[i] = a[j]; a[j] = t
  }
  return a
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
      levelNo: i, boardSize: i <= 10 ? 3 : Math.min(6, 4 + Math.floor((i - 1) / 40)), // 前10关3x3新手盘，11-40关4x4，41-80关5x5，81关后6x6
      targetWords: Math.max(3, Math.min(6, 2 + Math.floor((i - 1) / 24))), // 3起步，中后期较旧版少1（上限6）
      // 闯关目标词统一为四字成语（第一章启蒙篇同样适配）
      minWordLength: 4, maxWordLength: 4,
      timeLimitSec: Math.max(90, 120 - Math.floor((i - 1) / 4)), // 整体+30秒：120起步，后期约90
      maxDifficulty: 2, exam: false
    })
  }
  return out
}

// ---------- 棋盘（闯关 / 历史人物共用） ----------
// 统一重置一局状态：进度、失误、选择、提示、结果、旧定时器全部清零，
// 避免倒计时结束点「再来一次」时残留上一局的消除进度/格子状态。
// ---------- 新手引导 ----------
// 首次进入任意玩法屏弹引导卡（storage 记已看），首页「玩法」入口可重看；
// 引导打开时计时暂停（startTimer / PK 对手 / 点选 / 道具均拦截）。
const GUIDE_KEY = 'guideSeenV1'
function guideSeen() { try { return !!wx.getStorageSync(GUIDE_KEY) } catch (e) { return false } }
function openGuide() { state.showGuide = true; draw() }
function closeGuide() {
  state.showGuide = false
  try { wx.setStorageSync(GUIDE_KEY, 1) } catch (e) {}
  draw()
}
function maybeShowGuide() { state.showGuide = !guideSeen() }

// 各模式前10局3x3新手盘：第11局起恢复4x4。局数按模式存storage，开局计数+1。
// 闯关不走此处（按关卡号前10关3x3，见defaultLevels）。
const MODE_PLAY_COUNT_KEY = 'modePlayCountsV1'
function nextBoardSize(mode) {
  let counts = {}
  try { const v = wx.getStorageSync(MODE_PLAY_COUNT_KEY); if (v && typeof v === 'object') counts = v } catch (e) {}
  const n = (counts[mode] || 0) + 1
  counts[mode] = n
  try { wx.setStorageSync(MODE_PLAY_COUNT_KEY, counts) } catch (e) {}
  state.modePlayNo = n
  return n <= 10 ? 3 : 4
}

function resetPlayState() {
  clearInterval(state.timer)
  state.timer = null
  maybeShowGuide() // 各模式 start 均经此处：首次进玩法屏自动弹引导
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
  // 道具次数每局重置：提示免费 2 次，洗牌/加时各免费 1 次
  state.props = { hint: 2, shuffle: 1, time: 1 }
  state.hintTiles = []
  clearInterval(state.hintTimer); state.hintTimer = null
  state.propConfirm = null
  state.adPlaying = false
  state.adSimulated = false
  adRequestSeq++ // 新局开始后，上一局未完成的广告请求自动失效
}

function startTimer(onTimeout) {
  clearInterval(state.timer)
  // 200ms 节拍：每 5 拍扣 1 秒；最后 10 秒每拍重绘，支撑倒计时胶囊红闪+心跳缩放
  let tick = 0
  state.timer = setInterval(() => {
    if (state.finished || state.showGuide || state.atlasPopup || state.popup || state.inputLock || state.propConfirm || state.adPlaying) return
    if (++tick % 5 !== 0) { if (state.timeLeft <= 10) draw(); return }
    state.timeLeft--
    if (state.timeLeft <= 0) { state.timeLeft = 0; onTimeout() }
    else draw()
  }, 200)
}

// 闯关专用词池：从与每日/PK 共用的 state.words 中单独过滤，只保留关卡配置的
// 四字成语。种词、补位和目标队列都以 playWords 为准；
// 每日一题与 PK 仍使用完整 state.words 与常用词放宽判定，不受影响。
function levelWordPool(lv) {
  const minLength = lv.minWordLength || 4
  const maxLength = lv.maxWordLength || 4
  return [...new Set(state.words)].filter((w) =>
    w && w.length >= minLength && w.length <= maxLength)
}

function startLevel(idx) {
  const lv = state.levels[idx]
  resetPlayState()
  state.mode = 'level'
  state.levelIdx = idx
  state.target = lv.targetWords
  state.timeLeft = lv.timeLimitSec
  state.boardSize = lv.boardSize
  state.playWords = levelWordPool(lv)
  state.playWordSet = new Set(state.playWords)
  state.screen = 'play'
  buildBoard(lv.boardSize, state.playWords)
  startTimer(() => finishLevel(false))
  draw()
}

// 历史人物：随机抽一个朝代直接开局，拼人名消除（前10局3×3，其后4×4），目标 3 人 / 限时 120 秒
// 全部使用本地 figures.js（986人），无需网络。
function localFigures(dynasty) {
  return FIGURES.filter((r) => r[1] === dynasty).map((r) => ({
    name: r[0], dynasty: r[1], identity: r[2], intro: r[3], rarity: r[4], keyword: r[5]
  }))
}
function startRandomAtlasPlay() {
  const dynasty = DYNASTY_ORDER[Math.floor(Math.random() * DYNASTY_ORDER.length)]
  let rows = figuresCache[dynasty]
  if (!rows || !rows.length) {
    rows = localFigures(dynasty)
    figuresCache[dynasty] = rows
  }
  startAtlasPlay(dynasty, rows)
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
  state.target = Math.min(3, figures.length)
  state.timeLeft = 120
  state.boardSize = nextBoardSize('atlas')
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
    .filter((f) => f && f.keyword && !found.has(f.name) && wordOnBoard(f.name))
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
// 诗词=下句长；历史人物=典故提示人物名长；省区特色=类别提示词长；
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
  const margin = 20
  const gap = 8
  let top = state.mode === 'pk' ? TOP + 306 : TOP + 232 // 棋盘下移，给目标条+倒计时胶囊留位
  // 底部固定道具栏；棋盘根据可用高度自适应，兼顾刘海屏与小屏。
  // 3x3 新手盘：字块按宽度公式自动放大（约106px vs 4x4约78px），
  // 种词上限 ceil(9/5)=2 个四字成语占 8 格，保证至少 1 组完整成语可拼；
  // 消除 4 格后 refillTiles 把新目标词种入空位，始终有词可拼、不死局。
  const availH = H - top - 112
  const tileSize = Math.min((W - margin * 2 - gap * (size - 1)) / size,
    (availH - gap * (size - 1)) / size)
  const left = (W - tileSize * size - gap * (size - 1)) / 2
  // 3x3 盘面较矮，在可用区域内垂直居中，避免下方大片空白
  if (size === 3) top += Math.max(0, (availH - (tileSize * size + gap * (size - 1))) / 2)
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

// 词的全部字是否都在盘面（多重集匹配，重复字需有足够字块）
function wordOnBoard(word) {
  const used = new Set()
  for (const ch of word) {
    const i = state.tiles.findIndex((t, j) => !t.gone && !used.has(j) && t.ch === ch)
    if (i < 0) return false
    used.add(i)
  }
  return true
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
  // 玩家拼出非种入词时可能打碎队列中旧目标词的字：清理不在盘面的队列词，
  // 保证队首（空格子数/提示依据）始终可拼；3x3 小盘面尤其容易发生。
  state.targetQueue = (state.targetQueue || []).filter((w) => wordOnBoard(w))
  if (!state.targetQueue.length) {
    const fallback = (state.seededWords || []).find((w) =>
      !(state.eliminatedWords && state.eliminatedWords.has(w)) && wordOnBoard(w)) ||
      state.playWords.find((w) => w.length >= 2 && w.length <= 4 && wordOnBoard(w))
    if (fallback) state.targetQueue = [fallback]
  }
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
  ensureSeededOnBoard(state.atlasFound.map((f) => f.name))
}

// 补位可能覆盖未拼出提示词的字（3x3小盘更易发生）：若盘面已无完整未拼种子词，
// 把一个未拼种子词重新种入，保证始终有词可拼、提示有效。
function ensureSeededOnBoard(foundWords) {
  const found = new Set(foundWords || [])
  const pending = (state.seededWords || []).filter((w) => !found.has(w))
  if (pending.some((w) => wordOnBoard(w))) return
  const w = pending[0] || (state.playWords || []).find((x) => x.length >= 2 && x.length <= 4 && !found.has(x))
  if (!w || w.length > state.tiles.length) return
  const positions = shuffle(state.tiles.map((t, i) => i))
  w.split('').forEach((ch, k) => { const t = state.tiles[positions[k]]; t.ch = ch; t.gone = false })
  if (!(state.seededWords || []).includes(w)) state.seededWords = (state.seededWords || []).concat(w)
  if (state.usedWords) state.usedWords.add(w)
}


// 放宽判定模式：每日/PK 认词库+目标队列+常用词校验词典；
// 闯关只认四字成语词库（两/三字常用词不消除、不计进度）；
// 历史人物/省区特色/诗词只认本模式答案，不放宽
function relaxedMode() {
  return state.mode === 'daily' || state.mode === 'pk'
}
function isAcceptedWord(word) {
  if (state.playWordSet.has(word)) return true
  return relaxedMode() && DICT_SET.has(word)
}
function canExtendWord(word) {
  if (state.playWords.some((w) => w.length > word.length && w.startsWith(word))) return true
  return relaxedMode() && DICT_PREFIX.has(word)
}
// 判错反馈：空格子红闪 + toast 说明，锁定点选约900ms 后再执行 after（清选择，棋盘不刷新）
function wrongFeedback(word, after) {
  sfx('error')
  state.inputLock = true
  state.wrongFlash = true
  state.toastRed = true
  state.toast = state.mode === 'poem'
    ? '下句不对，再想想（扣1秒）'
    : '「' + word + '」不是词语，扣1秒'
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
// 每局提示免费 2 次、洗牌/加时各免费 1 次，超出后观看激励视频获得一次
const PROP_DEFS = [
  { type: 'hint', icon: '提', label: '提示', color: '#F5A623' },
  { type: 'shuffle', icon: '洗', label: '洗牌', color: '#1fae8a' },
  { type: 'time', icon: '时', label: '加时', color: '#9B5CF6' }
]
function propToast(msg) {
  state.toast = msg; state.toastRed = false
  clearTimeout(state.propToastTimer)
  state.propToastTimer = setTimeout(() => { if (state.toast === msg) { state.toast = ''; draw() } }, 1800)
}
// 当前提示目标词：诗词=下句，历史人物=典故提示人物，省区特色=类别提示词，其余=目标队列队首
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
  if (state.screen !== 'play' || state.finished || state.showGuide || state.atlasPopup || state.popup ||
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
// 激励视频：js/ad.js 顶部 AD_UNIT_ID 为空或 API 不支持时模拟播放 2 秒后发放；
// 填真实广告位 ID 后走微信激励视频，完整看完才发放，中途关闭/加载失败不发放。
// state.adPlaying 会暂停主倒计时与 PK 对手进度；播放期间同时暂停背景音乐。
function grantPropByAd(type) {
  if (state.screen !== 'play' || state.finished || state.adPlaying) return
  if (!PROP_DEFS.some((d) => d.type === type)) return
  if (type === 'hint' && !findHintTiles().length) {
    state.propConfirm = null
    propToast('暂无可提示的字块')
    draw()
    return
  }

  const requestSeq = ++adRequestSeq
  state.propConfirm = null
  state.adPlaying = true
  state.adSimulated = false
  try { if (C.audio && C.audio.onHide) C.audio.onHide() } catch (e) {}
  draw()

  const finish = (ok) => {
    // 对局已重置时，旧广告结果不发奖，也不覆盖新局的广告状态。
    if (requestSeq !== adRequestSeq) {
      if (!state.adPlaying) {
        try { if (C.audio && C.audio.onShow) C.audio.onShow() } catch (e) {}
      }
      return
    }
    state.adPlaying = false
    state.adSimulated = false
    try { if (C.audio && C.audio.onShow) C.audio.onShow() } catch (e) {}
    if (state.screen !== 'play' || state.finished) { draw(); return }
    if (ok) executeProp(type)
    else { propToast('广告未完整播放，未获得道具'); draw() }
  }

  ad.showRewardedAd({
    onSimulate: () => {
      if (requestSeq !== adRequestSeq) return
      state.adSimulated = true
      propToast('广告模拟播放中…')
      draw()
    }
  }).then(finish).catch(() => finish(false))
}

function onTapTile(i) {
  if (state.finished || state.showGuide || state.atlasPopup || state.popup || state.inputLock || state.propConfirm || state.adPlaying) return
  if (state.mode === 'poem') return onTapPoemTile(i)
  const at = state.sel.indexOf(i)
  if (at >= 0) state.sel.splice(at, 1)
  else state.sel.push(i)
  const word = state.sel.map((j) => state.tiles[j].ch).join('')
  // 命中且不可延长时消除
  const canExtend = canExtendWord(word)
  // 提示型模式（历史/省区/专区）空格子数=提示答案字数，填满即消除，
  // 不因该词是更长词的前缀而卡住（如2字提示词可延长成3字词）
  const hintMode = state.mode === 'atlas' || state.mode === 'geo' || isZoneMode()
  const isTargetHead = (state.targetQueue || [])[0] === word
  if (isAcceptedWord(word) && (!canExtend || ((hintMode || isTargetHead) && state.sel.length >= baseSlotCount()))) {
    sfx('success')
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
    // 填满当前空格子仍未命中才判错：红闪+toast 说明并锁定约900ms，扣 1 秒后只清空已选，
    // 棋盘字块保持不变，玩家可继续在原棋盘找词（全模式统一，不再刷新棋盘）
    state.errors++
    state.timeLeft = Math.max(0, state.timeLeft - 1)
    const wrongWord = word
    wrongFeedback(wrongWord, () => {
      state.sel = []
      state.toast = ''
      if (state.finished) return
      if (state.timeLeft <= 0) {
        return state.mode === 'atlas' ? finishAtlasPlay(false) : state.mode === 'geo' ? finishGeo(false) : isZoneMode() ? finishZone(false)
          : state.mode === 'pk' ? finishPk(state.done > state.pkOpp)
          : state.mode==='daily' ? finishDaily(false) : finishLevel(false)
      }
    })
    return
  }
  sfx('click')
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
  if (win) sfx('win')
  state.finished = true
  clearInterval(state.timer)
  state.timer = null
  state.atlasPopup = null
  state.result = { win, stars: win ? (state.errors === 0 ? 3 : 2) : 0, used: Math.max(0, 120 - state.timeLeft) }
  submitScore('ATLAS', state.done * 100 + state.result.stars * 50, state.result.used)
  state.screen = 'result'
  draw()
}

// 成绩记录：本地存储一份（离线兜底），同时经云函数 submitScore 上报云开发排行榜。
const LOCAL_SCORE_KEY = 'localScores'
function readLocalScores() {
  try {
    const rows = wx.getStorageSync(LOCAL_SCORE_KEY)
    return Array.isArray(rows) ? rows : []
  } catch (e) { return [] }
}
function writeLocalScores(rows) { try { wx.setStorageSync(LOCAL_SCORE_KEY, rows) } catch (e) {} }
function submitScore(mode, score, timeSec) {
  const prof = state.userProfile || {}
  const rows = readLocalScores()
  rows.push({
    id: Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    nickname: prof.nickName || '汉字玩家', avatarUrl: prof.avatarUrl || '',
    score, timeSec, mode, createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '), mine: true
  })
  rows.sort((a, b) => (b.score || 0) - (a.score || 0) || (a.timeSec || 999) - (b.timeSec || 999))
  writeLocalScores(rows.slice(0, 50))
  // 云端上报（fire-and-forget）：失败静默，本地记录仍在，排行榜拉取失败时回退本地。
  try {
    if (state.cloudReady && wx.cloud && wx.cloud.callFunction) {
      const p = wx.cloud.callFunction({
        name: 'submitScore',
        data: { mode, score, timeSec, nickname: prof.nickName || prof.nickname || '汉字玩家', avatarUrl: prof.avatarUrl || '' }
      })
      if (p && p.catch) p.catch(() => {})
    }
  } catch (e) {}
}

function finishLevel(win) {
  if (state.finished) return
  if (win) sfx('win')
  state.finished = true
  clearInterval(state.timer)
  state.timer = null
  const lv = state.levels[state.levelIdx]
  const used = lv.timeLimitSec - state.timeLeft
  // 三星放宽：零失误或剩余时间>=55%均可三星；二星线由剩余40%降至30%
  const stars = win ? ((state.errors === 0 || state.timeLeft >= lv.timeLimitSec * 0.55) ? 3 : state.timeLeft >= lv.timeLimitSec * 0.3 ? 2 : 1) : 0
  state.result = { win, stars, used }
  state.screen = 'result'
  if (win) {
    const prev = state.progress.levelStars[lv.levelNo] || 0
    if (stars > prev) { state.progress.levelStars[lv.levelNo] = stars; state.progress.totalStars += stars - prev }
    state.progress.currentLevel = Math.max(state.progress.currentLevel || 1, Math.min(120, lv.levelNo + 1))
    saveProgress()
  }
  submitScore('SPRINT', state.done * 100 + stars * 50, used)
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

// 每日一题：日期种子选词，消3词 120秒（前10局3x3，其后4x4），不影响闯关进度；纯本地计算
function startDaily(){
  resetPlayState()
  state.mode='daily'; state.target=3; state.timeLeft=120; state.boardSize=nextBoardSize('daily')
  state.playWords=state.words; state.playWordSet=state.wordSet
  state.screen='play'
  let seed=0; for(const c of todayStr()) seed=(seed*31+c.charCodeAt(0))>>>0
  const rnd=()=>{ seed=(seed*1664525+1013904223)>>>0; return seed/4294967296 }
  const pool=[...new Set(state.words)].filter(w=>w.length>=2&&w.length<=4)
  const picks=[]; const used=new Set()
  while(picks.length<3 && used.size<pool.length){ const i=Math.floor(rnd()*pool.length); if(!used.has(i)){used.add(i);picks.push(pool[i])} }
  buildBoard(state.boardSize,picks)
  startTimer(()=>finishDaily(false))
  draw()
}
function finishDaily(win){
  if(state.finished) return
  if(win) sfx('win')
  state.finished=true; clearInterval(state.timer); state.timer=null
  const stars=win?((state.errors===0||state.timeLeft>=66)?3:state.timeLeft>=36?2:1):0 // 三星：零失误或剩余>=55%(66/120)；二星剩余>=30%
  state.result={win,stars,used:Math.max(0,120-state.timeLeft)}
  state.screen='result'
  if(win){ state.dailyDoneDate=todayStr(); try{wx.setStorageSync('dailyDoneDate',state.dailyDoneDate)}catch(e){} }
  submitScore('DAILY', state.done*100+stars*50, state.result.used)
  draw()
}


// ---------- 诗词：给上句拼下句，一局3联 / 150秒 ----------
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
  const rows = LOCAL_POEMS && LOCAL_POEMS.length ? LOCAL_POEMS : POEM_FALLBACK
  const usable = rows.filter((r) => r && r.upperLine && r.lowerLine &&
    (r.lowerLine.length === 5 || r.lowerLine.length === 7))
  const pool = usable.length >= 3 ? usable : POEM_FALLBACK
  resetPlayState()
  state.mode = 'poem'; state.target = 3; state.timeLeft = 150; state.boardSize = nextBoardSize('poem')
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
function curPoem() { return state.poemQueue[state.poemIdx] }
function buildPoemBoard() {
  const poem = curPoem(); if (!poem) return
  const size = state.boardSize || 4, total = size * size // 前10局3x3：9格放下句5/7字+干扰字，下句字齐全
  const cells = new Array(total).fill('')
  const positions = shuffle([...Array(total).keys()])
  poem.lowerLine.split('').forEach((ch, k) => { cells[positions[k]] = ch })
  // 干扰字：其他诗句与词库单字
  const poemRows = LOCAL_POEMS && LOCAL_POEMS.length ? LOCAL_POEMS : POEM_FALLBACK
  const disturb = shuffle(poemRows.map((r) => r.lowerLine).join('').split('')
    .concat(state.words.join('').split('')))
  let di = 0
  for (let i = 0; i < total; i++) if (!cells[i]) cells[i] = disturb[di++ % disturb.length]
  const margin = 20, gap = 8
  let top = TOP + 250 // 诗词棋盘下移，给目标条+倒计时胶囊留位
  const availH = H - top - 112
  const tileSize = Math.min((W - margin * 2 - gap * (size - 1)) / size,
    (availH - gap * (size - 1)) / size)
  if (size === 3) top += Math.max(0, (availH - (tileSize * size + gap * (size - 1))) / 2) // 3x3垂直居中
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
      sfx('success')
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
      state.timeLeft = Math.max(0, state.timeLeft - 1)
      const wrongWord = word
      // 红闪+toast 反馈约900ms（保留已选字展示），之后只清选择、不刷新棋盘（与全模式一致）
      wrongFeedback(wrongWord, () => {
        state.sel = []
        state.toast = ''
        if (state.timeLeft <= 0) return finishPoem(false)
      })
      return
    }
  }
  sfx('click')
  draw()
}
function finishPoem(win) {
  if (state.finished) return
  if (win) sfx('win')
  state.finished = true; clearInterval(state.timer); state.timer = null; state.popup = null
  state.result = { win, stars: win ? (state.errors === 0 ? 3 : 2) : 0, used: Math.max(0, 150 - state.timeLeft) }
  submitScore('POEM', state.done * 100 + state.result.stars * 50, state.result.used)
  state.screen = 'result'; draw()
}

// ---------- 省区特色：随机省份拼词，消3词 / 120秒 ----------
// 直接使用本地 geo.js 全量省份词库，无网络依赖。
let geoCache = null // 省份 -> {词: 类别}
function startGeo() {
  if (!geoCache) {
    const local = {}
    Object.keys(GEO).forEach((prov) => {
      local[prov] = {}
      Object.keys(GEO[prov]).forEach((cat) => GEO[prov][cat].forEach((w) => { local[prov][w] = cat }))
    })
    geoCache = local
  }
  const data = geoCache
  const provs = Object.keys(data).filter((p) => Object.keys(data[p]).length >= 4)
  const prov = provs[Math.floor(Math.random() * provs.length)]
  resetPlayState()
  state.mode = 'geo'; state.geoProv = prov; state.geoFound = []; state.geoHintCat = ''
  state.geoWordCat = Object.assign({}, data[prov])
  state.playWords = Object.keys(state.geoWordCat)
  state.playWordSet = new Set(state.playWords)
  state.target = 3; state.timeLeft = 120; state.boardSize = nextBoardSize('geo')
  state.screen = 'play'
  buildBoard(state.boardSize, pickGeoWords()); updateGeoHint()
  startTimer(() => finishGeo(false))
  draw()
}
// 通用专区引擎（省区特色/国粹/山河湖海/异兽神祇/本草武侠共用）：选词、提示、补位、弹卡、结算参数化
function isZoneMode() { return ['guocui', 'shanhe', 'shanhai', 'bencao'].includes(state.mode) }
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
  const foundWords = state.mode === 'geo'
    ? (state.geoFound || []).map((x) => x.word)
    : (state.zone ? state.zone.found : [])
  ensureSeededOnBoard(foundWords)
}
function hintFromSeeded(foundWords) {
  const found = new Set(foundWords)
  const seeded = (state.seededWords || []).filter((w) => !found.has(w) && wordOnBoard(w))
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
    title: '省区特色 · ' + state.geoProv, main: word, sub: state.geoProv + ' · ' + cat,
    body: '', foot: '已拼 ' + state.done + '/' + state.target + ' 词',
    btn: state.done >= state.target ? '点亮' + state.geoProv : '继续',
    onClose: () => { if (state.done >= state.target) return finishGeo(true); draw() }
  }
  draw()
}
function finishGeo(win) {
  if (state.finished) return
  if (win) sfx('win')
  state.finished = true; clearInterval(state.timer); state.timer = null; state.popup = null
  state.result = { win, stars: win ? (state.errors === 0 ? 3 : 2) : 0, used: Math.max(0, 120 - state.timeLeft) }
  submitScore('GEO', state.done * 100 + state.result.stars * 50, state.result.used)
  state.screen = 'result'; draw()
}

// ---------- 专区：国粹 / 山河湖海 / 异兽神祇 / 本草武侠（随机分区 -> 直接消） ----------
// 全部使用本地专区词库，无网络依赖。
const ZONE_DEFS = {
  guocui: { title: '国粹专区', data: GUOCUI, winText: '国粹达人', againLabel: '再来一局 · 随机分区' },
  shanhe: { title: '山河湖海', data: SHANHE, winText: '踏遍山河', againLabel: '再来一局 · 随机类别' },
  shanhai: { title: '异兽神祇', data: SHANHAI, winText: '山海传说', againLabel: '再来一局 · 随机分区' },
  bencao: { title: '本草武侠', data: BENCAO, winText: '侠骨仁心', againLabel: '再来一局 · 随机分区' }
}
function startZone(key) {
  const def = ZONE_DEFS[key]
  const data = def.data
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
  state.target = 3; state.timeLeft = 120; state.boardSize = nextBoardSize(key)
  state.screen = 'play'
  buildBoard(state.boardSize, pickZoneWords()); updateZoneHint()
  startTimer(() => finishZone(false))
  draw()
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
  if (win) sfx('win')
  state.finished = true; clearInterval(state.timer); state.timer = null; state.popup = null
  state.result = { win, stars: win ? (state.errors === 0 ? 3 : 2) : 0, used: Math.max(0, 120 - state.timeLeft) }
  submitScore(String(state.mode || 'zone').toUpperCase(), state.done * 100 + state.result.stars * 50, state.result.used)
  state.screen = 'result'; draw()
}

// ---------- PK对战：人机1v1同题竞速，先消5词 / 120秒 ----------
function startPk() {
  resetPlayState()
  state.mode = 'pk'; state.target = 5; state.timeLeft = 120; state.boardSize = nextBoardSize('pk')
  state.pkOpp = 0; state.pkDelta = 0
  try { state.pkScore = wx.getStorageSync('pkScore') || 0 } catch (e) { state.pkScore = 0 }
  state.playWords = state.words; state.playWordSet = state.wordSet
  state.screen = 'play'
  buildBoard(state.boardSize, state.playWords)
  startTimer(() => finishPk(state.done > state.pkOpp))
  schedulePkOpp()
  draw()
}
function schedulePkOpp() {
  clearTimeout(state.pkTimer)
  state.pkTimer = setTimeout(() => {
    if (state.finished || state.mode !== 'pk' || state.screen !== 'play') return
    if (!state.showGuide && !state.popup && !state.inputLock && !state.propConfirm && !state.adPlaying) {
      state.pkOpp++
      if (state.pkOpp >= state.target) return finishPk(false)
      draw()
    }
    schedulePkOpp()
  }, 3300 + Math.random() * 2700) // 对手速度较旧版放慢约25%（平均3.5秒/词→约4.65秒/词）
}
function finishPk(win) {
  if (state.finished) return
  if (win) sfx('win')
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

// ---------- 云端排行榜（云函数 getRank；失败/离线回退本地成绩） ----------
const RANK_TABS = [['ALL', '全部'], ['SPRINT', '闯关'], ['DAILY', '每日'], ['PK', 'PK']]
const rankAvatarCache = {}
function rankAvatar(url) {
  if (!url) return null
  if (rankAvatarCache[url]) return rankAvatarCache[url].img || null
  const entry = { img: null }
  rankAvatarCache[url] = entry
  try {
    if (wx.createImage) {
      const img = wx.createImage()
      img.onload = () => { entry.img = img; if (state.screen === 'rank') draw() }
      img.onerror = () => {}
      img.src = url
    }
  } catch (e) {}
  return null
}
function localRankRows(tabKey) {
  return readLocalScores()
    .filter((r) => tabKey === 'ALL' || r.mode === tabKey)
    .sort((a, b) => (b.score || 0) - (a.score || 0) || (a.timeSec || 999) - (b.timeSec || 999))
    .map((r) => Object.assign({}, r, { mine: true }))
}
function loadRank(tab) {
  state.screen = 'rank'
  if (tab) state.rankTab = tab
  const tabKey = state.rankTab
  state.rankScroll = 0
  state.rankOffline = false
  if (!(state.cloudReady && wx.cloud && wx.cloud.callFunction)) {
    state.rankRows = localRankRows(tabKey)
    state.rankLoading = false
    state.rankOffline = true // 云开发不可用：展示本地成绩并提示
    draw()
    return
  }
  state.rankLoading = true
  state.rankRows = []
  draw()
  let settled = false
  const fail = () => {
    if (settled || state.rankTab !== tabKey || state.screen !== 'rank') return
    settled = true
    state.rankRows = localRankRows(tabKey)
    state.rankLoading = false
    state.rankOffline = true
    draw()
  }
  try {
    const p = wx.cloud.callFunction({ name: 'getRank', data: { mode: tabKey } })
    if (p && p.then) {
      p.then((res) => {
        if (settled || state.rankTab !== tabKey || state.screen !== 'rank') return
        const list = res && res.result && Array.isArray(res.result.list) ? res.result.list : null
        if (!list) return fail()
        settled = true
        state.rankRows = list
        state.rankLoading = false
        state.rankOffline = false
        draw()
      }).catch(fail)
    } else fail()
  } catch (e) { fail() }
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
  return { CHAPTERS, CHAPTER_ZONES, defaultLevels, openGuide, closeGuide, maybeShowGuide, startLevel, startRandomAtlasPlay, closeAtlasPopup, slotCount, PROP_DEFS, useProp, grantPropByAd, onTapTile, rankOf, loadProgress, todayStr, startDaily, startPoem, curPoem, startGeo, isZoneMode, startZone, startPk, RANK_TABS, rankAvatar, loadRank, isMyRankRow, RARITY_COLORS }
}
