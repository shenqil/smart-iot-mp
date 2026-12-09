import { isDestination, openH5 } from '../../services/navigation'

Page({
  openWorkspace() {
    openH5('home')
  },
  openSection(event: WechatMiniprogram.TouchEvent) {
    const { target } = event.currentTarget.dataset
    if (isDestination(target)) openH5(target)
  },
})
