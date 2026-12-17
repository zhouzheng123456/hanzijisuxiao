// 音频管理器：背景音乐（循环）+ 点选/错误/成功/过关音效（池化防截断）
// 素材为程序化合成的国风五声音阶音频（assets/*.mp3），无版权问题。
// 静音开关状态存本地 storage；切后台暂停 BGM、回前台恢复；
// 首次触摸后才启动 BGM（避开自动播放限制）；音频缺失/接口异常时静默降级不报错。
//
// 体验版无声修复（2026-12-17）：
// - 旧版在音频未 canplay 时直接 play()，真机上会被静默吞掉，且 bgmPlaying
//   被乐观置 true，之后每次触摸都不再重试，导致整局无声。
// - 现改为意图驱动：bgmWantPlay 记录「想播」，onCanplay 后自动 play；
//   bgmPlaying 只由 onPlay 事件置位；onError 时清状态并在下次触摸重试。
// - 音效首次 play 同样可能未就绪：unlock 时预热各音效首个实例，
//   playSfx 未就绪时挂 pending，onCanplay 后补播。
// - obeyMuteSwitch=false 必须在设置 src 之前赋值，否则 iOS 静音键下无声。
// - 调试：storage 里 debugAudio=1 时，音频错误弹 toast 显示 errMsg。
const FILES = {
  bgm: 'assets/bgm.mp3',
  click: 'assets/click.mp3',
  error: 'assets/error.mp3',
  success: 'assets/success.mp3',
  win: 'assets/win.mp3'
}
const VOLUMES = { bgm: 0.5, click: 0.7, error: 0.8, success: 0.9, win: 0.9 }
const POOL_SIZE = 3 // 每种音效轮换实例数，快速连点不互相截断

let enabled = true
let debugAudio = false
try {
  const v = wx.getStorageSync('audioEnabled')
  if (v === false || v === '0') enabled = false
  const d = wx.getStorageSync('debugAudio')
  if (d === true || d === 1 || d === '1') debugAudio = true
} catch (e) {}

function debugToast(msg) {
  if (!debugAudio) return
  try { wx.showToast({ title: String(msg).slice(0, 40), icon: 'none', duration: 2500 }) } catch (e) {}
}

let unlocked = false   // 是否已有用户触摸（可启动 BGM）
let bgmCtx = null
let bgmCanplay = false // BGM 是否已就绪可播
let bgmWantPlay = false // 意图：当前希望 BGM 在播（enabled && unlocked && 前台）
let bgmPlaying = false // 事实：只由 onPlay/onPause/onStop/onError 事件维护
let bgmRetry = 0       // onError 后重建实例的重试计数，防死循环
const pools = {}       // name -> {ctxs: [], idx: 0, broken: bool}

function createCtx(src, volume, loop) {
  const ctx = wx.createInnerAudioContext()
  // obeyMuteSwitch 必须在 src 之前设置，之后改在 iOS 上不生效（静音键无声）
  try { ctx.obeyMuteSwitch = false } catch (e) {}
  ctx.volume = volume
  ctx.loop = !!loop
  ctx.src = src
  return ctx
}

function tryPlayBgm() {
  if (!bgmCtx || !bgmWantPlay || bgmPlaying) return
  if (!bgmCanplay) return // 等 onCanplay 回调自动补播
  try { bgmCtx.play() } catch (e) { debugToast('bgm play: ' + (e && e.message || e)) }
  // 不乐观置 bgmPlaying：等 onPlay 事件确认；若 play 被吞，下次触摸 unlock 还会重试
}

function ensureBgm() {
  if (bgmCtx) return bgmCtx
  try {
    bgmCanplay = false
    bgmCtx = createCtx(FILES.bgm, VOLUMES.bgm, true)
    if (bgmCtx.onCanplay) bgmCtx.onCanplay(() => { bgmCanplay = true; tryPlayBgm() })
    if (bgmCtx.onPlay) bgmCtx.onPlay(() => { bgmPlaying = true; bgmRetry = 0 })
    if (bgmCtx.onPause) bgmCtx.onPause(() => { bgmPlaying = false })
    if (bgmCtx.onStop) bgmCtx.onStop(() => { bgmPlaying = false })
    if (bgmCtx.onError) bgmCtx.onError((err) => {
      bgmPlaying = false
      bgmCanplay = false
      debugToast('bgm error: ' + ((err && (err.errMsg || err.errCode)) || 'unknown'))
      // 销毁坏实例，下次触摸/回前台时重建重试（最多连续重建 3 次防死循环，
      // 成功 onPlay 后计数清零；触摸 unlock 也会重置计数，给手动重试机会）
      try { bgmCtx.destroy() } catch (e) {}
      bgmCtx = null
      if (bgmWantPlay && bgmRetry < 3) {
        bgmRetry++
        setTimeout(() => { if (bgmWantPlay) { ensureBgm(); tryPlayBgm() } }, 600)
      }
    })
  } catch (e) { bgmCtx = null; debugToast('bgm create: ' + (e && e.message || e)) }
  return bgmCtx
}

function startBgm() {
  if (!enabled || !unlocked) return
  bgmWantPlay = true
  ensureBgm()
  tryPlayBgm()
}

function pauseBgm() {
  bgmWantPlay = false
  if (!bgmCtx) { bgmPlaying = false; return }
  try { bgmCtx.pause() } catch (e) {}
  bgmPlaying = false
}

// ---------- 音效 ----------
function getPool(name) {
  let pool = pools[name]
  if (!pool) pool = pools[name] = { ctxs: [], idx: 0, broken: false }
  return pool
}

function createSfxCtx(pool, name, slot) {
  const ctx = createCtx(FILES[name], VOLUMES[name] || 0.8, false)
  ctx._canplay = false
  ctx._pending = false
  if (ctx.onCanplay) ctx.onCanplay(() => {
    ctx._canplay = true
    if (ctx._pending) { ctx._pending = false; try { ctx.seek(0); ctx.play() } catch (e) {} }
  })
  if (ctx.onError) ctx.onError((err) => {
    pool.broken = true
    debugToast(name + ' error: ' + ((err && (err.errMsg || err.errCode)) || 'unknown'))
  })
  pool.ctxs[slot] = ctx
  return ctx
}

// unlock 时预热：提前创建各音效首个实例并加载，首次点选就能出声
function warmSfx() {
  ;['click', 'error', 'success', 'win'].forEach((name) => {
    try {
      const pool = getPool(name)
      if (!pool.broken && !pool.ctxs[0]) createSfxCtx(pool, name, 0)
    } catch (e) {}
  })
}

function playSfx(name) {
  if (!enabled || !FILES[name] || name === 'bgm') return
  try {
    const pool = getPool(name)
    if (pool.broken) return
    const slot = pool.idx % POOL_SIZE
    pool.idx++
    let ctx = pool.ctxs[slot]
    if (!ctx) ctx = createSfxCtx(pool, name, slot)
    if (!ctx._canplay) { ctx._pending = true; return } // 就绪后 onCanplay 补播
    try { ctx.stop() } catch (e) {}
    ctx.seek(0)
    ctx.play()
  } catch (e) { debugToast(name + ' play: ' + (e && e.message || e)) }
}

module.exports = {
  isEnabled() { return enabled },
  // 每次触摸调用：首次解锁启动 BGM；之后若 BGM 没在播（被吞/报错/被系统暂停）
  // 也重试，确保体验版/真机上点几下一定能出声
  unlock() {
    const first = !unlocked
    unlocked = true
    if (first) warmSfx()
    if (enabled && !bgmPlaying) { bgmRetry = 0; startBgm() }
  },
  click() { playSfx('click') },
  error() { playSfx('error') },
  success() { playSfx('success') },
  win() { playSfx('win') },
  // 音乐开关：返回切换后的状态
  toggle() {
    enabled = !enabled
    try { wx.setStorageSync('audioEnabled', enabled) } catch (e) {}
    if (enabled) { unlocked = true; warmSfx(); bgmRetry = 0; startBgm() } else pauseBgm()
    return enabled
  },
  onHide() { pauseBgm() },
  onShow() { if (enabled && unlocked) startBgm() }
}
