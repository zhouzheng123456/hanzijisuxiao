const { API_BASE } = require('./config')

function request(path, method = 'GET', data = null) {
  return new Promise((resolve, reject) => {
    wx.request({
      url: API_BASE + path,
      method,
      data,
      header: { 'Content-Type': 'application/json' },
      success: (res) => {
        if (res.data && res.data.code === 0) resolve(res.data.data)
        else reject(new Error((res.data && res.data.msg) || 'request failed'))
      },
      fail: reject
    })
  })
}

module.exports = {
  wxLogin: (code) => request('/api/auth/wx-login', 'POST', { code }),
  levels: () => request('/api/game/levels'),
  words: (maxDifficulty) => request('/api/game/words?maxDifficulty=' + maxDifficulty),
  poems: () => request('/api/game/poems'),
  daily: () => request('/api/game/daily'),
  saveProgress: (body) => request('/api/game/progress', 'POST', body),
  submitScore: (body) => request('/api/game/score', 'POST', body),
  rank: (mode, openid) => request('/api/game/rank?mode=' + encodeURIComponent(mode || 'ALL') + (openid ? '&openid=' + encodeURIComponent(openid) : '')),
  // 历史人物
  figures: (dynasty) => request('/api/game/figures' + (dynasty ? '?dynasty=' + encodeURIComponent(dynasty) : '')),
  dynasties: () => request('/api/game/figures/dynasties'),
  collectFigure: (openid, figureId) => request('/api/game/figures/collect', 'POST', { openid, figureId }),
  collected: (openid) => request('/api/game/figures/collected?openid=' + encodeURIComponent(openid)),
  // 神州大地词库
  geo: (province) => request('/api/game/geo' + (province ? '?province=' + encodeURIComponent(province) : '')),
  geoProvinces: () => request('/api/game/geo/provinces'),
  // 国粹/山河湖海专区词库（zone=GUOCUI/SHANHE）
  zone: (zone) => request('/api/game/zone' + (zone ? '?zone=' + encodeURIComponent(zone) : ''))
}
