export interface NavMetrics {
  statusBarHeight: number
  navTop: number
  navRightPadding: number
}

let cachedMetrics: NavMetrics | null = null

/** 计算自定义透明导航栏所需的顶部安全距与右侧胶囊避让宽度 */
export function getNavMetrics(): NavMetrics {
  if (cachedMetrics) return cachedMetrics

  let statusBarHeight = 20
  let windowWidth = 375
  try {
    const win = wx.getWindowInfo()
    if (typeof win.statusBarHeight === 'number' && win.statusBarHeight > 0) {
      statusBarHeight = win.statusBarHeight
    }
    if (typeof win.windowWidth === 'number' && win.windowWidth > 0) {
      windowWidth = win.windowWidth
    }
  } catch {
    // 兼容旧基础库兜底
  }

  let navTop = statusBarHeight + 12
  let navRightPadding = 104
  try {
    const menu = wx.getMenuButtonBoundingClientRect()
    if (menu && menu.top > 0 && menu.height > 0) {
      navTop = Math.max(statusBarHeight + 6, menu.top - 2)
      const rightEdge = windowWidth - menu.left
      if (rightEdge > 60 && rightEdge < windowWidth * 0.5) {
        navRightPadding = Math.ceil(rightEdge + 12)
      }
    }
  } catch {
    // PC 端或异常环境使用兜底值
  }

  cachedMetrics = { statusBarHeight, navTop, navRightPadding }
  return cachedMetrics
}
