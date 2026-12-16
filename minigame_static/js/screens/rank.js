// 结算 / 排行榜 / 人物卡与通用弹层。
module.exports = function (C) {
  const { roundRect, text, textB, serifB, fitText, purpleGrad, card, button, pill, icon, wrapText } = C
  const { ctx, state, W, H, TOP, COLORS, buttons, RANK_TABS, RARITY_COLORS } = C
  const draw = (...a) => C.draw(...a)
  const rankAvatar = (...a) => C.rankAvatar(...a)
  const isMyRankRow = (...a) => C.isMyRankRow(...a)
  const loadRank = (...a) => C.loadRank(...a)
  const closeAtlasPopup = (...a) => C.closeAtlasPopup(...a)
  const isZoneMode = (...a) => C.isZoneMode(...a)
  const startPoem = (...a) => C.startPoem(...a)
  const startGeo = (...a) => C.startGeo(...a)
  const startPk = (...a) => C.startPk(...a)
  const startDaily = (...a) => C.startDaily(...a)
  const startRandomAtlasPlay = (...a) => C.startRandomAtlasPlay(...a)
  const startLevel = (...a) => C.startLevel(...a)

  function homeAction() { state.screen = 'home'; draw() }
  function statItem(cx, cy, value, label, dark) {
    textB(String(value), cx, cy, 19, dark ? '#FFFFFF' : COLORS.navy)
    text(label, cx, cy + 27, 10, dark ? 'rgba(255,255,255,0.62)' : COLORS.sub)
  }

  function drawResult() {
    const r = state.result || { win: false, stars: 0, used: 0 }
    if (state.mode === 'pk') {
      text('竞 技 结 算', W / 2, TOP + 28, 11, 'rgba(255,255,255,0.60)')
      ctx.save(); ctx.shadowColor = 'rgba(255,199,73,0.36)'; ctx.shadowBlur = 28
      ctx.fillStyle = r.win ? 'rgba(255,205,92,0.18)' : 'rgba(255,255,255,0.10)'
      ctx.beginPath(); ctx.arc(W / 2, TOP + 102, 47, 0, Math.PI * 2); ctx.fill(); ctx.restore()
      icon('trophy', W / 2, TOP + 102, 58, r.win ? '#FFD56B' : '#D9D5E8')
      textB(r.win ? '胜 利' : r.drawGame ? '平 局' : '惜 败', W / 2, TOP + 177, 35, r.win ? '#FFD56B' : '#FFFFFF')
      text('我方  ' + state.done + '  :  ' + state.pkOpp + '  文曲星', W / 2, TOP + 220, 16, '#FFFFFF')
      ctx.fillStyle = 'rgba(13,14,55,0.72)'; roundRect(42, TOP + 253, W - 84, 90, 20); ctx.fill()
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'; roundRect(42, TOP + 253, W - 84, 90, 20); ctx.stroke()
      statItem(W * 0.25, TOP + 280, r.used + 's', '本局用时', true)
      statItem(W * 0.5, TOP + 280, (state.pkDelta >= 0 ? '+' : '') + state.pkDelta, '段位变化', true)
      statItem(W * 0.75, TOP + 280, state.pkScore, '当前段位分', true)
      text('人机对战 · 本地离线畅玩', W / 2, TOP + 375, 10.5, 'rgba(255,255,255,0.56)')
      buttons.push({ ...button('再来一局', 48, H - 184, W - 96, 52, true), action: startPk })
      buttons.push({ ...button('返回首页', 48, H - 116, W - 96, 48, false), action: homeAction })
      return
    }

    let title = r.win ? '过 关' : '时 间 到'
    let subtitle = '第 ' + (state.levelIdx + 1) + ' 关 · 拼字成词，落笔有声'
    let found = ''
    let primary = r.win && state.levelIdx + 1 < state.levels.length ? '下一关' : '再来一次'
    let primaryAction = r.win && state.levelIdx + 1 < state.levels.length ? () => startLevel(state.levelIdx + 1) : () => startLevel(state.levelIdx)
    let replayAction = null
    if (state.mode === 'daily') {
      title = r.win ? '挑战完成' : '时间到'; subtitle = '每日一题 · 今日新知'; primary = '再来一题'; primaryAction = startDaily
    } else if (state.mode === 'poem') {
      title = r.win ? '对句完成' : '时间到'; subtitle = '诗词集赋 · 本局拼出 ' + state.poemFound.length + '/' + state.target + ' 联'
      found = state.poemFound.map((p) => p.upperLine + '，' + p.lowerLine).slice(0, 2).join('\n')
      primary = '再来一局'; primaryAction = startPoem
    } else if (state.mode === 'geo') {
      title = r.win ? '点亮' + state.geoProv : '时间到'; subtitle = '省区特色 · 本局拼出 ' + state.geoFound.length + ' 词'
      found = state.geoFound.map((x) => x.word).join('、'); primary = '再来一局 · 随机省份'; primaryAction = startGeo
    } else if (isZoneMode()) {
      const z = state.zone
      title = r.win ? z.winText : '时间到'; subtitle = z.title + ' · ' + z.section
      found = z.found.join('、'); primary = z.againLabel; primaryAction = z.againAction
    } else if (state.mode === 'atlas') {
      title = r.win ? '图鉴新章' : '时间到'; subtitle = state.atlasPlayDynasty + ' · 本局拼出 ' + state.atlasFound.length + ' 人'
      found = state.atlasFound.map((f) => f.name).join('、'); primary = '再来一局 · 随机朝代'; primaryAction = startRandomAtlasPlay
    } else if (primary === '下一关') replayAction = () => startLevel(state.levelIdx)

    text('本 局 结 算', W / 2, TOP + 26, 11, COLORS.sub)
    card(22, TOP + 72, W - 44, H - TOP - 140, 26)
    ctx.save(); ctx.shadowColor = r.win ? 'rgba(233,162,59,0.30)' : 'rgba(230,83,83,0.20)'; ctx.shadowBlur = 24
    ctx.fillStyle = r.win ? '#FFF1C9' : '#F0EDF5'; ctx.beginPath(); ctx.arc(W / 2, TOP + 115, 43, 0, Math.PI * 2); ctx.fill(); ctx.restore()
    icon(r.win ? 'trophy' : 'clock', W / 2, TOP + 115, 48, r.win ? '#D99A2B' : '#8B8498')
    textB(title, W / 2, TOP + 183, fitText(title, W - 100, 30).length < title.length ? 24 : 30, r.win ? COLORS.red : COLORS.navy)
    if (r.win && state.mode === 'level') {
      for (let i = 0; i < 3; i++) icon('star', W / 2 + (i - 1) * 34, TOP + 224, 25, i < r.stars ? COLORS.gold : '#DDD7D2')
    } else text(subtitle, W / 2, TOP + 224, 11, COLORS.sub)
    if (r.win && state.mode === 'level') text(subtitle, W / 2, TOP + 254, 10.5, COLORS.sub)

    const statY = TOP + (r.win && state.mode === 'level' ? 292 : 268)
    ctx.fillStyle = '#FAF6F0'; roundRect(42, statY - 25, W - 84, 76, 18); ctx.fill()
    statItem(W * 0.25, statY, r.used + 's', '本局用时')
    statItem(W * 0.5, statY, state.errors, '失误次数')
    statItem(W * 0.75, statY, state.done + '/' + state.target, '完成进度')
    if (found) {
      const lines = found.split('\n')
      lines.slice(0, 2).forEach((line, i) => text(fitText(line, W - 100, 11), W / 2, statY + 78 + i * 23, 11, '#A67832'))
    }

    const py = H - (replayAction ? 202 : 176)
    buttons.push({ ...button(primary, 48, py, W - 96, 50, true), action: primaryAction })
    if (replayAction) buttons.push({ ...button('再来一次', 48, H - 136, W - 96, 46, false), action: replayAction })
    else buttons.push({ ...button('返回首页', 48, H - 108, W - 96, 46, false), action: homeAction })
    if (replayAction) {
      text('返回首页', W / 2, H - 66, 12, COLORS.sub)
      buttons.push({ x: W / 2 - 60, y: H - 84, w: 120, h: 36, action: homeAction })
    }
  }

  function drawRankAvatar(row, cx, cy, r, ring) {
    const img = rankAvatar(row.avatarUrl)
    if (img) {
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip()
      try { ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2) } catch (e) {}
      ctx.restore()
    } else {
      ctx.fillStyle = purpleGrad(cx - r, cy - r, r * 2); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill()
      textB((row.nickname || '玩')[0], cx, cy + 1, Math.round(r * 0.86), '#FFFFFF')
    }
    ctx.strokeStyle = ring || '#E3B45C'; ctx.lineWidth = ring ? 2.5 : 1.2
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1
  }
  function rankDate(row) {
    const raw = row.createdAt
    const d = typeof raw === 'string' ? raw.slice(5, 10)
      : (raw && raw.$date) ? new Date(raw.$date).toISOString().slice(5, 10) : ''
    return d ? d.replace('-', '月') + '日' : ''
  }

  function drawRank() {
    textB('排 行 榜', W / 2, TOP + 24, 25, COLORS.navy)
    ctx.fillStyle = COLORS.red; roundRect(W / 2 + 62, TOP + 10, 26, 26, 8); ctx.fill()
    textB('榜', W / 2 + 75, TOP + 23, 13, '#FFFFFF')
    pill(18, TOP + 7, 70, 34)
    text('‹ 返回', 53, TOP + 24, 12, COLORS.navy)
    buttons.push({ x: 18, y: TOP + 7, w: 70, h: 34, action: homeAction })

    const tabY = TOP + 58, tabH = 38, tabW = (W - 40) / RANK_TABS.length
    ctx.fillStyle = 'rgba(255,255,255,0.72)'; roundRect(20, tabY, W - 40, tabH, 19); ctx.fill()
    RANK_TABS.forEach(([key, label], i) => {
      const x = 20 + i * tabW, active = state.rankTab === key
      if (active) { ctx.fillStyle = purpleGrad(x, tabY, tabW); roundRect(x + 3, tabY + 3, tabW - 6, tabH - 6, 16); ctx.fill() }
      textB(label, x + tabW / 2, tabY + tabH / 2, 12, active ? '#FFFFFF' : COLORS.sub)
      buttons.push({ x: x + 3, y: tabY, w: tabW - 6, h: tabH, action: () => loadRank(key) })
    })

    const rows = state.rankRows
    const myIdx = rows.findIndex(isMyRankRow)
    const listTop = tabY + tabH + 12
    const myBarH = 62, myBarY = H - myBarH - 22
    const listBottom = myBarY - 10
    if (state.rankLoading) {
      text('加载中…', W / 2, listTop + 90, 14, COLORS.sub)
    } else if (!rows.length) {
      icon('trophy', W / 2, listTop + 70, 46, '#D9B46A')
      textB(state.rankOffline ? '暂时连不上排行榜' : '虚位以待', W / 2, listTop + 120, 23, COLORS.gold)
      text(state.rankOffline ? '网络或云服务不可用，稍后再来看看' : '还没有成绩记录，去闯一关拿下榜首吧', W / 2, listTop + 156, 11.5, COLORS.sub)
    } else {
      const contentTop = listTop
      const podiumH = 164, order = [1, 0, 2].filter((i) => i < rows.length)
      const colW = (W - 40) / 3, medals = [['#D99A2B', '状元'], ['#94A0B5', '榜眼'], ['#BC8056', '探花']]
      const baseY = contentTop + podiumH
      order.forEach((idx, pos) => {
        const row = rows[idx], cx = 20 + colW * pos + colW / 2
        const lift = idx === 0 ? 28 : idx === 1 ? 12 : 0, r = idx === 0 ? 31 : 26
        const avatarCy = baseY - 60 - lift
        ctx.fillStyle = idx === 0 ? 'rgba(255,244,207,0.88)' : 'rgba(255,255,255,0.72)'
        roundRect(cx - colW / 2 + 5, avatarCy - r - 12, colW - 10, 110 + lift * 0.25, 18); ctx.fill()
        drawRankAvatar(row, cx, avatarCy, r, isMyRankRow(row) ? COLORS.red : medals[idx][0])
        ctx.fillStyle = medals[idx][0]; ctx.beginPath(); ctx.arc(cx + r * 0.72, avatarCy + r * 0.72, 10, 0, Math.PI * 2); ctx.fill()
        ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.lineWidth = 1
        textB(String(idx + 1), cx + r * 0.72, avatarCy + r * 0.72 + 0.5, 10, '#FFFFFF')
        textB(fitText(row.nickname || '汉字玩家', colW - 18, 11), cx, avatarCy + r + 17, 11, isMyRankRow(row) ? COLORS.red : COLORS.ink)
        text(medals[idx][1] + ' · ' + row.score + '分', cx, avatarCy + r + 36, 10, medals[idx][0])
      })

      const rest = rows.slice(3), rowH = 54, restTop = baseY + 10
      const maxScroll = Math.max(0, rest.length * rowH - (listBottom - restTop))
      state.rankScroll = Math.max(0, Math.min(maxScroll, state.rankScroll || 0))
      ctx.save(); ctx.beginPath(); ctx.rect(0, restTop - 4, W, Math.max(0, listBottom - restTop + 4)); ctx.clip()
      rest.forEach((row, i) => {
        const y = restTop + i * rowH - state.rankScroll
        if (y + rowH < restTop || y > listBottom) return
        const mine = isMyRankRow(row)
        card(22, y, W - 44, rowH - 8, 16)
        if (mine) { ctx.strokeStyle = 'rgba(141,92,246,0.55)'; ctx.lineWidth = 1.4; roundRect(22, y, W - 44, rowH - 8, 16); ctx.stroke(); ctx.lineWidth = 1 }
        textB(String(i + 4), 43, y + 23, 13, mine ? COLORS.red : COLORS.gold)
        drawRankAvatar(row, 75, y + 23, 16, mine ? COLORS.red : null)
        textB(fitText((row.nickname || '汉字玩家') + (mine ? '（我）' : ''), W - 230, 12), 100, y + 23, 12, mine ? COLORS.red : COLORS.ink, 'left')
        const date = rankDate(row)
        if (date) text(date, W - 96, y + 23, 9.5, COLORS.sub, 'right')
        textB(row.score + ' 分', W - 34, y + 23, 12, COLORS.purple, 'right')
      })
      ctx.restore()
      if (maxScroll > 0) text('上下滑动查看更多', W / 2, listBottom - 2, 9.5, COLORS.sub)
    }

    if (state.rankOffline && rows.length) text('云端排行榜暂时不可用 · 以下为本地成绩', W / 2, listBottom - 2, 9.5, COLORS.sub)
    card(22, myBarY, W - 44, myBarH, 20)
    ctx.strokeStyle = 'rgba(141,92,246,0.40)'; roundRect(22, myBarY, W - 44, myBarH, 20); ctx.stroke()
    const prof = state.userProfile || {}
    drawRankAvatar({ nickname: prof.nickName || '汉字玩家', avatarUrl: prof.avatarUrl || '' }, 52, myBarY + 31, 19, COLORS.red)
    textB(fitText(prof.nickName || '汉字玩家', 128, 12), 80, myBarY + 21, 12, COLORS.ink, 'left')
    if (myIdx >= 0) {
      text('我的排名', 80, myBarY + 42, 10, COLORS.sub, 'left')
      textB('第 ' + (myIdx + 1) + ' 名 · ' + rows[myIdx].score + ' 分', W - 36, myBarY + 31, 13, COLORS.purple, 'right')
    } else {
      text('未上榜 · 闯一关就来占个位置', 80, myBarY + 42, 10, COLORS.sub, 'left')
      textB('加油', W - 36, myBarY + 31, 13, COLORS.gold, 'right')
    }
  }

  function drawCardPopup(pop) {
    ctx.fillStyle = 'rgba(30,25,55,0.54)'; ctx.fillRect(0, 0, W, H)
    const bw = W - 64, bh = 330, x = 32, y = (H - bh) / 2
    card(x, y, bw, bh, 24)
    ctx.fillStyle = '#FFF0D2'; roundRect(W / 2 - 48, y + 20, 96, 28, 14); ctx.fill()
    textB(pop.title, W / 2, y + 34, 11, '#B57A24')
    serifB(pop.main, W / 2, y + 94, pop.main.length > 10 ? 21 : 29, COLORS.ink)
    if (pop.sub) text(fitText(pop.sub, bw - 48, 11), W / 2, y + 137, 11, COLORS.sub)
    if (pop.body) wrapText(pop.body, W / 2, y + 177, bw - 50, 24, 13, COLORS.ink)
    if (pop.foot) text(pop.foot, W / 2, y + 240, 12, COLORS.red)
    buttons.push({ ...button(pop.btn, x + 30, y + bh - 66, bw - 60, 46, true), action: () => { const cb = pop.onClose; state.popup = null; if (cb) cb(); else draw() } })
  }

  function drawUnlockPopup(fig) {
    ctx.fillStyle = 'rgba(30,25,55,0.54)'; ctx.fillRect(0, 0, W, H)
    const bw = W - 64, bh = 348, x = 32, y = (H - bh) / 2
    card(x, y, bw, bh, 24)
    ctx.strokeStyle = RARITY_COLORS[fig.rarity] || COLORS.purple2; ctx.lineWidth = 1.6
    roundRect(x + 1, y + 1, bw - 2, bh - 2, 23); ctx.stroke(); ctx.lineWidth = 1
    ctx.fillStyle = '#EEE9FF'; roundRect(W / 2 - 48, y + 20, 96, 28, 14); ctx.fill()
    textB('人物卡 · ' + (fig.rarity || '普通'), W / 2, y + 34, 11, RARITY_COLORS[fig.rarity] || COLORS.purple)
    serifB(fig.name, W / 2, y + 94, 34, COLORS.navy)
    text(fitText((fig.dynasty || '') + ' · ' + (fig.identity || ''), bw - 50, 11), W / 2, y + 134, 11, COLORS.sub)
    wrapText(fig.intro || '', W / 2, y + 176, bw - 50, 24, 13, COLORS.ink)
    text(fitText('典故：' + (fig.keyword || ''), bw - 50, 12), W / 2, y + 254, 12, COLORS.red)
    buttons.push({ ...button(state.done >= state.target ? '完成本局' : '继续拼人', x + 30, y + bh - 66, bw - 60, 46, true), action: closeAtlasPopup })
  }

  return { drawResult, drawRank, drawCardPopup, drawUnlockPopup }
}
