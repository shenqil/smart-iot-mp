import {
  buildH5HandoffUrl,
  destinations,
  H5_PARAM_KEYS,
  isDestination,
  redirectToLogin,
  type Destination,
} from '../../services/navigation'
import { getSession } from '../../services/session'

Page({
  data: {
    url: '',
    target: null as Destination | null,
    query: {} as Record<string, string>,
    error: '',
  },

  onLoad(options: Record<string, string | undefined>) {
    const { target } = options
    if (!isDestination(target)) {
      this.setData({ error: '该业务入口不可用' })
      return
    }
    const query: Record<string, string> = {}
    for (const key of H5_PARAM_KEYS) {
      const value = options[key]
      if (value) query[key] = value
    }
    this.setData({ target, query })
    wx.setNavigationBarTitle({ title: destinations[target] })
    this.open()
  },

  open() {
    const { target, query } = this.data
    if (!target) return
    const session = getSession()
    if (!session) {
      redirectToLogin(target)
      return
    }
    this.setData({
      url: buildH5HandoffUrl(target, session, query),
      error: '',
    })
  },

  onLoadError() {
    this.setData({ url: '', error: '页面无法加载，请检查网络后重试。' })
  },
})
