import {
  deviceTypeColor,
  fetchDeviceSummary,
  fetchDeviceTypes,
  fetchMyCompanies,
  fetchRecentUnprocessedAlarms,
  fetchSites,
  fetchSiteSummary,
  fetchUnprocessedAlarmCount,
  fmtDate,
  fmtDateTime,
  formatUnprocessedCount,
  resolveActiveCompany,
  type AppAlarm,
  type AppDeviceSummary,
  type CompanySite,
  type DeviceType,
  type MyCompany,
} from '../../services/api'
import { openH5, redirectToLogin, requireAuth } from '../../services/navigation'
import { clearSessionIfMatches, errorMessage, getSelectedCompanyId, RequestError } from '../../services/session'

const ALARM_LEVELS = ['', '紧急', '重要', '警告', '提示']

interface CompanyView {
  companyId: number
  name: string
  logo: string
  initial: string
  meta: string
  role: MyCompany['role']
}

interface DistributionItem {
  key: string
  label: string
  count: number
  percent: string
  color: string
}

interface AlarmItem {
  id: number
  level: number
  levelText: string
  description: string
  subtitle: string
}

interface SiteItem {
  id: number
  name: string
  coverImage: string
  addressText: string
  summaryText: string
}

function formatCompanyView(company: MyCompany): CompanyView {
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

function buildDistribution(stats: AppDeviceSummary, types: DeviceType[]) {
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
        : 'background: #e3ebe3',
    distributionPrimary: items.slice(0, 5),
    distributionExtra: items.slice(5),
  }
}

function formatAlarms(records: AppAlarm[]): AlarmItem[] {
  return records.map((alarm) => ({
    id: alarm.id,
    level: alarm.level,
    levelText: ALARM_LEVELS[alarm.level] ?? '告警',
    description: alarm.description || '设备告警',
    subtitle: `${alarm.deviceName} · ${fmtDateTime(alarm.lastAlarmAt)}`,
  }))
}

function formatSites(records: CompanySite[]): SiteItem[] {
  return records.slice(0, 6).map((site) => ({
    id: site.id,
    name: site.name,
    coverImage: site.coverImage || '',
    addressText: [site.city, site.district, site.address].filter(Boolean).join(' ') || '园区资料待完善',
    summaryText: '正在加载设备统计',
  }))
}

Page({
  data: {
    authorized: false,
    bootLoading: true,
    bootError: '',
    noCompany: false,
    company: null as CompanyView | null,

    summaryLoading: true,
    summaryError: '',
    summaryStale: false,
    hasSummary: false,
    siteCount: 0,
    deviceCount: 0,
    alarmCountText: '—',

    distributionTotal: 0,
    distributionRingStyle: 'background: #e3ebe3',
    distributionPrimary: [] as DistributionItem[],
    distributionExtra: [] as DistributionItem[],
    showMoreTypes: false,

    alarmsLoading: true,
    alarmsError: '',
    alarms: [] as AlarmItem[],

    sitesLoading: true,
    sitesError: '',
    sites: [] as SiteItem[],
  },

  loadedCompanyId: null as number | null,
  lastLoadedAt: 0,
  requestSeq: 0,
  deviceTypesCache: [] as DeviceType[],

  onLoad() {
    if (this.syncAuth()) {
      void this.loadAll(true)
    }
  },

  onShow() {
    if (!this.syncAuth()) return
    const selectedId = getSelectedCompanyId()
    const companyChanged = selectedId !== null && selectedId !== this.loadedCompanyId
    const stale = Date.now() - this.lastLoadedAt > 30_000
    if (companyChanged) {
      void this.loadAll(true)
    } else if (this.loadedCompanyId === null || stale) {
      void this.loadAll(this.loadedCompanyId === null)
    }
  },

  async onPullDownRefresh() {
    if (!this.syncAuth()) {
      wx.stopPullDownRefresh()
      return
    }
    try {
      await this.loadAll(false)
    } finally {
      wx.stopPullDownRefresh()
    }
  },

  syncAuth(): boolean {
    const authorized = requireAuth()
    if (this.data.authorized !== authorized) {
      this.setData({ authorized })
    }
    return authorized
  },

  handleAuthError(error: unknown): boolean {
    if (error instanceof RequestError && error.status === 401) {
      if (clearSessionIfMatches(error.requestToken)) {
        redirectToLogin(undefined, 'expired')
      } else {
        this.lastLoadedAt = 0
      }
      return true
    }
    return false
  },

  async loadAll(initial: boolean) {
    const seq = ++this.requestSeq
    if (initial) {
      this.setData({
        bootLoading: true,
        bootError: '',
        noCompany: false,
        showMoreTypes: false,
      })
    }

    let company: MyCompany | null = null
    try {
      const companies = await fetchMyCompanies()
      if (seq !== this.requestSeq) return
      company = resolveActiveCompany(companies)
      if (!company) {
        this.loadedCompanyId = null
        this.lastLoadedAt = Date.now()
        this.setData({
          bootLoading: false,
          bootError: '',
          noCompany: true,
          company: null,
        })
        return
      }
      const companyView = formatCompanyView(company)
      const switched = this.loadedCompanyId !== company.companyId
      this.loadedCompanyId = company.companyId
      this.setData({
        bootLoading: false,
        bootError: '',
        noCompany: false,
        company: companyView,
        ...(switched
          ? {
              hasSummary: false,
              summaryLoading: true,
              summaryError: '',
              summaryStale: false,
              alarmCountText: '—',
              alarmsLoading: true,
              alarmsError: '',
              alarms: [],
              sitesLoading: true,
              sitesError: '',
              sites: [],
              showMoreTypes: false,
            }
          : {}),
      })
    } catch (error) {
      if (seq !== this.requestSeq) return
      if (this.handleAuthError(error)) return
      this.setData({
        bootLoading: false,
        bootError: errorMessage(error),
      })
      return
    }

    const active = company
    await Promise.all([
      this.loadSummary(active, seq),
      this.loadAlarmCount(active, seq),
      this.loadAlarms(active, seq),
      this.loadSites(active, seq),
    ])
    if (seq === this.requestSeq) {
      this.lastLoadedAt = Date.now()
    }
  },

  async loadSummary(company: MyCompany, seq: number) {
    if (!this.data.hasSummary) {
      this.setData({ summaryLoading: true, summaryError: '' })
    }
    try {
      const typesPromise = this.deviceTypesCache.length
        ? Promise.resolve(this.deviceTypesCache)
        : fetchDeviceTypes().catch(() => [] as DeviceType[])
      const [stats, types] = await Promise.all([
        fetchDeviceSummary(company.companyId, company.role),
        typesPromise,
      ])
      if (seq !== this.requestSeq) return
      if (types.length) this.deviceTypesCache = types
      const dist = buildDistribution(stats, this.deviceTypesCache)
      this.setData({
        summaryLoading: false,
        summaryError: '',
        summaryStale: false,
        hasSummary: true,
        siteCount: stats.siteCount ?? 0,
        deviceCount: stats.deviceCount ?? 0,
        ...dist,
      })
    } catch (error) {
      if (seq !== this.requestSeq) return
      if (this.handleAuthError(error)) return
      this.setData({
        summaryLoading: false,
        summaryError: this.data.hasSummary ? '' : errorMessage(error),
        summaryStale: this.data.hasSummary,
      })
    }
  },

  async loadAlarmCount(company: MyCompany, seq: number) {
    try {
      const count = await fetchUnprocessedAlarmCount(company.companyId, company.role)
      if (seq !== this.requestSeq) return
      this.setData({ alarmCountText: `${formatUnprocessedCount(count)} 条` })
    } catch (error) {
      if (seq !== this.requestSeq) return
      this.handleAuthError(error)
    }
  },

  async loadAlarms(company: MyCompany, seq: number) {
    if (!this.data.alarms.length) {
      this.setData({ alarmsLoading: true, alarmsError: '' })
    }
    try {
      const records = await fetchRecentUnprocessedAlarms(company.companyId, 3, company.role)
      if (seq !== this.requestSeq) return
      this.setData({
        alarmsLoading: false,
        alarmsError: '',
        alarms: formatAlarms(records),
      })
    } catch (error) {
      if (seq !== this.requestSeq) return
      if (this.handleAuthError(error)) return
      this.setData({
        alarmsLoading: false,
        alarmsError: errorMessage(error),
      })
    }
  },

  async loadSites(company: MyCompany, seq: number) {
    if (!this.data.sites.length) {
      this.setData({ sitesLoading: true, sitesError: '' })
    }
    try {
      const records = await fetchSites(company.companyId, 6, company.role)
      if (seq !== this.requestSeq) return
      const items = formatSites(records)
      this.setData({
        sitesLoading: false,
        sitesError: '',
        sites: items,
      })
      void Promise.all(
        items.map(async (site, index) => {
          try {
            const summary = await fetchSiteSummary(company.companyId, site.id, company.role)
            if (seq !== this.requestSeq) return
            this.setData({ [`sites[${index}].summaryText`]: `设备 ${summary.deviceCount} 台` })
          } catch {
            if (seq !== this.requestSeq) return
            this.setData({ [`sites[${index}].summaryText`]: '统计暂不可用' })
          }
        }),
      )
    } catch (error) {
      if (seq !== this.requestSeq) return
      if (this.handleAuthError(error)) return
      this.setData({
        sitesLoading: false,
        sitesError: errorMessage(error),
      })
    }
  },

  retryAll() {
    void this.loadAll(true)
  },

  retrySummary() {
    const company = this.data.company
    if (!company) return
    void this.loadSummary(
      {
        companyId: company.companyId,
        name: company.name,
        logo: company.logo,
        role: company.role,
        status: 'active',
        accessible: true,
        manageable: company.role === 'admin',
        expiredAt: null,
        joinedAt: '',
      },
      this.requestSeq,
    )
  },

  retryAlarms() {
    const company = this.data.company
    if (!company) return
    void this.loadAlarms(
      {
        companyId: company.companyId,
        name: company.name,
        logo: company.logo,
        role: company.role,
        status: 'active',
        accessible: true,
        manageable: company.role === 'admin',
        expiredAt: null,
        joinedAt: '',
      },
      this.requestSeq,
    )
  },

  retrySites() {
    const company = this.data.company
    if (!company) return
    void this.loadSites(
      {
        companyId: company.companyId,
        name: company.name,
        logo: company.logo,
        role: company.role,
        status: 'active',
        accessible: true,
        manageable: company.role === 'admin',
        expiredAt: null,
        joinedAt: '',
      },
      this.requestSeq,
    )
  },

  toggleMoreTypes() {
    this.setData({ showMoreTypes: !this.data.showMoreTypes })
  },

  openCompanyInfo() {
    openH5('company-info')
  },

  openSites() {
    openH5('sites')
  },

  openDevices() {
    openH5('devices')
  },

  openAlarms() {
    openH5('alarms')
  },

  openAlarmDetail(event: WechatMiniprogram.TouchEvent) {
    const alarmId = Number(event.currentTarget.dataset.id)
    if (Number.isSafeInteger(alarmId) && alarmId > 0) {
      openH5('alarms', { alarmId })
    } else {
      openH5('alarms')
    }
  },

  openSiteDetail(event: WechatMiniprogram.TouchEvent) {
    const siteId = Number(event.currentTarget.dataset.id)
    if (Number.isSafeInteger(siteId) && siteId > 0) {
      openH5('sites', { siteId })
    } else {
      openH5('sites')
    }
  },

  openFavorites() {
    openH5('devices', { mode: 'favorites' })
  },

  openRecent() {
    openH5('devices', { mode: 'recent' })
  },

  openMap() {
    openH5('map')
  },

  openOperations() {
    openH5('operations')
  },

  goProfile() {
    wx.switchTab({ url: '/pages/profile/index' })
  },
})
