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
      redirectToLogin('devices')
      return
    }
    const companyId = getSelectedCompanyId()
    const signature = `${companyId ?? ''}:${session.token}`
    if (!force && this.data.url && signature === this.loadedSignature) {
      return
    }
    this.loadedSignature = signature
    this.setData({
      url: buildH5HandoffUrl('devices', session),
      error: '',
    })
  },

  retry() {
    this.syncWebView(true)
  },

  onLoadError() {
    this.loadedSignature = ''
    this.setData({ url: '', error: '设备页面加载失败，请检查网络后重试。' })
  },
})
