import { H5_ORIGIN } from '../config'
import { getSelectedCompanyId, getSession, type Session } from './session'

export const HOME_PAGE = '/pages/home/index'
export const DEVICES_TAB_PAGE = '/pages/devices/index'
export const GIS_TAB_PAGE = '/pages/gis/index'
export const PROFILE_PAGE = '/pages/profile/index'
export const LOGIN_PAGE = '/pages/login/index'
export const NO_COMPANY_PAGE = '/pages/no-company/index'

export const destinations = {
  home: '业务工作台',
  sites: '园区',
  devices: '设备',
  'device-list': '设备列表',
  alarms: '告警',
  'alarm-list': '告警记录',
  map: 'GIS 地图',
  operations: '操作记录',
  me: '账号管理',
  profile: '个人资料',
  'company-info': '企业资料',
  'device-info': '设备资料',
} as const

export type Destination = keyof typeof destinations

export const H5_PARAM_KEYS = [
  'companyId',
  'siteId',
  'alarmId',
  'deviceId',
  'deviceSn',
  'deviceTypeId',
  'mode',
  'tab',
  'status',
  'severity',
  'processed',
] as const

export interface H5Params {
  companyId?: number
  siteId?: number
  alarmId?: number
  deviceId?: number
  deviceSn?: string
  deviceTypeId?: number
  mode?: string
  tab?: string
  status?: string
  severity?: string
  processed?: string
}

export function isDestination(value: unknown): value is Destination {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(destinations, value)
}

export function buildH5HandoffUrl(
  target: Destination,
  session: Session,
  query: Record<string, string | number | undefined> = {},
): string {
  const params: string[] = [`target=${encodeURIComponent(target)}`]
  const resolved: Record<string, string | number | undefined> = {
    ...query,
    companyId: query.companyId ?? getSelectedCompanyId() ?? undefined,
  }
  for (const key of H5_PARAM_KEYS) {
    const val = resolved[key]
    if (val !== undefined && val !== '') {
      params.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(val))}`)
    }
  }
  const fragment = `token=${encodeURIComponent(session.token)}&expiresAt=${encodeURIComponent(session.expiresAt)}`
  return `${H5_ORIGIN}/h5/handoff?${params.join('&')}#${fragment}`
}

export function h5Page(target: Destination, params: H5Params = {}) {
  const query: string[] = [`target=${encodeURIComponent(target)}`]
  const resolved: H5Params = {
    ...params,
    companyId: params.companyId ?? getSelectedCompanyId() ?? undefined,
  }
  for (const key of H5_PARAM_KEYS) {
    const value = resolved[key]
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

let redirectingToNoCompany = false

export function redirectToNoCompany() {
  if (redirectingToNoCompany) return
  redirectingToNoCompany = true
  wx.reLaunch({
    url: NO_COMPANY_PAGE,
    complete() {
      redirectingToNoCompany = false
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
