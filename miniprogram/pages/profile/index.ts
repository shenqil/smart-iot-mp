import { loginPage, openH5 } from '../../services/navigation'
import { errorMessage, getSession, signOut } from '../../services/session'

Page({
  data: { signedIn: false, busy: false },
  onShow() {
    this.setData({ signedIn: Boolean(getSession()) })
  },
  login() {
    wx.navigateTo({ url: loginPage() })
  },
  openAccount() {
    openH5('me')
  },
  async logout() {
    if (this.data.busy) return
    this.setData({ busy: true })
    try {
      await signOut()
      this.setData({ signedIn: false })
    } catch (error) {
      wx.showToast({ title: errorMessage(error), icon: 'none' })
    } finally {
      this.setData({ busy: false })
    }
  },
})
