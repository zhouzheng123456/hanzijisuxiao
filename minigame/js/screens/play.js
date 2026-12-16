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

  function header() {
    if (state.mode === 'pk') {
      icon('swords', W / 2 - 57, TOP + 14, 23, '#FFFFFF')
      textB('PK 对战', W / 2 + 10, TOP + 14, 23, '#FFFFFF')
      text('与好友或全网玩家一决高下', W / 2, TOP + 42, 10.5, 'rgba(255,255,255,0.68)')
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
      bar(TOP + 86, '我方', state.done, '#42C8F5', '#4B7BEC')
      bar(TOP + 112, '文曲星', state.pkOpp, '#B45CF4', '#7C5CE7')
      icon('spark', W / 2 - 72, TOP + 158, 13, '#FFD665')
      text('平均功力：' + state.timeLeft + 's', W / 2 + 7, TOP + 158, 12, '#FFD665')
      return
    }
    let title = '汉字 · 极速', sub = ''
    if (state.mode === 'daily') {
      title = '每日一题'; sub = '已消 ' + state.done + '/' + state.target + ' 词'
    } else if (state.mode === 'atlas') {
      title = '历史人物'; sub = state.atlasPlayDynasty + ' · 已拼 ' + state.done + '/' + state.target + ' 人'
    } else if (state.mode === 'poem') {
      const poem = curPoem() || {}
      title = '诗 词'; sub = '第 ' + (state.poemIdx + 1) + '/' + state.target + ' 联'
      textB(title, W / 2, TOP + 14, 22, COLORS.navy)
      text(sub, W / 2, TOP + 40, 10.5, COLORS.sub)
      serifB(poem.upperLine || '', W / 2, TOP + 73, 23, COLORS.ink)
      text((poem.dynasty || '') + ' · ' + (poem.author || ''), W / 2, TOP + 99, 10.5, COLORS.sub)
      return
    } else if (state.mode === 'geo') {
      title = '神 州 大 地'; sub = state.geoProv + ' · 已拼 ' + state.done + '/' + state.target + ' 词'
    } else if (isZoneMode()) {
      title = state.zone.title; sub = state.zone.section + ' · 已拼 ' + state.done + '/' + state.target + ' 词'
    } else {
      const lv = state.levels[state.levelIdx]
      sub = '已有 ' + state.done + '/' + state.target + ' 关卡 · ' + lv.chapter + '第' + lv.levelNo + '关'
    }
    textB(title, W / 2, TOP + 14, 22, COLORS.navy)
    text(sub, W / 2, TOP + 42, 10.5, state.mode === 'guocui' ? COLORS.red : COLORS.sub)
  }

  function answerSlots() {
    const slots = slotCount()
    const slotY = TOP + (state.mode === 'poem' ? 122 : state.mode === 'pk' ? 194 : 97)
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
      icon('crown', W / 2 - 48, TOP + 266, 12, '#FFD665')
      text('目标：' + (head ? (head.length === 4 ? '成语' : head.length + '字词') : '拼字成词'), W / 2 + 10, TOP + 266, 11.5, '#FFD665')
    } else if (state.mode === 'poem') {
      icon('clock', W / 2 - 48, TOP + 190, 12, '#D58B2A')
      text('HIS：' + state.timeLeft + '秒', W / 2 + 8, TOP + 190, 12, '#C77B20')
      text('拼出下句', W / 2, TOP + 211, 10.5, '#9B7A3D')
    } else {
      icon('clock', W / 2 - 48, TOP + 174, 12, '#D58B2A')
      text('HIS：' + state.timeLeft + '秒', W / 2 + 8, TOP + 174, 12, '#C77B20')
      let hint = ''
      if (state.mode === 'atlas' && state.atlasHint) hint = '典故提示：' + state.atlasHint.keyword
      else if (state.mode === 'geo' && state.geoHintCat) hint = '提示：' + state.geoHintCat
      else if (isZoneMode() && state.zone.hintWord) hint = '提示：' + state.zone.section + ' · ' + state.zone.hintWord.length + '字词'
      else {
        const head = (state.targetQueue || [])[0]
        if (head) hint = '目标：' + (head.length === 4 ? '成语' : head.length + '字词')
      }
      if (hint && !state.toast) text(fitText(hint, W - 60, 10.5), W / 2, TOP + 198, 10.5, state.mode === 'geo' ? '#39866F' : '#B4822D')
    }
    if (state.toast) text(fitText(state.toast, W - 40, 11.5), W / 2, TOP + (state.mode === 'pk' ? 266 : state.mode === 'poem' ? 230 : 198), 11.5, state.toastRed ? COLORS.red : state.mode === 'pk' ? '#FFD665' : '#B4822D')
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
      serifB(t.ch, t.x + t.size / 2, t.y + t.size / 2 + 1, Math.min(34, t.size * 0.52), selected ? '#FFFFFF' : '#29263F')
    })
  }

  function controls() {
    const by = H - 112
    buttons.push({ ...button('‹ 返回', 16, by, 78, 46, false), action: () => {
      clearInterval(state.timer); state.timer = null; state.atlasPopup = null; state.popup = null
      clearTimeout(state.pkTimer); state.pkTimer = null
      state.propConfirm = null; state.adPlaying = false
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
      const badge = free ? '免费1' : '看视频', bw = 38, bx = x + propW - bw + 5, by2 = y - 8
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
      text('广告模拟播放中…', W / 2, H / 2, 16, '#FFFFFF')
    }
    if (state.atlasPopup) drawUnlockPopup(state.atlasPopup)
    if (state.popup) drawCardPopup(state.popup)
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
