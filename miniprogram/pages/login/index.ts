import { HOME_PAGE, h5Page, isDestination, type Destination } from '../../services/navigation'
import { clearSession, errorMessage, getSession, signIn, verifySession } from '../../services/session'

type FieldName = '' | 'username' | 'password'

Page({
  data: {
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
    const valid = await verifySession()
    if (valid) {
      this.finish()
    } else {
      this.setData({ checking: false })
    }
  },

  finish() {
    const { target } = this.data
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
      this.finish()
    } catch (error) {
      this.setData({ error: errorMessage(error) })
    } finally {
      this.setData({ busy: false })
    }
  },
})
