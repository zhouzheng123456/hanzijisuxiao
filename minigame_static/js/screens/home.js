// 首页 / 品牌加载页 / 关卡屏：新中式山水底与现代休闲卡片。
module.exports = function (C) {
  const { roundRect, text, textB, serifB, fitText, purpleGrad, card, softFill, button, pill, icon } = C
  const { ctx, state, W, H, TOP, COLORS, buttons, LOAD_STAGES, CHAPTERS, CHAPTER_ZONES } = C
  const draw = (...a) => C.draw(...a)
  const startDaily = (...a) => C.startDaily(...a)
  const startLevel = (...a) => C.startLevel(...a)
  const startRandomAtlasPlay = (...a) => C.startRandomAtlasPlay(...a)
  const startPoem = (...a) => C.startPoem(...a)
  const startGeo = (...a) => C.startGeo(...a)
  const startZone = (...a) => C.startZone(...a)
  const startPk = (...a) => C.startPk(...a)
  const rankOf = (...a) => C.rankOf(...a)
  const todayStr = (...a) => C.todayStr(...a)

  const DAILY_POEMS = ['春江潮水连海平', '海上生明月', '山重水复疑无路', '欲穷千里目', '落霞与孤鹜齐飞', '明月松间照', '大漠孤烟直', '长河落日圆', '会当凌绝顶', '不畏浮云遮望眼', '春风又绿江南岸', '小荷才露尖尖角', '接天莲叶无穷碧', '映日荷花别样红', '停车坐爱枫林晚', '霜叶红于二月花', '千山鸟飞绝', '万径人踪灭', '孤舟蓑笠翁', '独钓寒江雪', '日照香炉生紫烟', '飞流直下三千尺', '两岸猿声啼不住', '轻舟已过万重山']

  function brandTitle(cy, size) {
    const s = size || 40
    textB('汉字极速', W / 2 - 27, cy, s, COLORS.navy)
    const sx = W / 2 + 4 * s * 0.52 - 5
    ctx.save()
    ctx.translate(sx, cy - 1)
    ctx.rotate(0.035)
    ctx.shadowColor = 'rgba(230,83,83,0.24)'
    ctx.shadowBlur = 12
    ctx.shadowOffsetY = 4
    ctx.fillStyle = linearRed(sx, cy, s)
    roundRect(-s * 0.43, -s * 0.43, s * 0.86, s * 0.86, s * 0.25)
    ctx.fill()
    ctx.restore()
    textB('消', sx, cy, s * 0.55, '#FFFFFF')
    text('—  拼字成词 · 消除下落  —', W / 2, cy + s * 0.82, 12.5, COLORS.sub)
  }
  function linearRed(x, y) {
    const g = ctx.createLinearGradient(x - 20, y - 20, x + 20, y + 20)
    g.addColorStop(0, '#F0645F'); g.addColorStop(1, '#DD414B')
    return g
  }
  function stars(cx, cy, count, size) {
    for (let i = 0; i < 3; i++) icon('star', cx + (i - 1) * (size + 2), cy, size, i < count ? COLORS.gold : '#D9D5DF')
  }

  function drawHome() {
    const u = Math.min(1.04, Math.max(0.72, (H - TOP) / 790))
    const mx = 22, mw = W - 44
    let y = TOP + 34
    const lv = state.levels[state.levelIdx] || state.levels[0] || { chapter: '启蒙', levelNo: 1 }
    const totalStars = state.progress.totalStars || 0
    const prof = state.userProfile

    // 玩家身份卡：头像、等级、段位与成就入口。
    const ph = 66 * u
    state.profileCardRect = { x: mx, y, w: mw, h: ph }
    card(mx, y, mw, ph, 22)
    const ar = 22 * u, acx = mx + 34, acy = y + ph / 2
    if (prof && state.avatarImg) {
      ctx.save(); ctx.beginPath(); ctx.arc(acx, acy, ar, 0, Math.PI * 2); ctx.clip()
      try { ctx.drawImage(state.avatarImg, acx - ar, acy - ar, ar * 2, ar * 2) } catch (e) {}
      ctx.restore()
    } else {
      ctx.fillStyle = purpleGrad(acx - ar, acy - ar, ar * 2)
      ctx.beginPath(); ctx.arc(acx, acy, ar, 0, Math.PI * 2); ctx.fill()
      textB(prof && prof.nickName ? prof.nickName[0] : '玩', acx, acy + 1, 18, '#FFFFFF')
    }
    ctx.strokeStyle = 'rgba(141,92,246,0.55)'; ctx.lineWidth = 1.5
    ctx.beginPath(); ctx.arc(acx, acy, ar + 1, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1
    const nick = prof && prof.nickName ? prof.nickName : '汉字玩家'
    textB(fitText(nick, 126, 14), mx + 64, y + ph * 0.34, 14, COLORS.navy, 'left')
    const rank = rankOf(totalStars)
    ctx.fillStyle = '#FFF0D2'; roundRect(mx + 64, y + ph * 0.61, 55, 18, 9); ctx.fill()
    icon('crown', mx + 73, y + ph * 0.61 + 9, 10, '#D89222')
    textB('Lv.' + Math.max(1, Math.floor(totalStars / 10) + 1), mx + 82, y + ph * 0.61 + 9.5, 10, '#C68018', 'left')
    ctx.fillStyle = '#EAF0FF'; roundRect(mx + 125, y + ph * 0.61, 43, 18, 9); ctx.fill()
    text(totalStars > 0 ? rank : '新手', mx + 146.5, y + ph * 0.61 + 9.5, 10, '#5878C8')
    icon('star', mx + mw - 42, y + ph * 0.34, 14, COLORS.gold)
    textB(String(totalStars), mx + mw - 14, y + ph * 0.34, 14, COLORS.ink, 'right')
    text('成就  ›', mx + mw - 14, y + ph * 0.73, 10, COLORS.sub, 'right')

    const titleY = y + ph + 44 * u
    brandTitle(titleY, 39 * u)
    y = titleY + 82 * u

    // 每日一题。
    const dh = 62 * u
    const now = new Date()
    const week = ['日', '一', '二', '三', '四', '五', '六'][now.getDay()]
    const doneToday = state.dailyDoneDate === todayStr()
    const poem = DAILY_POEMS[(now.getMonth() * 31 + now.getDate()) % DAILY_POEMS.length]
    card(mx, y, mw, dh, 20)
    ctx.fillStyle = '#FFF1D8'; roundRect(mx + 12, y + (dh - 38) / 2, 38, 38, 12); ctx.fill()
    icon('calendar', mx + 31, y + dh / 2, 23, '#D99932')
    textB('每日一题', mx + 60, y + dh * 0.35, 14, COLORS.navy, 'left')
    const dailySub = (now.getMonth() + 1) + '月' + now.getDate() + '日 周' + week + ' · ' + poem
    text(fitText(dailySub, mw - 164, 9.5), mx + 60, y + dh * 0.70, 9.5, COLORS.sub, 'left')
    const dbw = 72, dbh = 34, dbx = mx + mw - dbw - 12
    ctx.save(); ctx.shadowColor = 'rgba(230,83,83,0.28)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 5
    ctx.fillStyle = doneToday ? '#28A987' : linearRed(dbx, y)
    roundRect(dbx, y + (dh - dbh) / 2, dbw, dbh, 17); ctx.fill(); ctx.restore()
    textB(doneToday ? '已完成' : '去挑战', dbx + dbw / 2, y + dh / 2 + 0.5, 12, '#FFFFFF')
    if (!doneToday) {
      ctx.fillStyle = COLORS.red; ctx.beginPath(); ctx.arc(mx + mw - 10, y + 8, 5, 0, Math.PI * 2); ctx.fill()
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.lineWidth = 1
    }
    buttons.push({ x: mx, y, w: mw, h: dh, action: startDaily })
    y += dh + 14 * u

    // 主闯关按钮与关卡入口。
    const bh = 64 * u, selW = 76, mainW = mw - selW - 10
    ctx.save(); ctx.shadowColor = 'rgba(101,88,245,0.32)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 8
    ctx.fillStyle = purpleGrad(mx, y, mainW); roundRect(mx, y, mainW, bh, 19); ctx.fill(); ctx.restore()
    softFill(mx, y, mainW, bh, 19, 'rgba(255,255,255,0)', 'rgba(255,255,255,0)')
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.arc(mx + mainW / 2 - 50, y + bh / 2, 17, 0, Math.PI * 2); ctx.fill()
    icon('play', mx + mainW / 2 - 49, y + bh / 2, 21, '#FFFFFF')
    textB('开始闯关', mx + mainW / 2 + 12, y + bh * 0.38, 18, '#FFFFFF')
    text('启航 · 挑战 · 超越', mx + mainW / 2 + 12, y + bh * 0.72, 9.5, 'rgba(255,255,255,0.82)')
    buttons.push({ x: mx, y, w: mainW, h: bh, action: () => startLevel(state.levelIdx) })
    card(mx + mainW + 10, y, selW, bh, 19)
    icon('trophy', mx + mainW + 10 + selW / 2, y + bh * 0.29, 22, '#D99A2B')
    textB('关卡', mx + mainW + 10 + selW / 2, y + bh * 0.61, 12, COLORS.navy)
    text('120关', mx + mainW + 10 + selW / 2, y + bh * 0.84, 9, COLORS.sub)
    buttons.push({ x: mx + mainW + 10, y, w: selW, h: bh, action: () => {
      state.levelChapter = Math.floor(state.levelIdx / 30)
      state.levelsToast = ''; state.screen = 'levels'; draw()
    } })
    y += bh + 14 * u

    // 八个玩法入口（4 行 2 列），统一图标徽章与卡片节奏；高度自适应不溢出。
    const gap = 8, gw = (mw - gap) / 2
    const gridBottom = H - 42
    const gh = Math.max(42, Math.min(78 * u, (gridBottom - y - gap * 3) / 4))
    const cells = [
      { icon: '历', name: '历史人物', sub: '风流才俊 · 传世名人', color: '#28A987', bg: '#E7F7F0', action: startRandomAtlasPlay },
      { icon: '诗', name: '诗词', sub: '唐诗宋词 · 诗意人生', color: '#D99932', bg: '#FFF3D9', action: startPoem },
      { icon: '省', name: '省区特色', sub: '34省特色 · 点亮家乡', color: '#E65353', bg: '#FFF0EA', action: startGeo },
      { icon: '粹', name: '国粹专区', sub: '国家记忆 · 时代篇章', color: '#C9434D', bg: '#FDECEF', action: () => startZone('guocui') },
      { icon: '川', name: '山河湖海', sub: '名山大川 · 壮丽河山', color: '#4B7BEC', bg: '#EAF1FF', action: () => startZone('shanhe') },
      { icon: '神', name: '异兽神祇', sub: '山海异兽 · 上古传说', color: '#E9C46A', bg: '#2B2B33', action: () => startZone('shanhai') },
      { icon: '侠', name: '本草武侠', sub: '中药本草 · 兵器武侠', color: '#1F8A70', bg: '#E6F4EA', action: () => startZone('bencao') },
      { icon: '战', name: 'PK对战', sub: '人机对战 · 一较高下', color: '#8D5CF6', bg: '#F1EBFF', action: startPk }
    ]
    cells.forEach((c, i) => {
      const x = mx + (i % 2) * (gw + gap), cy = y + Math.floor(i / 2) * (gh + gap)
      card(x, cy, gw, gh, 18)
      const isz = Math.min(34, gh - 20), ix = x + 11, iy = cy + (gh - isz) / 2
      ctx.fillStyle = c.bg; roundRect(ix, iy, isz, isz, 11); ctx.fill()
      textB(c.icon, ix + isz / 2, cy + gh / 2 + 0.5, gh < 56 ? 14 : 16, c.color)
      const tx = ix + isz + 8
      textB(c.name, tx, cy + gh * 0.38, 13, COLORS.navy, 'left')
      text(fitText(c.sub, gw - (tx - x) - 15, 8.5), tx, cy + gh * 0.70, 8.5, COLORS.sub, 'left')
      icon('arrow', x + gw - 10, cy + gh / 2, 10, '#C9C5D1')
      buttons.push({ x, y: cy, w: gw, h: gh, action: c.action })
    })

    // 纯前端版本不展示排行榜与分享好友入口，八入口铺满内容区。

    if (state.homeToast) {
      const tw = Math.min(W - 32, Math.max(220, state.homeToast.length * 13 + 32))
      ctx.fillStyle = 'rgba(36,34,63,0.92)'; roundRect((W - tw) / 2, H - 122, tw, 38, 19); ctx.fill()
      text(fitText(state.homeToast, tw - 24, 12), W / 2, H - 103, 12, '#FFFFFF')
    }
    text('版本号：1.0.0  ·  祝您游戏愉快！', W / 2, H - 24, 9, '#9B94A5')
  }

  function drawLoading() {
    const cy = TOP + (H - TOP) * 0.25
    brandTitle(cy, 43)
    const demo = '龙马精神', ts = 55, gap = 9
    const sx = (W - ts * 4 - gap * 3) / 2, sy = cy + 79
    const hot = state.loadTick % 4
    for (let i = 0; i < 4; i++) {
      const bounce = i === hot ? -6 : 0, x = sx + i * (ts + gap)
      ctx.save(); ctx.shadowColor = i === hot ? 'rgba(101,88,245,0.34)' : 'rgba(69,52,112,0.12)'; ctx.shadowBlur = 17; ctx.shadowOffsetY = 6
      ctx.fillStyle = i === hot ? purpleGrad(x, sy, ts) : COLORS.tile
      roundRect(x, sy + bounce, ts, ts, 17); ctx.fill(); ctx.restore()
      serifB(demo[i], x + ts / 2, sy + bounce + ts / 2 + 1, 28, i === hot ? '#FFFFFF' : COLORS.navy)
    }
    const bw = W - 104, bx = 52, by = sy + ts + 50
    ctx.fillStyle = '#E9E2F4'; roundRect(bx, by, bw, 10, 5); ctx.fill()
    if (state.loadPct > 0) { ctx.fillStyle = purpleGrad(bx, by, bw); roundRect(bx, by, Math.max(10, bw * state.loadPct / 100), 10, 5); ctx.fill() }
    text(LOAD_STAGES[state.loadStage] + '  ' + state.loadPct + '%', W / 2, by + 30, 12, COLORS.sub)
    text('腹有诗书气自华', W / 2, H - 62, 13, '#C28B35')
    text('适龄提示 8+  ·  汉字极速消 v1.0.0', W / 2, H - 34, 10, COLORS.sub)
  }

  function drawLevels() {
    const ch = state.levelChapter
    const cur = state.progress.currentLevel || 1
    const levelStars = state.progress.levelStars || {}
    textB('关 卡', W / 2, TOP + 22, 25, COLORS.navy)
    text('沿山水小路，挑战更高难度', W / 2, TOP + 50, 11, COLORS.sub)
    pill(18, TOP + 7, 70, 34)
    text('‹ 返回', 53, TOP + 24, 12, COLORS.navy)
    buttons.push({ x: 18, y: TOP + 7, w: 70, h: 34, action: () => { state.screen = 'home'; draw() } })

    const mx = 18, mw = W - 36, tabGap = 7, tabW = (mw - tabGap * 3) / 4, tabH = 48
    const tabY = TOP + 68
    const tabSub = ['入门篇', '进阶篇', '挑战篇', '大师篇']
    CHAPTERS.forEach((name, i) => {
      const x = mx + i * (tabW + tabGap)
      if (i === ch) {
        ctx.save(); ctx.shadowColor = 'rgba(230,83,83,0.28)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 5
        ctx.fillStyle = linearRed(x, tabY); roundRect(x, tabY, tabW, tabH, 14); ctx.fill(); ctx.restore()
      } else card(x, tabY, tabW, tabH, 14)
      textB((i * 30 + 1) + '-' + (i * 30 + 30) + '关', x + tabW / 2, tabY + 16, 11.5, i === ch ? '#FFFFFF' : COLORS.navy)
      text(tabSub[i], x + tabW / 2, tabY + 35, 9.5, i === ch ? 'rgba(255,255,255,0.88)' : COLORS.sub)
      buttons.push({ x, y: tabY, w: tabW, h: tabH, action: () => { state.levelChapter = i; state.levelsToast = ''; draw() } })
    })

    // 地图模式：30 个节点沿 S 形蛇形路径排布（6 行 × 5 列，逐行左右交替）
    const areaY = tabY + tabH + 26
    const areaBottom = H - 128
    const rows = 6, cols = 5
    const rowH = (areaBottom - areaY) / rows
    const colW = mw / cols
    const nodeR = Math.max(17, Math.min(24, colW * 0.34, rowH * 0.36))
    const centers = []
    for (let i = 0; i < 30; i++) {
      const row = Math.floor(i / cols), k = i % cols
      const col = row % 2 === 0 ? k : cols - 1 - k
      // 轻微纵向起伏，让路径更像蜿蜒小路
      const wobble = Math.sin(i * 1.7) * Math.min(5, rowH * 0.08)
      centers.push({ x: mx + colW * (col + 0.5), y: areaY + rowH * (row + 0.5) + wobble })
    }
    // 虚线路径连接节点（白底描边 + 金色虚线）
    const tracePath = () => {
      ctx.beginPath()
      centers.forEach((c, i) => { if (!i) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y) })
    }
    ctx.save()
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 7; tracePath(); ctx.stroke()
    ctx.strokeStyle = 'rgba(217,154,43,0.75)'; ctx.lineWidth = 3
    if (ctx.setLineDash) ctx.setLineDash([1, 9])
    tracePath(); ctx.stroke()
    if (ctx.setLineDash) ctx.setLineDash([])
    ctx.restore()

    centers.forEach((c, i) => {
      const levelNo = ch * 30 + i + 1
      const idx = levelNo - 1
      const count = levelStars[levelNo] || levelStars[String(levelNo)] || 0
      const unlocked = levelNo <= cur || count > 0
      const isCur = levelNo === cur
      const r = isCur ? nodeR * 1.22 : nodeR
      if (isCur) {
        // 当前关脉冲光圈（双圈静态呈现）
        ctx.strokeStyle = 'rgba(115,91,250,0.35)'; ctx.lineWidth = 5
        ctx.beginPath(); ctx.arc(c.x, c.y, r + 7, 0, Math.PI * 2); ctx.stroke()
        ctx.strokeStyle = 'rgba(115,91,250,0.18)'; ctx.lineWidth = 4
        ctx.beginPath(); ctx.arc(c.x, c.y, r + 13, 0, Math.PI * 2); ctx.stroke()
        ctx.lineWidth = 1
      }
      ctx.save()
      ctx.shadowColor = isCur ? 'rgba(101,88,245,0.45)' : 'rgba(69,52,112,0.22)'
      ctx.shadowBlur = isCur ? 16 : 9; ctx.shadowOffsetY = 4
      if (isCur) ctx.fillStyle = purpleGrad(c.x - r, c.y - r, r * 2)
      else if (count > 0) { const g = ctx.createLinearGradient(c.x - r, c.y - r, c.x + r, c.y + r); g.addColorStop(0, '#F7C948'); g.addColorStop(1, '#E79A2E'); ctx.fillStyle = g }
      else if (unlocked) ctx.fillStyle = '#FFFFFF'
      else ctx.fillStyle = 'rgba(190,190,198,0.92)'
      ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.fill()
      ctx.restore()
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 2.5
      ctx.beginPath(); ctx.arc(c.x, c.y, r - 1, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1
      if (!unlocked) {
        // 小锁
        ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2
        ctx.beginPath(); ctx.arc(c.x, c.y - 3, 5, Math.PI, 0); ctx.stroke()
        ctx.fillStyle = '#FFFFFF'; roundRect(c.x - 6, c.y - 3, 12, 10, 2); ctx.fill()
        ctx.lineWidth = 1
      } else {
        textB(String(levelNo), c.x, c.y - (count > 0 ? 4 : 0), isCur ? 16 : 14,
          isCur || count > 0 ? '#FFFFFF' : COLORS.navy)
        if (count > 0) stars(c.x, c.y + r * 0.48, count, 5.5)
      }
      if (isCur) icon('crown', c.x, c.y - r - 11, 17, '#D99A2B')
      const hit = Math.max(r + 6, 26)
      buttons.push({ x: c.x - hit, y: c.y - hit, w: hit * 2, h: hit * 2, action: () => {
        if (unlocked) startLevel(idx)
        else { state.levelsToast = '第' + levelNo + '关未解锁，先通关前面的关卡'; draw() }
      } })
    })
    if (state.levelsToast) {
      const tw = Math.min(W - 32, Math.max(230, state.levelsToast.length * 12 + 32))
      ctx.fillStyle = 'rgba(36,34,63,0.92)'; roundRect((W - tw) / 2, H - 132, tw, 34, 17); ctx.fill()
      text(fitText(state.levelsToast, tw - 24, 11.5), W / 2, H - 115, 11.5, '#FFFFFF')
    }
    buttons.push({ ...button('▶  开始挑战', W / 2 - 101, H - 92, 202, 50, true),
      action: () => startLevel(Math.min(state.levels.length - 1, cur - 1)) })
  }

  return { drawHome, drawLoading, drawLevels }
}
