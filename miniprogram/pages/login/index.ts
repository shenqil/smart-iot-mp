import { fetchMyCompanies, resolveActiveCompany } from '../../services/api'
import { getNavMetrics } from '../../services/layout'
import {
  DEVICES_TAB_PAGE,
  HOME_PAGE,
  h5Page,
  isDestination,
  redirectToNoCompany,
  type Destination,
} from '../../services/navigation'
import {
  clearSession,
  errorMessage,
  getSession,
  refreshTokenIfNeeded,
  signIn,
  verifySession,
} from '../../services/session'

type FieldName = '' | 'username' | 'password'

Page({
  data: {
    navTop: 44,
    checking: true,
    username: '',
    password: '',
    showPassword: false,
    focusedField: '' as FieldName,
    usernameFocus: false,
    passwordFocus: false,
    busy: false,
    error: '',
    target: null as Destination | null,
  },

  async onLoad({ target, reason }) {
    const { navTop } = getNavMetrics()
    this.setData({ navTop })
    if (isDestination(target)) this.setData({ target })
    if (reason === 'expired' || reason === 'unauthorized') {
      clearSession()
      this.setData({
        checking: false,
        error: reason === 'expired' ? '登录已过期，请重新登录' : '',
      })
      return
    }
    if (!getSession()) {
      this.setData({ checking: false })
      return
    }
    const refreshResult = await refreshTokenIfNeeded()
    if (refreshResult === 'expired') {
      this.setData({
        checking: false,
        error: '登录已过期，请重新登录',
      })
      return
    }
    const valid = await verifySession()
    if (valid) {
      await this.finish()
    } else {
      this.setData({ checking: false })
    }
  },

  async finish() {
    const { target } = this.data
    try {
      const companies = await fetchMyCompanies()
      const active = resolveActiveCompany(companies)
      if (!active) {
        redirectToNoCompany()
        return
      }
    } catch {
      // 网络短暂波动时仍进入首页，由首页处理重试
    }
    if (target === 'devices') {
      wx.switchTab({ url: DEVICES_TAB_PAGE })
      return
    }
    wx.switchTab({
      url: HOME_PAGE,
      success() {
        if (target) wx.navigateTo({ url: h5Page(target) })
      },
    })
  },

  onUsernameInput(event: WechatMiniprogram.Input) {
    this.setData({ username: event.detail.value, ...(this.data.error ? { error: '' } : {}) })
  },

  onPasswordInput(event: WechatMiniprogram.Input) {
    this.setData({ password: event.detail.value, ...(this.data.error ? { error: '' } : {}) })
  },

  onUsernameFocus() {
    this.setData({ focusedField: 'username', usernameFocus: true })
  },

  onUsernameBlur() {
    if (this.data.focusedField === 'username') this.setData({ focusedField: '' })
    this.setData({ usernameFocus: false })
  },

  onPasswordFocus() {
    this.setData({ focusedField: 'password', passwordFocus: true })
  },

  onPasswordBlur() {
    if (this.data.focusedField === 'password') this.setData({ focusedField: '' })
    this.setData({ passwordFocus: false })
  },

  clearUsername() {
    this.setData({ username: '', error: '', usernameFocus: true })
  },

  togglePassword() {
    this.setData({ showPassword: !this.data.showPassword })
  },

  focusPassword() {
    this.setData({ passwordFocus: true })
  },

  showForgotTip() {
    wx.showToast({ title: '请联系企业管理员重置密码', icon: 'none' })
  },

  async submit() {
    if (this.data.busy) return
    const username = this.data.username.trim()
    const { password } = this.data
    if (!username) {
      this.setData({ error: '请输入用户名' })
      return
    }
    if (!password) {
      this.setData({ error: '请输入密码' })
      return
    }
    this.setData({ busy: true, error: '' })
    try {
      await signIn(username, password)
      await this.finish()
    } catch (error) {
      this.setData({ error: errorMessage(error) })
    } finally {
      this.setData({ busy: false })
    }
  },
})
