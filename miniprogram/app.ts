import { LOGIN_PAGE } from './services/navigation'

App({
  onPageNotFound() {
    wx.reLaunch({ url: LOGIN_PAGE })
  },
})
