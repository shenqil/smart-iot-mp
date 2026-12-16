import {
  deviceTypeColor,
  fmtDate,
  fmtDateTime,
  type AppAlarm,
  type AppDeviceSummary,
  type CompanySite,
  type DeviceType,
  type MyCompany,
  type WeatherData,
} from '../../services/api'

const ALARM_LEVELS = ['', '紧急', '重要', '警告', '提示']

export const EMPTY_DISTRIBUTION_RING_STYLE = 'background: rgba(9, 95, 70, 0.12)'

export interface CompanyView {
  companyId: number
  name: string
  logo: string
  initial: string
  meta: string
  role: MyCompany['role']
}

export interface WeatherView {
  temp: string
  weather: string
  humidityText: string
  windText: string
  region: string
  timeText: string
  iconName: string
  tileBg: string
}

export interface DistributionItem {
  key: string
  deviceTypeId: number | null
  label: string
  count: number
  percent: string
  color: string
}

export interface AlarmItem {
  id: number
  level: number
  levelText: string
  description: string
  subtitle: string
}

export interface SiteItem {
  id: number
  name: string
  coverImage: string
  addressText: string
  summaryText: string
}

export function getGreeting(): string {
  const h = new Date().getHours()
  if (h < 12) return '上午好'
  if (h < 18) return '下午好'
  return '晚上好'
}

export function formatCompanyView(company: MyCompany): CompanyView {
  const role = company.role === 'admin' ? '管理员' : '成员'
  const status = company.status === 'active' ? '正常' : '已停用'
  const expiry = company.expiredAt ? `有效期至 ${fmtDate(company.expiredAt)}` : '长期有效'
  return {
    companyId: company.companyId,
    name: company.name || '当前企业',
    logo: company.logo || '',
    initial: (company.name || '企').slice(0, 1),
    meta: `${role} · ${status} · ${expiry}`,
    role: company.role,
  }
}

export function formatWeatherView(data: WeatherData | null | undefined, fallbackSiteName?: string): WeatherView | null {
  if (!data || typeof data.weather !== 'string' || !data.weather.trim() || !Number.isFinite(data.temperature)) {
    return null
  }
  const text = data.weather.trim()
  let iconName = 'sunny'
  let tileBg = 'linear-gradient(150deg, #ffbe4d, #f5821f)'
  if (/雷/.test(text)) {
    iconName = 'thunder'
    tileBg = 'linear-gradient(150deg, #7d6be0, #4b38a8)'
  } else if (/雪|冰雹/.test(text)) {
    iconName = 'cloud'
    tileBg = 'linear-gradient(150deg, #8fd3f4, #4f9ec4)'
  } else if (/雨/.test(text)) {
    iconName = 'rain'
    tileBg = 'linear-gradient(150deg, #4fa8e8, #2266b8)'
  } else if (/雾|霾|沙|尘/.test(text)) {
    iconName = 'fog'
    tileBg = 'linear-gradient(150deg, #9fb4ae, #68807a)'
  } else if (/多云/.test(text)) {
    iconName = 'cloud'
    tileBg = 'linear-gradient(150deg, #56c2f6, #1f8ad8)'
  } else if (/阴/.test(text)) {
    iconName = 'cloud'
    tileBg = 'linear-gradient(150deg, #7fb3c8, #4d7f96)'
  }

  const region =
    [data.city, data.district].filter(Boolean).join(' · ') || data.province || fallbackSiteName || '当前位置'
  const windText = [data.windDirection, data.windPower].filter(Boolean).join(' ')
  const temp = String(Math.round(data.temperature))
  const humidityText = Number.isFinite(data.humidity) ? `湿度 ${Math.round(data.humidity)}%` : ''
  const timeText = data.updateTime ? `${data.stale ? '缓存 · ' : ''}${data.updateTime.slice(-5)} 更新` : ''

  return {
    temp,
    weather: text,
    humidityText,
    windText,
    region,
    timeText,
    iconName,
    tileBg,
  }
}

export function buildDistribution(stats: AppDeviceSummary, types: DeviceType[]) {
  const total = stats.deviceCount ?? 0
  const byId = new Map<number, DeviceType>()
  for (const t of types) byId.set(t.id, t)

  const sorted = [...(stats.deviceTypes ?? [])].sort((a, b) => b.count - a.count)
  let cursor = 0
  const gradientStops: string[] = []
  const items: DistributionItem[] = sorted.map((entry) => {
    const color = deviceTypeColor(entry.deviceTypeId)
    const start = cursor
    cursor += total > 0 ? (entry.count / total) * 100 : 0
    gradientStops.push(`${color} ${start.toFixed(2)}% ${cursor.toFixed(2)}%`)
    const label =
      entry.deviceTypeId == null
        ? '未分类'
        : (byId.get(entry.deviceTypeId)?.name ?? `类型 ${entry.deviceTypeId}`)
    const percent = total > 0 ? `${Math.round((entry.count / total) * 100)}%` : '0%'
    return {
      key: String(entry.deviceTypeId ?? 'none'),
      deviceTypeId: entry.deviceTypeId,
      label,
      count: entry.count,
      percent,
      color,
    }
  })

  return {
    distributionTotal: total,
    distributionRingStyle:
      total > 0 && gradientStops.length
        ? `background: conic-gradient(${gradientStops.join(', ')})`
        : EMPTY_DISTRIBUTION_RING_STYLE,
    distributionItems: items,
  }
}

export function formatAlarms(records: AppAlarm[]): AlarmItem[] {
  return records.map((alarm) => ({
    id: alarm.id,
    level: alarm.level,
    levelText: ALARM_LEVELS[alarm.level] ?? '告警',
    description: alarm.description || '设备告警',
    subtitle: `${alarm.deviceName} · ${fmtDateTime(alarm.lastAlarmAt)}`,
  }))
}

export function formatSites(records: CompanySite[]): SiteItem[] {
  return records.slice(0, 6).map((site) => ({
    id: site.id,
    name: site.name,
    coverImage: site.coverImage || '',
    addressText: [site.city, site.district, site.address].filter(Boolean).join(' ') || '园区资料待完善',
    summaryText: '正在加载设备统计',
  }))
}
