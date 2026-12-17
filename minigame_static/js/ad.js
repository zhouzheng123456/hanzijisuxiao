// 激励视频广告封装：道具免费次数用完后，用户主动点击观看，完整看完才发放奖励。
//
// 【上线前必填】在微信公众平台开通流量主并创建「激励视频」广告位后，
// 把广告位 ID（通常形如 adunit-xxxxxxxxxxxxxxxx）填到下面 AD_UNIT_ID。
// 具体开通、创建和测试步骤见项目根目录 AD-SETUP.md。
const AD_UNIT_ID = ''

const SIMULATE_MS = 2000

function createRewardedAdService(options) {
  const opts = options || {}
  const adUnitId = Object.prototype.hasOwnProperty.call(opts, 'adUnitId')
    ? String(opts.adUnitId || '').trim()
    : AD_UNIT_ID
  const wxApi = Object.prototype.hasOwnProperty.call(opts, 'wxApi')
    ? opts.wxApi
    : (typeof wx !== 'undefined' ? wx : null)
  const simulateMs = typeof opts.simulateMs === 'number' ? opts.simulateMs : SIMULATE_MS

  let rewardedAd = null
  let pending = null

  function canUseRewardedAd() {
    return !!(adUnitId && wxApi && typeof wxApi.createRewardedVideoAd === 'function')
  }

  function simulate(showOptions) {
    const onSimulate = showOptions && showOptions.onSimulate
    if (typeof onSimulate === 'function') {
      try { onSimulate() } catch (e) {}
    } else if (wxApi && typeof wxApi.showToast === 'function') {
      try {
        wxApi.showToast({ title: '广告模拟播放中…', icon: 'none', duration: simulateMs })
      } catch (e) {}
    }
    return new Promise((resolve) => {
      setTimeout(() => resolve(true), simulateMs)
    })
  }

  function showRewardedAd(showOptions) {
    // 同一时间只允许一个激励视频请求，避免重复点击造成重复发奖。
    if (pending) return pending

    // 未填广告位 ID 或当前环境不支持激励视频 API 时，保留开发期模拟流程：
    // 明确提示“广告模拟播放中…”，2 秒后按完整观看发放，方便未开通流量主时联调道具。
    if (!canUseRewardedAd()) {
      const currentPending = simulate(showOptions).then((ok) => {
        if (pending === currentPending) pending = null
        return ok
      })
      pending = currentPending
      return pending
    }

    let resolvePending
    const currentPending = new Promise((resolve) => { resolvePending = resolve })
    pending = currentPending

    let settled = false
    let closeHandler = null
    let errorHandler = null

    const finish = (ok) => {
      if (settled) return
      settled = true
      if (pending === currentPending) pending = null
      if (rewardedAd) {
        try {
          if (closeHandler && typeof rewardedAd.offClose === 'function') {
            rewardedAd.offClose(closeHandler)
          }
        } catch (e) {}
        try {
          if (errorHandler && typeof rewardedAd.offError === 'function') {
            rewardedAd.offError(errorHandler)
          }
        } catch (e) {}
      }
      resolvePending(!!ok)
    }

    try {
      if (!rewardedAd) rewardedAd = wxApi.createRewardedVideoAd({ adUnitId })
      if (!rewardedAd || typeof rewardedAd.show !== 'function' ||
          typeof rewardedAd.onClose !== 'function') {
        finish(false)
        return currentPending
      }

      closeHandler = (res) => finish(!!(res && res.isEnded))
      errorHandler = () => finish(false)
      rewardedAd.onClose(closeHandler)
      if (typeof rewardedAd.onError === 'function') rewardedAd.onError(errorHandler)

      const show = () => {
        try {
          const result = rewardedAd.show()
          if (result && typeof result.catch === 'function') {
            result.catch(() => finish(false))
          }
        } catch (e) {
          finish(false)
        }
      }

      // 微信推荐流程：先 show，失败时 load 后再 show；仍失败则不发奖。
      let firstShow
      try {
        firstShow = rewardedAd.show()
      } catch (e) {
        finish(false)
        return currentPending
      }
      if (firstShow && typeof firstShow.catch === 'function') {
        firstShow.catch(() => {
          if (settled) return
          if (typeof rewardedAd.load !== 'function') {
            finish(false)
            return
          }
          try {
            const loaded = rewardedAd.load()
            if (loaded && typeof loaded.then === 'function') {
              loaded.then(() => { if (!settled) show() }).catch(() => finish(false))
            } else {
              show()
            }
          } catch (e) {
            finish(false)
          }
        })
      }
    } catch (e) {
      finish(false)
    }
    return currentPending
  }

  return {
    showRewardedAd,
    isSimulated: () => !canUseRewardedAd()
  }
}

const defaultService = createRewardedAdService()

module.exports = {
  AD_UNIT_ID,
  showRewardedAd: (options) => defaultService.showRewardedAd(options),
  isSimulated: () => defaultService.isSimulated(),
  // 供 Node 桩测试注入 wx/adUnitId；小游戏运行时使用上面的默认单例即可。
  createRewardedAdService
}
