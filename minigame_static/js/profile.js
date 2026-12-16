// 微信用户信息：头像/昵称授权、隐私指引、手动昵称兜底（静态版恢复授权）
// 工厂函数接收共享 context（C），跨模块调用经 C 晚绑定，避免循环依赖。
// 说明：云函数本身拿不到用户头像昵称（只能拿到 OPENID），必须先经前端授权
// （wx.createUserInfoButton 用户点击同意）拿到 avatarUrl/nickName，再经云函数
// saveProfile 同步到云数据库 users 集合（openid 由云端上下文取得，前端伪造不了）。
module.exports = function (C) {
  const { state, W, TOP } = C
  const draw = (...a) => C.draw(...a)
  let privacyHandlerRegistered = false
  let privacyPromptOpen = false
  let privacyResolvers = []

  // 微信隐私授权回调：未在公众平台开启官方弹窗时，调用头像昵称等隐私接口前
  // 必须先注册 wx.onNeedPrivacyAuthorization，否则真机会直接报
  // “please go to mp open official popup or use wx.onNeedPrivacyAuthorization...”。
  // 这里弹自定义同意框，并把用户选择 resolve 回微信；同一时间只弹一个框，
  // 并发触发的 resolve 会合并处理，避免与 requirePrivacyAuthorize 流程重复弹窗。
  function settlePrivacyAuthorization(agreed) {
    const resolvers = privacyResolvers
    privacyResolvers = []
    privacyPromptOpen = false
    if (agreed) state.privacyNeedAuth = false
    resolvers.forEach((resolve) => {
      try {
        resolve(agreed ? { event: 'agree', buttonId: 'agree' } : { event: 'disagree' })
      } catch (e) {}
    })
  }
  function showPrivacyAuthorizationModal(resolve) {
    if (typeof resolve === 'function') privacyResolvers.push(resolve)
    if (privacyPromptOpen) return
    privacyPromptOpen = true
    if (typeof wx.showModal !== 'function') { settlePrivacyAuthorization(false); return }
    try {
      wx.showModal({
        title: '隐私保护指引',
        content: '为在游戏内及排行榜展示玩家昵称和头像，我们需要收集你的昵称、头像。点击“同意”即表示你同意《用户隐私保护指引》。',
        confirmText: '同意',
        cancelText: '不同意',
        success: (r) => settlePrivacyAuthorization(!!(r && r.confirm)),
        fail: () => settlePrivacyAuthorization(false)
      })
    } catch (e) {
      settlePrivacyAuthorization(false)
    }
  }
  function registerPrivacyAuthorizationHandler() {
    if (privacyHandlerRegistered) return true
    if (typeof wx.onNeedPrivacyAuthorization !== 'function') return false
    try {
      wx.onNeedPrivacyAuthorization((resolve) => {
        showPrivacyAuthorizationModal(resolve)
      })
      privacyHandlerRegistered = true
      return true
    } catch (e) {
      return false
    }
  }
// ---------- 微信用户信息（头像/昵称） ----------
function loadUserProfile() {
  try {
    const p = wx.getStorageSync('userProfile')
    if (p && typeof p === 'object' && (p.avatarUrl || p.nickName)) {
      if (p.isDefault == null) p.isDefault = isDefaultProfile(p)
      state.userProfile = p
      loadAvatarImage(p.avatarUrl)
    }
  } catch (e) {}
}
function loadAvatarImage(url) {
  if (!url || typeof wx.createImage !== 'function') return
  try {
    const img = wx.createImage()
    img.onload = () => { state.avatarImg = img; if (state.screen === 'home') draw() }
    img.onerror = () => { state.avatarImg = null }
    img.src = url
  } catch (e) {}
}
// 新版基础库 wx.getUserProfile 已回收（只返回默认头像/「微信用户」或直接失败），
// 小游戏正确做法：wx.createUserInfoButton 透明覆盖玩家卡，用户点击后 onTap 拿 userInfo。
// 开发者工具预览模式授权弹窗可能不弹/返回测试数据，真机才完整。
function isDefaultProfile(p) {
  if (!p) return true
  return !p.avatarUrl || /default/i.test(p.avatarUrl) || !p.nickName || p.nickName === '微信用户'
}
// 未授权（含只拿到默认头像昵称）才需要授权按钮；真实授权后不再创建
function needsProfileAuth() {
  if (!state.userProfile) return true
  if (state.userProfile.manual && state.userProfile.nickName) return false // 手动昵称兜底后不再弹授权
  return !!state.userProfile.isDefault
}
function authErrText(res) {
  const msg = (res && (res.errMsg || res.errmsg || res.message)) || ''
  return msg ? String(msg).replace(/^.*?:fail\s*/i, '') : '未知原因'
}
// 授权失败：把微信返回的 errMsg 原文提示出来（auth deny / privacy not authorized 等），
// 并提供手动设置昵称兜底，不再笼统提示「未授权」让人无从排查。
function handleAuthFail(res) {
  const err = authErrText(res)
  try { console.warn('[auth] userInfo fail:', res) } catch (e) {}
  if (/privacy/i.test(err)) { // 隐私未同意：撤掉原生按钮，下次点击先走隐私同意流程
    state.privacyNeedAuth = true
    destroyProfileBtn()
  }
  showHomeToast('授权失败：' + err, 4000)
  if (typeof wx.showModal === 'function') {
    try {
      wx.showModal({
        title: '授权未成功',
        content: err + '\n可先手动设置昵称，头像保持默认。',
        confirmText: '手动设置', cancelText: '稍后再说',
        success: (r) => { if (r && r.confirm) promptManualNickname() }
      })
    } catch (e) {}
  }
}
// 手动设置昵称兜底：授权拿不到时也能有昵称可用（头像保持占位）
function promptManualNickname() {
  if (typeof wx.showModal !== 'function') { showHomeToast('当前环境不支持手动设置'); return }
  try {
    wx.showModal({
      title: '设置昵称', editable: true, placeholderText: '输入昵称（最多12字）',
      confirmText: '保存', cancelText: '取消',
      success: (r) => {
        const name = r && r.confirm && r.content ? String(r.content).trim().slice(0, 12) : ''
        if (!name) return
        const p = { avatarUrl: (state.userProfile && state.userProfile.avatarUrl) || '', nickName: name, manual: true }
        p.isDefault = isDefaultProfile(p)
        state.userProfile = p
        try { wx.setStorageSync('userProfile', p) } catch (e) {}
        syncProfileToCloud(p) // 手动昵称也同步云端 users
        destroyProfileBtn()
        showHomeToast('昵称已保存')
        if (state.screen === 'home') draw()
      },
      fail: (e) => showHomeToast('设置失败：' + authErrText(e), 4000)
    })
  } catch (e) { showHomeToast('当前环境不支持手动设置') }
}
// 隐私授权检查：未同意《用户隐私保护指引》时，UserInfoButton 点击会被微信直接拦截
// 回调失败且不弹窗。先 getPrivacySetting 查 needAuthorization，需要时不创建原生按钮，
// 改由 canvas 点击触发 requirePrivacyAuthorize 弹隐私同意框，同意后再创建授权按钮。
function checkPrivacySetting(cb) {
  if (state.privacyNeedAuth != null) { cb(state.privacyNeedAuth); return }
  if (typeof wx.getPrivacySetting !== 'function') { state.privacyNeedAuth = false; cb(false); return }
  if (state.privacyChecking) return
  state.privacyChecking = true
  try {
    wx.getPrivacySetting({
      success: (res) => {
        state.privacyChecking = false
        state.privacyNeedAuth = !!(res && res.needAuthorization)
        cb(state.privacyNeedAuth)
      },
      fail: () => { state.privacyChecking = false; state.privacyNeedAuth = false; cb(false) }
    })
  } catch (e) { state.privacyChecking = false; state.privacyNeedAuth = false; cb(false) }
}
function showHomeToast(msg, ms) {
  state.homeToast = msg
  clearTimeout(state.homeToastTimer)
  state.homeToastTimer = setTimeout(() => {
    state.homeToast = ''
    if (state.screen === 'home') draw()
  }, ms || 2500)
  if (state.screen === 'home') draw()
}
// 授权成功后把昵称头像同步到云端 users 集合（云函数 saveProfile 按 OPENID upsert）。
// fire-and-forget：失败静默（本地 storage 已保存，排行榜上报仍带昵称头像），不影响游玩。
function syncProfileToCloud(p) {
  try {
    if (!state.cloudReady || !wx.cloud || !wx.cloud.callFunction) return
    if (!p || (!p.nickName && !p.avatarUrl)) return
    const r = wx.cloud.callFunction({
      name: 'saveProfile',
      data: { nickname: p.nickName || '汉字玩家', avatarUrl: p.avatarUrl || '' }
    })
    if (r && r.catch) r.catch(() => {})
  } catch (e) {}
}
function saveUserProfile(info) {
  if (!info) return false
  const p = { avatarUrl: info.avatarUrl || '', nickName: info.nickName || '' }
  if (!p.avatarUrl && !p.nickName) return false
  p.isDefault = isDefaultProfile(p)
  state.userProfile = p
  try { wx.setStorageSync('userProfile', p) } catch (e) {}
  if (!p.isDefault) syncProfileToCloud(p) // 真实授权才同步云端，默认头像昵称不同步
  loadAvatarImage(p.avatarUrl)
  if (!p.isDefault) destroyProfileBtn() // 真实授权后撤掉透明按钮；默认数据保留按钮可重试
  if (state.screen === 'home') draw()
  if (p.isDefault) showHomeToast('预览模式可能拿不到真实头像昵称，请真机测试', 3500)
  return true
}
function destroyProfileBtn() {
  if (state.profileBtn) { try { state.profileBtn.destroy() } catch (e) {} state.profileBtn = null }
  state.profileBtnRect = null
}
// 首页未授权时直接创建透明按钮覆盖玩家卡（style 为逻辑像素，与绘制坐标一致，
// profileCardRect 已含 TOP 安全区偏移；canvas 的 dpr 缩放不影响原生按钮坐标）。
// drawHome 每次重绘都会调这里：同位置不重建，位置变了才重建，且不触发 draw 防递归。
function ensureProfileButton() {
  if (state.screen !== 'home' || !needsProfileAuth()) { destroyProfileBtn(); return }
  if (typeof wx.createUserInfoButton !== 'function') return // 无此能力时走 canvas 点击兜底
  if (state.privacyNeedAuth == null) { // 先查隐私状态，查完再决定是否创建（不自动弹隐私框）
    checkPrivacySetting(() => { if (state.screen === 'home') draw() })
    return
  }
  if (state.privacyNeedAuth) { destroyProfileBtn(); return } // 待同意隐私：点击走 canvas -> requirePrivacyAuthorize
  const r = state.profileCardRect || { x: 30, y: TOP + 40, w: W - 60, h: 62 }
  const prev = state.profileBtnRect
  if (state.profileBtn && prev && prev.x === r.x && prev.y === r.y && prev.w === r.w && prev.h === r.h) return
  destroyProfileBtn()
  try {
    const btn = wx.createUserInfoButton({
      type: 'text', text: '', withCredentials: false, lang: 'zh_CN',
      style: {
        left: r.x, top: r.y, width: r.w, height: r.h,
        backgroundColor: 'transparent', color: 'transparent',
        borderWidth: 0, borderColor: 'transparent', borderRadius: 14,
        fontSize: 16, lineHeight: r.h, textAlign: 'center', zIndex: 999
      }
    })
    btn.onTap((res) => {
      if (res && res.userInfo && saveUserProfile(res.userInfo)) return
      handleAuthFail(res) // 显示 errMsg 原文 + 手动昵称兜底
    })
    state.profileBtn = btn
    state.profileBtnRect = { x: r.x, y: r.y, w: r.w, h: r.h }
  } catch (e) { state.profileBtn = null; state.profileBtnRect = null; handleAuthFail(e) }
}
// canvas 玩家卡点击兜底：仅当 UserInfoButton 不可用时才轮到这里，getUserProfile 降为最后兜底
function authorizeUser() {
  if (!needsProfileAuth() || privacyPromptOpen) return
  // 隐私未同意：先弹《用户隐私保护指引》同意框，同意后再创建授权按钮让用户点一次。
  // requirePrivacyAuthorize 会触发上面注册的 onNeedPrivacyAuthorization 自定义弹窗；
  // privacyPromptOpen 守卫保证不会重复调用、重复弹窗。
  if (state.privacyNeedAuth && typeof wx.requirePrivacyAuthorize === 'function') {
    try {
      wx.requirePrivacyAuthorize({
        success: () => {
          state.privacyNeedAuth = false
          showHomeToast('已同意隐私指引，请再点玩家卡授权', 3500)
          if (state.screen === 'home') draw() // draw 内 ensureProfileButton 创建原生按钮
        },
        fail: (e) => handleAuthFail(e)
      })
      return
    } catch (e) { handleAuthFail(e); return }
  }
  if (typeof wx.createUserInfoButton === 'function') { ensureProfileButton(); return }
  if (typeof wx.getUserProfile === 'function') {
    try {
      wx.getUserProfile({
        desc: '用于展示头像昵称',
        success: (res) => { if (!saveUserProfile(res && res.userInfo)) handleAuthFail(res) },
        fail: (e) => handleAuthFail(e)
      })
      return
    } catch (e) { handleAuthFail(e); return }
  }
  promptManualNickname()
}
  return { registerPrivacyAuthorizationHandler, loadUserProfile, destroyProfileBtn, ensureProfileButton, authorizeUser, needsProfileAuth, syncProfileToCloud }
}
