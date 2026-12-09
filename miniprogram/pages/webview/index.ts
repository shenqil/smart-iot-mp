import { H5_ORIGIN } from '../../config'
import {
  destinations,
  isDestination,
  redirectToLogin,
  type Destination,
} from '../../services/navigation'
import { getSession } from '../../services/session'

const FORWARDED_QUERY_KEYS = [
  'companyId',
  'siteId',
  'alarmId',
  'deviceId',
  'mode',
  'tab',
  'status',
  'severity',
] as const

Page({
  data: {
    url: '',
    target: null as Destination | null,
    query: {} as Record<string, string>,
    error: '',
  },
  onLoad(options: Record<string, string | undefined>) {
    const { target } = options
    if (!isDestination(target)) {
      this.setData({ error: '该业务入口不可用' })
      return
    }
    const query: Record<string, string> = {}
    for (const key of FORWARDED_QUERY_KEYS) {
      const value = options[key]
      if (value) query[key] = value
    }
    this.setData({ target, query })
    wx.setNavigationBarTitle({ title: destinations[target] })
    this.open()
  },
  open() {
    const { target, query } = this.data
    if (!target) return
    const session = getSession()
    if (!session) {
      redirectToLogin(target)
      return
    }
    const params: string[] = [`target=${encodeURIComponent(target)}`]
    for (const key of Object.keys(query)) {
      const val = query[key]
      if (val) params.push(`${encodeURIComponent(key)}=${encodeURIComponent(val)}`)
    }
    const fragment = `token=${encodeURIComponent(session.token)}&expiresAt=${encodeURIComponent(session.expiresAt)}`
    this.setData({
      url: `${H5_ORIGIN}/h5/handoff?${params.join('&')}#${fragment}`,
      error: '',
    })
  },
  onLoadError() {
    this.setData({ url: '', error: '页面无法加载，请检查网络后重试。' })
  },
})
