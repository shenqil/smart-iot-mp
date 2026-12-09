import { h5Page, isDestination, type Destination } from '../../services/navigation'
import { errorMessage, getSession, signIn } from '../../services/session'

type FieldName = '' | 'username' | 'password'

Page({
  data: {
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

  onLoad({ target }) {
    if (isDestination(target)) this.setData({ target })
    if (getSession()) this.finish()
  },

  finish() {
    const { target } = this.data
    if (target) wx.redirectTo({ url: h5Page(target) })
    else wx.switchTab({ url: '/pages/profile/index' })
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
