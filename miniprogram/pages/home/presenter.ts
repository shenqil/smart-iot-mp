import {
  deviceTypeColor,
  fmtDate,
  fmtDateTime,
  type AppAlarm,
  type AppDeviceSummary,
  type CompanySite,
  type DeviceType,
  type MyCompany,
} from '../../services/api'

const ALARM_LEVELS = ['', '紧急', '重要', '警告', '提示']

export const EMPTY_DISTRIBUTION_RING_STYLE = 'background: #e3ebe3'

export interface CompanyView {
  companyId: number
  name: string
  logo: string
  initial: string
  meta: string
  role: MyCompany['role']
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
