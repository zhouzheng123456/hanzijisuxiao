// 通用视觉系统：宣纸山水、现代卡片、渐变按钮、矢量图标与模式背景。
module.exports = function (C) {
  const { ctx, W, H, COLORS, THEME, state } = C

  // 模式背景图映射表：换图/补图只改这里。geo（省区特色）/shanhe（山河湖海）
  // 暂用宣纸山水图，后续生成专属背景后把对应路径换掉即可。
  const MODE_BG = {
    level: 'assets/xuanzhi-landscape.jpg', // 闯关
    daily: 'assets/xuanzhi-landscape.jpg', // 每日一题
    pk: 'assets/pk-arena.jpg',             // PK 竞技场
    atlas: 'assets/history.jpg',           // 历史人物
    poem: 'assets/poem.jpg',               // 诗词
    guocui: 'assets/guocui.jpg',           // 国粹专区
    shanhai: 'assets/shanhai.jpg',         // 异兽神祇
    geo: 'assets/xuanzhi-landscape.jpg',   // 省区特色（待补专属图）
    shanhe: 'assets/xuanzhi-landscape.jpg',// 山河湖海（待补专属图）
    bencao: 'assets/bencao.jpg' // 本草武侠
  }
  const bgImgs = {} // src -> {img, ready, failed}，同图只加载一次
  function bgEntry(src) {
    if (!bgImgs[src]) {
      const entry = { img: wx.createImage(), ready: false, failed: false }
      entry.img.onload = () => { entry.ready = true; C.draw() }
      entry.img.onerror = () => { entry.failed = true; C.draw() }
      entry.img.src = src
      bgImgs[src] = entry
    }
    return bgImgs[src]
  }
  // 预加载全部模式背景，进玩法屏时不闪白
  ;[...new Set(Object.values(MODE_BG))].forEach(bgEntry)

  function roundRect(x, y, w, h, r) {
    r = Math.max(0, Math.min(r == null ? 18 : r, Math.abs(w) / 2, Math.abs(h) / 2))
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
  }

  function drawText(str, x, y, size, color, align, bold, family) {
    ctx.fillStyle = color || COLORS.ink
    ctx.font = (bold ? '600 ' : '400 ') + size + 'px ' + (family || THEME.fontSans)
    ctx.textAlign = align || 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(str == null ? '' : str), x, y)
  }
  function text(str, x, y, size, color, align) { drawText(str, x, y, size, color, align, false) }
  function textB(str, x, y, size, color, align) { drawText(str, x, y, size, color, align, true) }
  function serif(str, x, y, size, color, align) { drawText(str, x, y, size, color, align, false, THEME.fontSerif) }
  function serifB(str, x, y, size, color, align) { drawText(str, x, y, size, color, align, true, THEME.fontSerif) }

  function fitText(str, maxWidth, size, family) {
    str = String(str || '')
    ctx.font = '400 ' + size + 'px ' + (family || THEME.fontSans)
    if (ctx.measureText(str).width <= maxWidth) return str
    while (str.length > 1 && ctx.measureText(str + '…').width > maxWidth) str = str.slice(0, -1)
    return str + '…'
  }

  function linear(x, y, w, h, c1, c2, vertical) {
    const g = vertical ? ctx.createLinearGradient(x, y, x, y + h) : ctx.createLinearGradient(x, y, x + w, y)
    g.addColorStop(0, c1)
    g.addColorStop(1, c2)
    return g
  }
  function purpleGrad(x, y, w) { return linear(x, y, w, 0, '#735BFA', '#5B6FF2') }

  function card(x, y, w, h, r) {
    r = Math.min(r == null ? THEME.radius.card : r, h / 2)
    ctx.save()
    ctx.shadowColor = THEME.shadow
    ctx.shadowBlur = 20
    ctx.shadowOffsetY = 7
    ctx.fillStyle = linear(x, y, w, h, '#FFFFFF', '#FFFBF5', true)
    roundRect(x, y, w, h, r)
    ctx.fill()
    ctx.restore()
    ctx.strokeStyle = 'rgba(255,255,255,0.88)'
    ctx.lineWidth = 1
    roundRect(x + 0.5, y + 0.5, w - 1, h - 1, r)
    ctx.stroke()
  }

  function softFill(x, y, w, h, r, c1, c2) {
    ctx.fillStyle = linear(x, y, w, h, c1, c2 || c1)
    roundRect(x, y, w, h, r)
    ctx.fill()
    ctx.save()
    roundRect(x, y, w, h, r)
    ctx.clip()
    ctx.fillStyle = linear(x, y, w, h, 'rgba(255,255,255,0.25)', 'rgba(255,255,255,0)', true)
    ctx.fillRect(x, y, w, h * 0.55)
    ctx.restore()
  }

  function button(label, x, y, w, h, primary) {
    ctx.save()
    ctx.shadowColor = primary ? 'rgba(101,88,245,0.30)' : 'rgba(69,52,112,0.10)'
    ctx.shadowBlur = primary ? 20 : 14
    ctx.shadowOffsetY = 7
    ctx.fillStyle = primary ? purpleGrad(x, y, w) : COLORS.card
    roundRect(x, y, w, h, Math.min(h / 2, 22))
    ctx.fill()
    ctx.restore()
    if (primary) {
      ctx.save()
      roundRect(x, y, w, h, Math.min(h / 2, 22))
      ctx.clip()
      ctx.fillStyle = linear(x, y, w, h, 'rgba(255,255,255,0.22)', 'rgba(255,255,255,0)', true)
      ctx.fillRect(x, y, w, h / 2)
      ctx.restore()
    } else {
      ctx.strokeStyle = 'rgba(91,75,120,0.08)'
      roundRect(x, y, w, h, Math.min(h / 2, 22))
      ctx.stroke()
    }
    textB(label, x + w / 2, y + h / 2 + 0.5, 16, primary ? '#FFFFFF' : COLORS.navy)
    return { x, y, w, h }
  }

  function pill(x, y, w, h, fill) {
    ctx.save()
    ctx.shadowColor = 'rgba(69,52,112,0.09)'
    ctx.shadowBlur = 14
    ctx.shadowOffsetY = 5
    ctx.fillStyle = fill || 'rgba(255,255,255,0.94)'
    roundRect(x, y, w, h, h / 2)
    ctx.fill()
    ctx.restore()
  }

  function starPath(cx, cy, r, inner) {
    ctx.beginPath()
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5
      const rr = i % 2 ? (inner || r * 0.45) : r
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr
      if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y)
    }
    ctx.closePath()
  }

  // 统一线性图标，避免不同系统 emoji 造成风格与尺寸漂移。
  function icon(name, cx, cy, size, color) {
    const s = size / 24
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(s, s)
    ctx.strokeStyle = color || COLORS.navy
    ctx.fillStyle = color || COLORS.navy
    ctx.lineWidth = 1.8
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    if (name === 'play') {
      ctx.beginPath(); ctx.moveTo(-5, -8); ctx.lineTo(8, 0); ctx.lineTo(-5, 8); ctx.closePath(); ctx.fill()
    } else if (name === 'star') {
      starPath(0, 0, 10, 4.5); ctx.fill()
    } else if (name === 'crown') {
      ctx.beginPath(); ctx.moveTo(-10, -6); ctx.lineTo(-4, 0); ctx.lineTo(0, -8); ctx.lineTo(4, 0); ctx.lineTo(10, -6); ctx.lineTo(7, 7); ctx.lineTo(-7, 7); ctx.closePath(); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(-7, 10); ctx.lineTo(7, 10); ctx.stroke()
    } else if (name === 'trophy') {
      ctx.beginPath(); ctx.moveTo(-7, -9); ctx.lineTo(7, -9); ctx.lineTo(5, 1); ctx.quadraticCurveTo(0, 7, -5, 1); ctx.closePath(); ctx.stroke()
      ctx.beginPath(); ctx.arc(-8, -5, 5, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke()
      ctx.beginPath(); ctx.arc(8, -5, 5, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(0, 5); ctx.lineTo(0, 10); ctx.moveTo(-6, 10); ctx.lineTo(6, 10); ctx.stroke()
    } else if (name === 'calendar') {
      roundRect(-9, -8, 18, 17, 3); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(-9, -3); ctx.lineTo(9, -3); ctx.moveTo(-5, -11); ctx.lineTo(-5, -6); ctx.moveTo(5, -11); ctx.lineTo(5, -6); ctx.stroke()
      textB('日', 0, 4, 9, color || COLORS.red)
    } else if (name === 'clock') {
      ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(0, 1); ctx.lineTo(4, 3); ctx.stroke()
    } else if (name === 'bulb') {
      ctx.beginPath(); ctx.arc(0, -2, 7, Math.PI * 0.85, Math.PI * 2.15); ctx.quadraticCurveTo(6, 5, 3, 7); ctx.lineTo(-3, 7); ctx.quadraticCurveTo(-6, 5, -6, 1); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(-3, 10); ctx.lineTo(3, 10); ctx.moveTo(0, -12); ctx.lineTo(0, -10); ctx.stroke()
    } else if (name === 'shuffle') {
      ctx.beginPath(); ctx.moveTo(-10, -6); ctx.lineTo(-6, -6); ctx.quadraticCurveTo(-2, -6, 2, 4); ctx.quadraticCurveTo(5, 7, 10, 6); ctx.moveTo(6, 2); ctx.lineTo(10, 6); ctx.lineTo(6, 10); ctx.moveTo(-10, 7); ctx.lineTo(-6, 7); ctx.quadraticCurveTo(-2, 7, 2, -4); ctx.quadraticCurveTo(5, -7, 10, -6); ctx.moveTo(6, -10); ctx.lineTo(10, -6); ctx.lineTo(6, -2); ctx.stroke()
    } else if (name === 'hourglass') {
      roundRect(-7, -10, 14, 20, 3); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(-5, -7); ctx.lineTo(5, 7); ctx.moveTo(5, -7); ctx.lineTo(-5, 7); ctx.stroke()
    } else if (name === 'swords') {
      ctx.beginPath(); ctx.moveTo(-9, -10); ctx.lineTo(7, 7); ctx.moveTo(9, -10); ctx.lineTo(-7, 7); ctx.moveTo(-10, 3); ctx.lineTo(-3, 10); ctx.moveTo(10, 3); ctx.lineTo(3, 10); ctx.stroke()
    } else if (name === 'share') {
      ctx.beginPath(); ctx.moveTo(-5, -1); ctx.lineTo(5, -6); ctx.moveTo(-5, 1); ctx.lineTo(5, 6); ctx.stroke()
      ;[[-8, 0], [8, -8], [8, 8]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill() })
    } else if (name === 'spark') {
      ctx.beginPath(); ctx.moveTo(0, -11); ctx.quadraticCurveTo(2, -2, 10, 0); ctx.quadraticCurveTo(2, 2, 0, 11); ctx.quadraticCurveTo(-2, 2, -10, 0); ctx.quadraticCurveTo(-2, -2, 0, -11); ctx.fill()
    } else if (name === 'check') {
      ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(-2, 7); ctx.lineTo(10, -7); ctx.stroke()
    } else if (name === 'arrow') {
      ctx.beginPath(); ctx.moveTo(-3, -7); ctx.lineTo(4, 0); ctx.lineTo(-3, 7); ctx.stroke()
    }
    ctx.restore()
  }

  function drawCover(img) {
    const scale = Math.max(W / img.width, H / img.height)
    const sw = W / scale, sh = H / scale
    ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, W, H)
  }

  // 铺满背景图（cover 裁切）；未加载/加载失败返回 false，由调用方回退原绘制背景
  function drawBgImage(src) {
    const entry = bgEntry(src)
    if (!entry.ready || entry.failed) return false
    try { drawCover(entry.img); return true } catch (e) { return false }
  }

  function drawScenery() {
    ctx.fillStyle = linear(0, 0, W, H, '#FFFBF3', '#F7ECDF', true)
    ctx.fillRect(0, 0, W, H)
    drawBgImage(MODE_BG.level)
    ctx.fillStyle = 'rgba(255,252,246,0.10)'
    ctx.fillRect(0, 0, W, H)
    // 中央阅读区保留宣纸的轻与净，边缘山水仍清晰可见。
    ctx.fillStyle = linear(0, 0, W, H * 0.55, 'rgba(255,252,246,0.18)', 'rgba(255,252,246,0)', true)
    ctx.fillRect(0, 0, W, H * 0.55)
    ctx.fillStyle = linear(0, H * 0.72, W, H * 0.28, 'rgba(251,243,232,0)', 'rgba(251,243,232,0.16)', true)
    ctx.fillRect(0, H * 0.72, W, H * 0.28)
  }

  function drawModeBackground() {
    if (state.mode === 'pk') {
      ctx.fillStyle = '#11113F'
      ctx.fillRect(0, 0, W, H)
      drawBgImage(MODE_BG.pk)
      ctx.fillStyle = linear(0, 0, W, H * 0.45, 'rgba(7,9,48,0.26)', 'rgba(7,9,48,0)', true)
      ctx.fillRect(0, 0, W, H * 0.45)
      return
    }
    // 各模式专属背景图铺满；加载失败/未就绪回退宣纸绘制背景
    const src = MODE_BG[state.mode] || MODE_BG.level
    if (src !== MODE_BG.level && drawBgImage(src)) {
      // 叠加轻微米白半透明层，保证标题与字块可读
      ctx.fillStyle = 'rgba(255,252,246,0.30)'
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = linear(0, 0, W, H * 0.5, 'rgba(255,252,246,0.22)', 'rgba(255,252,246,0)', true)
      ctx.fillRect(0, 0, W, H * 0.5)
    } else {
      drawScenery()
      ctx.fillStyle = 'rgba(255,252,246,0.14)'
      ctx.fillRect(0, 0, W, H)
    }
    const palettes = {
      atlas: ['rgba(56,170,128,0.07)', '历'], poem: ['rgba(230,162,59,0.055)', '诗'],
      geo: ['rgba(57,151,125,0.065)', '省'], guocui: ['rgba(230,83,83,0.06)', '粹'],
      shanhe: ['rgba(75,123,236,0.065)', '川'], daily: ['rgba(141,92,246,0.035)', '日'],
      shanhai: ['rgba(43,43,51,0.07)', '神'], bencao: ['rgba(31,138,112,0.065)', '侠']
    }
    const p = palettes[state.mode]
    if (p) {
      ctx.fillStyle = p[0]
      ctx.fillRect(0, 0, W, H)
      ctx.save()
      ctx.globalAlpha = 0.035
      serifB(p[1], W * 0.88, H * 0.44, 150, COLORS.navy)
      ctx.restore()
    }
  }

  function wrapText(str, cx, y, maxWidth, lineHeight, size, color) {
    ctx.font = '400 ' + size + 'px ' + THEME.fontSans
    let line = '', yy = y
    for (const ch of String(str || '')) {
      if (ctx.measureText(line + ch).width > maxWidth && line) {
        text(line, cx, yy, size, color)
        yy += lineHeight
        line = ch
      } else line += ch
    }
    if (line) text(line, cx, yy, size, color)
  }

  return { roundRect, text, textB, serif, serifB, fitText, purpleGrad, card, softFill, button, pill, icon, starPath, drawScenery, drawModeBackground, wrapText }
}
