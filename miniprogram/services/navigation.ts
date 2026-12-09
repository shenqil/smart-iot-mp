import { getSession } from './session'

export const HOME_PAGE = '/pages/home/index'
export const LOGIN_PAGE = '/pages/login/index'

export const destinations = {
  home: '业务工作台',
  devices: '设备',
  alarms: '告警',
  map: '天地图',
  operations: '运维',
  me: '账号管理',
} as const

export type Destination = keyof typeof destinations

export function isDestination(value: unknown): value is Destination {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(destinations, value)
}

export function h5Page(target: Destination) {
  return `/pages/webview/index?target=${target}`
}

export function loginPage(target?: Destination) {
  return target ? `${LOGIN_PAGE}?target=${target}` : LOGIN_PAGE
}

let redirectingToLogin = false

export function redirectToLogin(target?: Destination) {
  if (redirectingToLogin) return
  redirectingToLogin = true
  wx.reLaunch({
    url: loginPage(target),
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

export function openH5(target: Destination) {
  if (!requireAuth(target)) return
  wx.navigateTo({ url: h5Page(target) })
}
