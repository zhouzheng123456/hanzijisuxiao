// 玩法屏：模式标题、答题槽、汉字棋盘、PK 进度与道具栏。
module.exports = function (C) {
  const { roundRect, text, textB, serifB, fitText, purpleGrad, card, button, icon } = C
  const { ctx, state, W, H, TOP, COLORS, buttons, PROP_DEFS } = C
  const draw = (...a) => C.draw(...a)
  const curPoem = (...a) => C.curPoem(...a)
  const isZoneMode = (...a) => C.isZoneMode(...a)
  const slotCount = (...a) => C.slotCount(...a)
  const useProp = (...a) => C.useProp(...a)
  const grantPropByAd = (...a) => C.grantPropByAd(...a)
  const drawUnlockPopup = (...a) => C.drawUnlockPopup(...a)
  const drawCardPopup = (...a) => C.drawCardPopup(...a)

  // 本局目标文案（目标条用）：消几个什么，一眼看清
  function goalLabel() {
    if (state.mode === 'level') return '消' + state.target + '个成语'
    if (state.mode === 'daily') return '消' + state.target + '个词语'
    if (state.mode === 'atlas') return '拼' + state.target + '位人物'
    if (state.mode === 'poem') return '拼' + state.target + '联对句'
    if (state.mode === 'geo') return '消' + state.target + '个省区词'
    if (state.mode === 'pk') return '先消' + state.target + '词获胜'
    return '消' + state.target + '个词'
  }
  // 目标条：空格子上方，目标 + 已消进度条
  function goalPill(cy) {
    const w = Math.min(W - 56, 308), h = 32, x = (W - w) / 2, y = cy - h / 2
    ctx.save(); ctx.shadowColor = 'rgba(69,52,112,0.14)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 4
    ctx.fillStyle = state.mode === 'pk' ? 'rgba(255,255,255,0.94)' : 'rgba(255,255,255,0.92)'
    roundRect(x, y, w, h, h / 2); ctx.fill(); ctx.restore()
    textB('目标：' + goalLabel() + ' · 已消 ' + state.done + '/' + state.target,
      W / 2, cy - 5, 12.5, COLORS.navy)
    const bw = w - 36, bx = x + 18, by = cy + 8
    ctx.fillStyle = '#E9E2F4'; roundRect(bx, by, bw, 5, 2.5); ctx.fill()
    const ratio = state.target ? Math.min(1, state.done / state.target) : 0
    if (ratio > 0) {
      ctx.fillStyle = purpleGrad(bx, by, bw)
      roundRect(bx, by, Math.max(5, bw * ratio), 5, 2.5); ctx.fill()
    }
  }
  function totalTime() {
    if (state.mode === 'level') {
      const lv = state.levels[state.levelIdx]
      return lv ? lv.timeLimitSec : 120
    }
    return state.mode === 'poem' ? 150 : 120 // 诗词150秒，其余模式120秒（PK亦120）
  }
  // 大号倒计时胶囊 + 剩余时间进度条；最后 10 秒变红闪烁 + 心跳缩放
  function countdownCapsule(cy) {
    const urgent = state.timeLeft <= 10
    const scale = urgent ? 1 + 0.055 * Math.sin(Date.now() / 95) : 1
    const w = 172 * scale, h = 38 * scale, x = (W - w) / 2, y = cy - h / 2
    const blink = Math.floor(Date.now() / 280) % 2 === 0
    ctx.save()
    ctx.shadowColor = urgent ? 'rgba(230,83,83,0.45)' : 'rgba(69,52,112,0.16)'
    ctx.shadowBlur = urgent ? 18 : 12; ctx.shadowOffsetY = 5
    ctx.fillStyle = urgent ? (blink ? '#E65353' : '#C93A3A') : 'rgba(255,255,255,0.95)'
    roundRect(x, y, w, h, h / 2); ctx.fill(); ctx.restore()
    const fg = urgent ? '#FFFFFF' : COLORS.navy
    icon('clock', W / 2 - 56 * scale, cy, 19 * scale, urgent ? '#FFFFFF' : '#D58B2A')
    textB('剩余 ' + state.timeLeft + ' 秒', W / 2 + 12 * scale, cy + 0.5, 18 * scale, fg)
    // 剩余时间进度条
    const bw = Math.min(W - 96, 262), bx = (W - bw) / 2, by = cy + 26
    ctx.fillStyle = state.mode === 'pk' ? 'rgba(255,255,255,0.22)' : 'rgba(141,116,177,0.22)'
    roundRect(bx, by, bw, 6, 3); ctx.fill()
    const ratio = Math.max(0, Math.min(1, state.timeLeft / totalTime()))
    if (ratio > 0) {
      ctx.fillStyle = urgent ? '#E65353' : ratio < 0.3 ? '#F5A623' : '#28A987'
      roundRect(bx, by, Math.max(6, bw * ratio), 6, 3); ctx.fill()
    }
  }
  // 提示/反馈行：浅金胶囊底 + 粗体，醒目但不抢棋盘
  function hintPill(cy, txt, color) {
    if (!txt) return
    const shown = fitText(txt, W - 84, 12.5)
    ctx.font = '600 12.5px ' + (C.THEME ? C.THEME.fontSans : 'sans-serif')
    const tw = Math.min(W - 40, ctx.measureText(shown).width + 36)
    const x = (W - tw) / 2
    ctx.fillStyle = state.mode === 'pk' ? 'rgba(255,214,101,0.18)' : 'rgba(255,240,210,0.92)'
    roundRect(x, cy - 12, tw, 24, 12); ctx.fill()
    textB(shown, W / 2, cy + 0.5, 12.5, color)
  }

  function header() {
    if (state.mode === 'pk') {
      icon('swords', W / 2 - 52, TOP + 14, 21, '#FFFFFF')
      textB('PK 对战', W / 2 + 8, TOP + 14, 20, '#FFFFFF')
      text('与文曲星同题竞速', W / 2, TOP + 40, 10.5, 'rgba(255,255,255,0.68)')
      const bx = 70, barW = W - 142
      const bar = (y, label, n, c1, c2) => {
        text(label, 28, y + 7, 11, '#F4F0FF', 'left')
        ctx.fillStyle = 'rgba(255,255,255,0.15)'; roundRect(bx, y, barW, 14, 7); ctx.fill()
        if (n > 0) {
          const g = ctx.createLinearGradient(bx, y, bx + barW, y)
          g.addColorStop(0, c1); g.addColorStop(1, c2)
          ctx.fillStyle = g; roundRect(bx, y, Math.max(14, barW * n / state.target), 14, 7); ctx.fill()
        }
        textB(n + '/' + state.target, W - 26, y + 7, 10.5, '#E4DFFA', 'right')
      }
      bar(TOP + 84, '我方', state.done, '#42C8F5', '#4B7BEC')
      bar(TOP + 110, '文曲星', state.pkOpp, '#B45CF4', '#7C5CE7')
      countdownCapsule(TOP + 158)
      return
    }
    // 模式标题缩小约 30%（22→15.5），与副标题/目标条层级协调
    let title = '汉字 · 极速', sub = ''
    if (state.mode === 'daily') {
      title = '每日一题'; sub = '今日挑战 · 拼字成词'
    } else if (state.mode === 'atlas') {
      title = '历史人物'; sub = state.atlasPlayDynasty
    } else if (state.mode === 'poem') {
      const poem = curPoem() || {}
      title = '诗词集赋'; sub = '给上句 · 拼下句'
      textB(title, W / 2, TOP + 11, 15.5, COLORS.navy)
      text(sub, W / 2, TOP + 30, 10.5, COLORS.sub)
      serifB(poem.upperLine || '', W / 2, TOP + 56, 22, COLORS.ink)
      text((poem.dynasty || '') + ' · ' + (poem.author || ''), W / 2, TOP + 76, 10.5, COLORS.sub)
      goalPill(TOP + 97)
      return
    } else if (state.mode === 'geo') {
      title = '省区特色'; sub = state.geoProv
    } else if (isZoneMode()) {
      title = state.zone.title; sub = state.zone.section
    } else {
      const lv = state.levels[state.levelIdx]
      sub = lv.chapter + '篇 · 第' + lv.levelNo + '关'
    }
    textB(title, W / 2, TOP + 11, 15.5, COLORS.navy)
    text(sub, W / 2, TOP + 32, 10.5, state.mode === 'guocui' ? COLORS.red : COLORS.sub)
    goalPill(TOP + 58)
  }

  function answerSlots() {
    const slots = slotCount()
    const slotY = TOP + (state.mode === 'poem' ? 116 : state.mode === 'pk' ? 194 : 84)
    const gap = 7
    const slot = Math.min(52, (W - 44 - gap * (slots - 1)) / slots)
    const sx = (W - slot * slots - gap * (slots - 1)) / 2
    const shake = state.wrongFlash ? (Math.floor(Date.now() / 75) % 2 ? 3 : -3) : 0
    for (let i = 0; i < slots; i++) {
      const x = sx + i * (slot + gap) + shake
      ctx.save(); ctx.shadowColor = state.mode === 'pk' ? 'rgba(4,5,35,0.22)' : 'rgba(69,52,112,0.09)'; ctx.shadowBlur = 13; ctx.shadowOffsetY = 5
      ctx.fillStyle = state.wrongFlash ? '#FFE8E8' : '#FFFDF8'
      roundRect(x, slotY, slot, slot, 14); ctx.fill(); ctx.restore()
      ctx.strokeStyle = state.wrongFlash ? '#E65353' : state.mode === 'pk' ? 'rgba(205,196,255,0.60)' : 'rgba(141,116,177,0.48)'
      ctx.lineWidth = state.wrongFlash ? 2 : 1.2
      if (!state.wrongFlash) ctx.setLineDash([4, 4])
      roundRect(x, slotY, slot, slot, 14); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1
      const t = state.sel[i] != null ? state.tiles[state.sel[i]] : null
      if (t) serifB(t.ch, x + slot / 2, slotY + slot / 2 + 1, Math.min(28, slot * 0.56), state.mode === 'pk' ? '#6D55D8' : COLORS.purple)
    }
  }

  function statusLine() {
    if (state.mode === 'pk') {
      const head = (state.targetQueue || [])[0]
      const txt = state.toast || ('目标：先消' + state.target + '词 · 已消 ' + state.done + '/' + state.target +
        ' · 拼' + (head ? (head.length === 4 ? '成语' : head.length + '字词') : '词语'))
      hintPill(TOP + 266, txt, state.toastRed ? '#FF9A9A' : '#FFD665')
      return
    }
    if (state.mode === 'poem') {
      countdownCapsule(TOP + 188)
      hintPill(TOP + 232, state.toast || '点字块拼出下句', state.toastRed ? COLORS.red : '#9B7A3D')
      return
    }
    countdownCapsule(TOP + 162)
    let hint = ''
    if (state.mode === 'atlas' && state.atlasHint) hint = '典故提示：' + state.atlasHint.keyword
    else if (state.mode === 'geo' && state.geoHintCat) hint = '提示：拼一个' + state.geoHintCat + '词'
    else if (isZoneMode() && state.zone.hintWord) hint = '提示：' + state.zone.section + ' · ' + state.zone.hintWord.length + '字词'
    else {
      const head = (state.targetQueue || [])[0]
      if (head) hint = '当前拼：' + (head.length === 4 ? '四字成语' : head.length + '字词')
    }
    hintPill(TOP + 212, state.toast || hint,
      state.toastRed ? COLORS.red : state.mode === 'geo' ? '#2F7A63' : '#A8741A')
  }

  function tiles() {
    state.tiles.forEach((t, ti) => {
      if (t.gone) return
      const selected = state.sel.includes(ti)
      const hinted = (state.hintTiles || []).includes(ti)
      const blinkOn = Math.floor(Date.now() / 160) % 2 === 0
      const tr = Math.min(19, t.size * 0.28)
      ctx.save()
      ctx.shadowColor = selected ? 'rgba(101,88,245,0.35)' : state.mode === 'pk' ? 'rgba(5,6,38,0.26)' : 'rgba(83,63,91,0.13)'
      ctx.shadowBlur = selected ? 20 : 14
      ctx.shadowOffsetY = 6
      const tg = ctx.createLinearGradient(t.x, t.y, t.x, t.y + t.size)
      if (selected) { tg.addColorStop(0, '#8572FA'); tg.addColorStop(1, '#6558E9') }
      else if (hinted && blinkOn) { tg.addColorStop(0, '#FFF5CE'); tg.addColorStop(1, '#FFE3A1') }
      else { tg.addColorStop(0, '#FFFEF9'); tg.addColorStop(1, '#FFF4E2') }
      ctx.fillStyle = tg; roundRect(t.x, t.y, t.size, t.size, tr); ctx.fill(); ctx.restore()
      ctx.strokeStyle = selected ? 'rgba(255,255,255,0.55)' : hinted ? '#E9A23B' : 'rgba(255,255,255,0.82)'
      ctx.lineWidth = selected || hinted ? 1.6 : 1
      roundRect(t.x + 0.5, t.y + 0.5, t.size - 1, t.size - 1, tr); ctx.stroke(); ctx.lineWidth = 1
      if (!selected) {
        ctx.fillStyle = 'rgba(255,255,255,0.48)'
        roundRect(t.x + 5, t.y + 4, t.size - 10, Math.max(5, t.size * 0.10), tr / 2); ctx.fill()
      }
      // 字号随字块放大：3x3 大字块（>90px）字号上限放宽到 48，其余保持 34 不变
      serifB(t.ch, t.x + t.size / 2, t.y + t.size / 2 + 1, Math.min(t.size > 90 ? 48 : 34, t.size * 0.52), selected ? '#FFFFFF' : '#29263F')
    })
  }

  function controls() {
    const by = H - 112
    buttons.push({ ...button('‹ 返回', 16, by, 78, 46, false), action: () => {
      clearInterval(state.timer); state.timer = null; state.atlasPopup = null; state.popup = null
      clearTimeout(state.pkTimer); state.pkTimer = null
      state.propConfirm = null; state.adPlaying = false; state.adSimulated = false
      state.screen = 'home'; draw()
    } })
    const propGap = 7, propW = (W - 124 - propGap * 2) / 3, propH = 58
    const propX0 = 108
    PROP_DEFS.forEach((def, i) => {
      const x = propX0 + i * (propW + propGap), y = H - 119
      const free = state.props[def.type] > 0
      const pc = state.mode === 'pk' && def.type === 'time' ? '#E65353' : def.color
      ctx.save(); ctx.shadowColor = 'rgba(39,28,75,0.24)'; ctx.shadowBlur = 15; ctx.shadowOffsetY = 6
      ctx.fillStyle = pc; roundRect(x, y, propW, propH, 17); ctx.fill(); ctx.restore()
      const hg = ctx.createLinearGradient(x, y, x, y + propH)
      hg.addColorStop(0, 'rgba(255,255,255,0.24)'); hg.addColorStop(0.55, 'rgba(255,255,255,0)'); hg.addColorStop(1, 'rgba(0,0,0,0.08)')
      ctx.fillStyle = hg; roundRect(x, y, propW, propH, 17); ctx.fill()
      icon({ hint: 'bulb', shuffle: 'shuffle', time: 'hourglass' }[def.type], x + propW / 2, y + 19, 19, '#FFFFFF')
      textB(def.label, x + propW / 2, y + 43, 12, '#FFFFFF')
      const badge = free ? '免费' + state.props[def.type] : '看视频', bw = 38, bx = x + propW - bw + 5, by2 = y - 8
      ctx.fillStyle = free ? '#E65353' : '#656273'; roundRect(bx, by2, bw, 17, 8.5); ctx.fill()
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.2; roundRect(bx, by2, bw, 17, 8.5); ctx.stroke(); ctx.lineWidth = 1
      text(badge, bx + bw / 2, by2 + 9, 9, '#FFFFFF')
      buttons.push({ x, y: y - 8, w: propW, h: propH + 8, action: () => useProp(def.type) })
    })
  }

  function overlays() {
    if (state.propConfirm) {
      const def = PROP_DEFS.find((d) => d.type === state.propConfirm.type)
      ctx.fillStyle = 'rgba(24,21,52,0.56)'; ctx.fillRect(0, 0, W, H)
      const bw = W - 64, bh = 224, bx = 32, by = (H - bh) / 2
      card(bx, by, bw, bh, 24)
      ctx.fillStyle = def.color; ctx.beginPath(); ctx.arc(W / 2, by + 42, 22, 0, Math.PI * 2); ctx.fill()
      icon({ hint: 'bulb', shuffle: 'shuffle', time: 'hourglass' }[def.type], W / 2, by + 42, 22, '#FFFFFF')
      textB('「' + def.label + '」免费次数已用完', W / 2, by + 86, 15, COLORS.navy)
      text('观看激励视频可再获得一次', W / 2, by + 116, 12, COLORS.sub)
      buttons.push({ ...button('观看视频', bx + 20, by + bh - 66, (bw - 50) / 2, 46, true), action: () => grantPropByAd(def.type) })
      buttons.push({ ...button('取消', bx + bw / 2 + 5, by + bh - 66, (bw - 50) / 2, 46, false), action: () => { state.propConfirm = null; draw() } })
    }
    if (state.adPlaying) {
      ctx.fillStyle = 'rgba(24,21,52,0.60)'; ctx.fillRect(0, 0, W, H)
      text(state.adSimulated ? '广告模拟播放中…' : '广告播放中…', W / 2, H / 2, 16, '#FFFFFF')
    }
    if (state.atlasPopup) drawUnlockPopup(state.atlasPopup)
    if (state.popup) drawCardPopup(state.popup)
    if (state.showGuide && C.drawGuideOverlay) C.drawGuideOverlay()
  }

  function drawPlay() {
    header()
    answerSlots()
    statusLine()
    tiles()
    controls()
    overlays()
  }
  return { drawPlay }
}
