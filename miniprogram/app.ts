import { LOGIN_PAGE, redirectToLogin } from './services/navigation'
import { refreshTokenIfNeeded } from './services/session'

App({
  onShow() {
    void refreshTokenIfNeeded().then((result) => {
      if (result === 'expired') {
        redirectToLogin(undefined, 'expired')
      }
    })
  },
  onPageNotFound() {
    wx.reLaunch({ url: LOGIN_PAGE })
  },
})
