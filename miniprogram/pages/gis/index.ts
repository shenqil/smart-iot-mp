import { buildH5HandoffUrl, redirectToLogin } from '../../services/navigation'
import { getSelectedCompanyId, getSession } from '../../services/session'

Page({
  data: {
    url: '',
    error: '',
  },

  loadedSignature: '',

  onShow() {
    this.syncWebView(false)
  },

  syncWebView(force: boolean) {
    const session = getSession()
    if (!session) {
      this.loadedSignature = ''
      this.setData({ url: '', error: '' })
      redirectToLogin('map')
      return
    }
    const companyId = getSelectedCompanyId()
    const signature = `${companyId ?? ''}:${session.token}`
    if (!force && this.data.url && signature === this.loadedSignature) {
      return
    }
    this.loadedSignature = signature
    this.setData({
      url: buildH5HandoffUrl('map', session),
      error: '',
    })
  },

  retry() {
    this.syncWebView(true)
  },

  onLoadError() {
    this.loadedSignature = ''
    this.setData({ url: '', error: 'GIS 地图加载失败，请检查网络后重试。' })
  },
})
