// 云函数 saveProfile：授权成功后把昵称头像同步到集合 users（按 OPENID upsert）。
// 说明：云函数本身拿不到用户头像昵称，只能拿到 OPENID；头像昵称必须先经前端
// wx.createUserInfoButton 用户点击授权拿到，再传到这里存云端。
// openid 由云开发上下文取得（cloud.getWXContext().OPENID），不信任前端传入的身份。
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  if (!OPENID) return { ok: false, error: 'no openid' }

  const nickname = String((event && event.nickname) || '汉字玩家').slice(0, 32) || '汉字玩家'
  let avatarUrl = String((event && event.avatarUrl) || '').slice(0, 512)
  if (avatarUrl && !/^https:\/\//.test(avatarUrl)) avatarUrl = ''

  const users = db.collection('users')
  const found = await users.where({ openid: OPENID }).limit(1).get()
  if (found.data && found.data.length) {
    await users.doc(found.data[0]._id).update({
      data: { nickname, avatarUrl, updatedAt: db.serverDate() }
    })
  } else {
    await users.add({
      data: { openid: OPENID, nickname, avatarUrl, createdAt: db.serverDate(), updatedAt: db.serverDate() }
    })
  }
  return { ok: true }
}
