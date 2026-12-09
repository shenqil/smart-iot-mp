import { isDestination, openH5, requireAuth } from '../../services/navigation'

Page({
  data: {
    authorized: false,
  },
  onLoad() {
    this.syncAuth()
  },
  onShow() {
    this.syncAuth()
  },
  syncAuth() {
    const authorized = requireAuth()
    if (this.data.authorized !== authorized) {
      this.setData({ authorized })
    }
  },
  openWorkspace() {
    openH5('home')
  },
  openSection(event: WechatMiniprogram.TouchEvent) {
    const { target } = event.currentTarget.dataset
    if (isDestination(target)) openH5(target)
  },
})
