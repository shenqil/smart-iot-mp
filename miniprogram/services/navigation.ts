import { getSelectedCompanyId, getSession } from './session'

export const HOME_PAGE = '/pages/home/index'
export const LOGIN_PAGE = '/pages/login/index'

export const destinations = {
  home: '业务工作台',
  sites: '园区',
  devices: '设备',
  alarms: '告警',
  map: '天地图',
  operations: '操作记录',
  me: '账号管理',
  profile: '个人资料',
  'company-info': '企业资料',
  'device-info': '设备资料',
} as const

export type Destination = keyof typeof destinations

export interface H5Params {
  companyId?: number
  siteId?: number
  alarmId?: number
  deviceId?: number
  mode?: string
  tab?: string
  status?: string
  severity?: string
}

export function isDestination(value: unknown): value is Destination {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(destinations, value)
}

export function h5Page(target: Destination, params: H5Params = {}) {
  const query: string[] = [`target=${encodeURIComponent(target)}`]
  const companyId = params.companyId ?? getSelectedCompanyId() ?? undefined
  const entries: Array<[string, string | number | undefined]> = [
    ['companyId', companyId],
    ['siteId', params.siteId],
    ['alarmId', params.alarmId],
    ['deviceId', params.deviceId],
    ['mode', params.mode],
    ['tab', params.tab],
    ['status', params.status],
    ['severity', params.severity],
  ]
  for (const [key, value] of entries) {
    if (value !== undefined && value !== '') {
      query.push(`${key}=${encodeURIComponent(String(value))}`)
    }
  }
  return `/pages/webview/index?${query.join('&')}`
}

export function loginPage(target?: Destination, reason?: 'expired' | 'unauthorized') {
  const query: string[] = []
  if (target) query.push(`target=${encodeURIComponent(target)}`)
  if (reason) query.push(`reason=${encodeURIComponent(reason)}`)
  return query.length ? `${LOGIN_PAGE}?${query.join('&')}` : LOGIN_PAGE
}

let redirectingToLogin = false

export function redirectToLogin(target?: Destination, reason?: 'expired' | 'unauthorized') {
  if (redirectingToLogin) return
  redirectingToLogin = true
  wx.reLaunch({
    url: loginPage(target, reason),
    complete() {
      redirectingToLogin = false
    },
  })
}

export function requireAuth(target?: Destination): boolean {
  if (getSession()) return true
  redirectToLogin(target)
  return false
}

export function openH5(target: Destination, params?: H5Params) {
  if (!requireAuth(target)) return
  wx.navigateTo({ url: h5Page(target, params) })
}
