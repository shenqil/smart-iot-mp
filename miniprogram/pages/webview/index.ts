import { H5_ORIGIN } from '../../config'
import { destinations, isDestination, loginPage, type Destination } from '../../services/navigation'
import { getSession } from '../../services/session'

Page({
  data: { url: '', target: null as Destination | null, error: '' },
  onLoad({ target }) {
    if (!isDestination(target)) {
      this.setData({ error: '该业务入口不可用' })
      return
    }
    this.setData({ target })
    wx.setNavigationBarTitle({ title: destinations[target] })
    this.open()
  },
  open() {
    const { target } = this.data
    if (!target) return
    const session = getSession()
    if (!session) {
      wx.redirectTo({ url: loginPage(target) })
      return
    }
    const fragment = `token=${encodeURIComponent(session.token)}&expiresAt=${encodeURIComponent(session.expiresAt)}`
    this.setData({ url: `${H5_ORIGIN}/h5/handoff?target=${target}#${fragment}`, error: '' })
  },
  onLoadError() {
    this.setData({ url: '', error: '页面无法加载，请检查网络后重试。' })
  },
})
