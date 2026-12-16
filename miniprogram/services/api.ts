import {
  apiRequest,
  getSelectedCompanyId,
  saveSession,
  setSelectedCompanyId,
} from './session'

export interface Profile {
  id: number
  username: string
  nickname: string
  phone: string | null
  avatar: string
  status: 'active' | 'inactive'
  systemRole: 'admin' | 'none'
  createdAt: string
}

export interface MyCompany {
  companyId: number
  name: string
  logo: string
  role: 'admin' | 'user'
  status: 'active' | 'inactive'
  accessible: boolean
  manageable: boolean
  expiredAt: string | null
  joinedAt: string
}

export interface AppDeviceTypeCount {
  deviceTypeId: number | null
  count: number
}

export interface AppDeviceSummary {
  siteCount: number
  deviceCount: number
  deviceTypes: AppDeviceTypeCount[]
}

export interface UnprocessedAlarmCount {
  count: number
  capped: boolean
}

export interface AppAlarm {
  id: number
  deviceId: number
  deviceName: string
  deviceSn: string
  level: number
  description: string
  lastAlarmAt: string
  processed: boolean
  type: 'threshold' | 'online' | 'offline' | 'fault' | 'relay_failed'
}

export interface AppAlarmPage {
  hasMore: boolean
  nextCursor?: string
  records: AppAlarm[]
}

export interface CompanySite {
  id: number
  companyId: number
  name: string
  coverImage: string
  province: string
  city: string
  district: string
  address: string
  latitude?: number | null
  longitude?: number | null
  status: 'active' | 'inactive' | 'under_construction'
}

export interface WeatherData {
  temperature: number
  humidity: number
  weather: string
  windDirection?: string
  windPower?: string
  province?: string
  city?: string
  district?: string
  updateTime?: string
  stale?: boolean
}

export interface SiteSummary {
  deviceCount: number
}

export interface DeviceType {
  id: number
  name: string
  iconUrl: string
  sort: number
}

interface PageResult<T> {
  page: number
  pageSize: number
  totalCount: number
  records: T[] | null
}

function buildQuery(params: Record<string, string | number | boolean | undefined>): string {
  const parts: string[] = []
  for (const key of Object.keys(params)) {
    const val = params[key]
    if (val === undefined || val === '') continue
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(val))}`)
  }
  return parts.length ? `?${parts.join('&')}` : ''
}

function companyHeaders(companyId: number, role?: MyCompany['role']): Record<string, string> {
  const headers: Record<string, string> = { 'X-Company-ID': String(companyId) }
  if (role) headers['X-Company-Role'] = role
  return headers
}

export function fetchMe(): Promise<Profile> {
  return apiRequest<Profile>('GET', '/api/v1/auth/me')
}

export async function fetchMyCompanies(): Promise<MyCompany[]> {
  const result = await apiRequest<MyCompany[] | null>('GET', '/api/v1/auth/companies')
  return result ?? []
}

export async function updatePassword(oldPassword: string, newPassword: string): Promise<Profile | null> {
  const result = await apiRequest<{ token: string; expiresAt: string; user?: Profile }>(
    'PUT',
    '/api/v1/auth/me/password',
    { data: { oldPassword, newPassword } },
  )
  if (result.token) {
    saveSession(result.token, result.expiresAt ?? '')
  }
  return result.user ?? null
}

export function fetchDeviceSummary(companyId: number, role?: MyCompany['role']): Promise<AppDeviceSummary> {
  return apiRequest<AppDeviceSummary>('GET', '/api/v1/app/devices/summary', {
    headers: companyHeaders(companyId, role),
  })
}

export function fetchUnprocessedAlarmCount(
  companyId: number,
  role?: MyCompany['role'],
): Promise<UnprocessedAlarmCount> {
  return apiRequest<UnprocessedAlarmCount>('GET', '/api/v1/app/alarms/unprocessed-count', {
    headers: companyHeaders(companyId, role),
  })
}

export async function fetchRecentUnprocessedAlarms(
  companyId: number,
  pageSize = 3,
  role?: MyCompany['role'],
): Promise<AppAlarm[]> {
  const query = buildQuery({ processed: 'false', pageSize })
  const page = await apiRequest<AppAlarmPage>('GET', `/api/v1/app/alarms${query}`, {
    headers: companyHeaders(companyId, role),
  })
  return page.records ?? []
}

export async function fetchSites(
  companyId: number,
  pageSize = 6,
  role?: MyCompany['role'],
): Promise<CompanySite[]> {
  const query = buildQuery({ page: 1, pageSize, sort: 'name' })
  const page = await apiRequest<PageResult<CompanySite>>('GET', `/api/v1/app/sites${query}`, {
    headers: companyHeaders(companyId, role),
  })
  return page.records ?? []
}

export function fetchSiteSummary(
  companyId: number,
  siteId: number,
  role?: MyCompany['role'],
): Promise<SiteSummary> {
  return apiRequest<SiteSummary>('GET', `/api/v1/app/sites/${siteId}/summary`, {
    headers: companyHeaders(companyId, role),
  })
}

export async function fetchDeviceTypes(): Promise<DeviceType[]> {
  const query = buildQuery({ page: 1, pageSize: 100, sort: 'sort' })
  const page = await apiRequest<PageResult<DeviceType>>('GET', `/api/v1/common/device-types${query}`)
  return page.records ?? []
}

export function fetchIpWeather(): Promise<WeatherData> {
  return apiRequest<WeatherData>('GET', '/api/v1/common/weather', { timeout: 6000 })
}

export function fetchSiteWeather(lat: number, lng: number): Promise<WeatherData> {
  const query = buildQuery({ lat, lng })
  return apiRequest<WeatherData>('GET', `/api/v1/common/weather${query}`, { timeout: 6000 })
}

export function resolveActiveCompany(companies: MyCompany[]): MyCompany | null {
  const savedId = getSelectedCompanyId()
  const matched =
    (savedId ? companies.find((c) => c.accessible && c.companyId === savedId) : undefined) ??
    companies.find((c) => c.accessible) ??
    null
  if (matched && matched.companyId !== savedId) {
    setSelectedCompanyId(matched.companyId)
  }
  return matched
}

export function companyDenyReason(company: MyCompany): string | null {
  if (company.status !== 'active') return '已停用'
  if (!company.accessible) return '已过期'
  return null
}

export function formatUnprocessedCount(c: UnprocessedAlarmCount): string {
  return c.capped || c.count > 99 ? '99+' : String(c.count)
}

const DEVICE_TYPE_PALETTE = ['#147d64', '#63aa8a', '#5e91b8', '#b4a66a', '#8e8db7', '#d09b79', '#7eaaa8']
const UNCLASSIFIED_COLOR = '#a5b6a9'

export function deviceTypeColor(deviceTypeId: number | null): string {
  if (deviceTypeId == null) return UNCLASSIFIED_COLOR
  return DEVICE_TYPE_PALETTE[Math.abs(deviceTypeId) % DEVICE_TYPE_PALETTE.length] ?? UNCLASSIFIED_COLOR
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null
  const normalized = value.includes(' ') && !value.includes('T') ? value.replace(' ', 'T') : value
  const date = new Date(normalized)
  return Number.isNaN(date.getTime()) ? null : date
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n)
}

/** 按 Asia/Shanghai (UTC+8) 格式化日期 */
export function fmtDate(value: string | null | undefined): string {
  const date = parseDate(value)
  if (!date) return '—'
  const shanghai = new Date(date.getTime() + 8 * 60 * 60 * 1000)
  const y = shanghai.getUTCFullYear()
  const m = pad2(shanghai.getUTCMonth() + 1)
  const d = pad2(shanghai.getUTCDate())
  return `${y}-${m}-${d}`
}

/** 按 Asia/Shanghai (UTC+8) 格式化日期时间 */
export function fmtDateTime(value: string | null | undefined): string {
  const date = parseDate(value)
  if (!date) return '—'
  const shanghai = new Date(date.getTime() + 8 * 60 * 60 * 1000)
  const y = shanghai.getUTCFullYear()
  const m = pad2(shanghai.getUTCMonth() + 1)
  const d = pad2(shanghai.getUTCDate())
  const hh = pad2(shanghai.getUTCHours())
  const mm = pad2(shanghai.getUTCMinutes())
  return `${y}-${m}-${d} ${hh}:${mm}`
}
