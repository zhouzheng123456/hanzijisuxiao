// 音频管理器：背景音乐（循环）+ 点选/错误/成功/过关音效（池化防截断）
// 素材为程序化合成的国风五声音阶音频（assets/*.mp3），无版权问题。
// 静音开关状态存本地 storage；切后台暂停 BGM、回前台恢复；
// 首次触摸后才启动 BGM（避开自动播放限制）；音频缺失/接口异常时静默降级不报错。
const FILES = {
  bgm: 'assets/bgm.mp3',
  click: 'assets/click.mp3',
  error: 'assets/error.mp3',
  success: 'assets/success.mp3',
  win: 'assets/win.mp3'
}
const VOLUMES = { bgm: 0.35, click: 0.7, error: 0.8, success: 0.9, win: 0.9 }
const POOL_SIZE = 3 // 每种音效轮换实例数，快速连点不互相截断

let enabled = true
try {
  const v = wx.getStorageSync('audioEnabled')
  if (v === false || v === '0') enabled = false
} catch (e) {}

let unlocked = false   // 是否已有用户触摸（可启动 BGM）
let bgmCtx = null
let bgmPlaying = false
const pools = {}       // name -> {ctxs: [], idx: 0, broken: bool}

function createCtx(src, volume, loop) {
  const ctx = wx.createInnerAudioContext()
  ctx.src = src
  ctx.volume = volume
  ctx.loop = !!loop
  try { ctx.obeyMuteSwitch = false } catch (e) {}
  return ctx
}

function ensureBgm() {
  if (bgmCtx) return bgmCtx
  try {
    bgmCtx = createCtx(FILES.bgm, VOLUMES.bgm, true)
    if (bgmCtx.onError) bgmCtx.onError(() => { bgmPlaying = false })
  } catch (e) { bgmCtx = null }
  return bgmCtx
}

function startBgm() {
  if (!enabled || !unlocked || bgmPlaying) return
  const ctx = ensureBgm()
  if (!ctx) return
  try { ctx.play(); bgmPlaying = true } catch (e) { bgmPlaying = false }
}

function pauseBgm() {
  if (!bgmCtx || !bgmPlaying) return
  try { bgmCtx.pause() } catch (e) {}
  bgmPlaying = false
}

function playSfx(name) {
  if (!enabled || !FILES[name] || name === 'bgm') return
  try {
    let pool = pools[name]
    if (!pool) pool = pools[name] = { ctxs: [], idx: 0, broken: false }
    if (pool.broken) return
    let ctx = pool.ctxs[pool.idx % POOL_SIZE]
    if (!ctx) {
      ctx = createCtx(FILES[name], VOLUMES[name] || 0.8, false)
      if (ctx.onError) ctx.onError(() => { pool.broken = true })
      pool.ctxs[pool.idx % POOL_SIZE] = ctx
    }
    pool.idx++
    try { ctx.stop() } catch (e) {}
    ctx.seek(0)
    ctx.play()
  } catch (e) { /* 静默降级 */ }
}

module.exports = {
  isEnabled() { return enabled },
  // 首次触摸调用：解锁并启动 BGM
  unlock() {
    if (unlocked) { startBgm(); return }
    unlocked = true
    startBgm()
  },
  click() { playSfx('click') },
  error() { playSfx('error') },
  success() { playSfx('success') },
  win() { playSfx('win') },
  // 音乐开关：返回切换后的状态
  toggle() {
    enabled = !enabled
    try { wx.setStorageSync('audioEnabled', enabled) } catch (e) {}
    if (enabled) { unlocked = true; startBgm() } else pauseBgm()
    return enabled
  },
  onHide() { pauseBgm() },
  onShow() { startBgm() }
}
