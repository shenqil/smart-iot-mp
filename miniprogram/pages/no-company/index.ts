import { fetchMyCompanies, resolveActiveCompany } from '../../services/api'
import { getNavMetrics } from '../../services/layout'
import { HOME_PAGE, redirectToLogin, requireAuth } from '../../services/navigation'
import { clearSessionIfMatches, errorMessage, RequestError, signOut } from '../../services/session'

Page({
  data: {
    navTop: 44,
    checking: false,
    logoutBusy: false,
  },

  onLoad() {
    const { navTop } = getNavMetrics()
    this.setData({ navTop })
    requireAuth()
  },

  onShow() {
    requireAuth()
  },

  async recheckCompanies() {
    if (this.data.checking) return
    this.setData({ checking: true })
    try {
      const companies = await fetchMyCompanies()
      const active = resolveActiveCompany(companies)
      if (active) {
        wx.switchTab({ url: HOME_PAGE })
        return
      }
      wx.showToast({ title: '仍暂无可访问的企业', icon: 'none' })
    } catch (error) {
      if (error instanceof RequestError && error.status === 401) {
        if (clearSessionIfMatches(error.requestToken)) {
          redirectToLogin(undefined, 'expired')
          return
        }
      }
      wx.showToast({ title: errorMessage(error), icon: 'none' })
    } finally {
      this.setData({ checking: false })
    }
  },

  confirmLogout() {
    if (this.data.logoutBusy) return
    wx.showModal({
      title: '退出登录',
      content: '确认退出当前账号？',
      confirmText: '退出',
      confirmColor: '#c23b2e',
      success: (res) => {
        if (res.confirm) {
          void this.performLogout()
        }
      },
    })
  },

  async performLogout() {
    if (this.data.logoutBusy) return
    this.setData({ logoutBusy: true })
    try {
      await signOut()
      redirectToLogin()
    } catch (error) {
      wx.showToast({ title: errorMessage(error), icon: 'none' })
    } finally {
      this.setData({ logoutBusy: false })
    }
  },
})
