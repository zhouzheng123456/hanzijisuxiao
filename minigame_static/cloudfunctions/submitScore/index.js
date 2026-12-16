// 云函数 submitScore：上报一局成绩到集合 scores。
// openid 由云开发上下文取得（cloud.getWXContext().OPENID），不信任前端传入的身份。
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

const MODES = ['SPRINT', 'DAILY', 'PK', 'ATLAS', 'POEM', 'GEO', 'GUOCUI', 'SHANHE', 'SHANHAI', 'BENCAO']

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  if (!OPENID) return { ok: false, error: 'no openid' }

  const mode = MODES.includes(event && event.mode) ? event.mode : null
  const score = Math.floor(Number(event && event.score))
  const timeSec = Math.floor(Number(event && event.timeSec))
  // 防刷校验：模式白名单、分数与用时范围
  if (!mode || !Number.isFinite(score) || score < 0 || score > 100000) {
    return { ok: false, error: 'invalid score' }
  }
  if (!Number.isFinite(timeSec) || timeSec < 0 || timeSec > 3600) {
    return { ok: false, error: 'invalid timeSec' }
  }
  const nickname = String((event && event.nickname) || '汉字玩家').slice(0, 32) || '汉字玩家'
  let avatarUrl = String((event && event.avatarUrl) || '').slice(0, 512)
  if (avatarUrl && !/^https:\/\//.test(avatarUrl)) avatarUrl = ''

  await db.collection('scores').add({
    data: {
      openid: OPENID,
      nickname,
      avatarUrl,
      mode,
      score,
      timeSec,
      createdAt: db.serverDate()
    }
  })
  return { ok: true }
}
