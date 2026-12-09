import { openH5, redirectToLogin, requireAuth } from '../../services/navigation'
import { errorMessage, signOut } from '../../services/session'

Page({
  data: { authorized: false, signedIn: false, busy: false },
  onLoad() {
    this.syncAuth()
  },
  onShow() {
    this.syncAuth()
  },
  syncAuth() {
    const authorized = requireAuth()
    if (this.data.authorized !== authorized || this.data.signedIn !== authorized) {
      this.setData({ authorized, signedIn: authorized })
    }
  },
  login() {
    redirectToLogin()
  },
  openAccount() {
    openH5('me')
  },
  async logout() {
    if (this.data.busy) return
    this.setData({ busy: true })
    try {
      await signOut()
      this.setData({ authorized: false, signedIn: false })
      redirectToLogin()
    } catch (error) {
      wx.showToast({ title: errorMessage(error), icon: 'none' })
    } finally {
      this.setData({ busy: false })
    }
  },
})
