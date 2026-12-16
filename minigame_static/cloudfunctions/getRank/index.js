// 云函数 getRank：按模式查排行榜前 50（score 降序、用时升序）。
// 返回列表只带 mine 标记，不回传任何人的 openid。
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

const MODES = ['ALL', 'SPRINT', 'DAILY', 'PK', 'ATLAS', 'POEM', 'GEO', 'GUOCUI', 'SHANHE', 'SHANHAI', 'BENCAO']

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  const mode = MODES.includes(event && event.mode) ? event.mode : 'ALL'

  let query = db.collection('scores')
  if (mode !== 'ALL') query = query.where({ mode })
  const res = await query
    .orderBy('score', 'desc')
    .orderBy('timeSec', 'asc')
    .limit(50)
    .field({ nickname: true, avatarUrl: true, mode: true, score: true, timeSec: true, createdAt: true, openid: true })
    .get()

  const list = (res.data || []).map((r) => ({
    nickname: r.nickname || '汉字玩家',
    avatarUrl: r.avatarUrl || '',
    mode: r.mode,
    score: r.score,
    timeSec: r.timeSec,
    // serverDate 序列化后前端按 ISO 字符串取月日；这里统一转成 ISO 字符串
    createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString()
      : (r.createdAt && r.createdAt.$date) ? new Date(r.createdAt.$date).toISOString()
      : String(r.createdAt || ''),
    mine: !!OPENID && r.openid === OPENID
  }))
  return { ok: true, list }
}
