import {
  fetchDeviceSummary,
  fetchDeviceTypes,
  fetchIpWeather,
  fetchMe,
  fetchMyCompanies,
  fetchRecentUnprocessedAlarms,
  fetchSites,
  fetchSiteSummary,
  fetchSiteWeather,
  fetchUnprocessedAlarmCount,
  formatUnprocessedCount,
  resolveActiveCompany,
  type CompanySite,
  type DeviceType,
  type MyCompany,
} from '../../services/api'
import { getNavMetrics } from '../../services/layout'
import {
  GIS_TAB_PAGE,
  openH5,
  redirectToLogin,
  redirectToNoCompany,
  requireAuth,
} from '../../services/navigation'
import { clearSessionIfMatches, errorMessage, getSelectedCompanyId, RequestError } from '../../services/session'
import {
  buildDistribution,
  EMPTY_DISTRIBUTION_RING_STYLE,
  formatAlarms,
  formatCompanyView,
  formatSites,
  formatWeatherView,
  getGreeting,
  type AlarmItem,
  type CompanyView,
  type DistributionItem,
  type SiteItem,
  type WeatherView,
} from './presenter'

Page({
  data: {
    navTop: 44,
    navRightPadding: 104,
    greetingText: getGreeting(),
    userName: '',
    authorized: false,
    bootLoading: true,
    bootError: '',
    company: null as CompanyView | null,

    weather: null as WeatherView | null,

    summaryLoading: true,
    summaryError: '',
    summaryStale: false,
    hasSummary: false,
    siteCount: 0,
    deviceCount: 0,
    alarmCount: 0,
    alarmCountText: '—',

    distributionTotal: 0,
    distributionRingStyle: EMPTY_DISTRIBUTION_RING_STYLE,
    distributionItems: [] as DistributionItem[],

    alarmsLoading: true,
    alarmsError: '',
    alarms: [] as AlarmItem[],

    sitesLoading: true,
    sitesError: '',
    sites: [] as SiteItem[],
  },

  activeCompany: null as MyCompany | null,
  loadedCompanyId: null as number | null,
  lastLoadedAt: 0,
  requestSeq: 0,
  deviceTypesCache: [] as DeviceType[],

  onLoad() {
    const { navTop, navRightPadding } = getNavMetrics()
    this.setData({ navTop, navRightPadding, greetingText: getGreeting() })
    if (this.syncAuth()) {
      void this.loadAll(true)
    }
  },

  onShow() {
    this.setData({ greetingText: getGreeting() })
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
      })
    }

    let company: MyCompany | null = null
    try {
      const [me, companies] = await Promise.all([
        fetchMe().catch(() => null),
        fetchMyCompanies(),
      ])
      if (seq !== this.requestSeq) return
      if (me) {
        this.setData({ userName: me.nickname || me.username || '' })
      }
      company = resolveActiveCompany(companies)
      if (!company) {
        this.activeCompany = null
        this.loadedCompanyId = null
        redirectToNoCompany()
        return
      }
      const companyView = formatCompanyView(company)
      const switched = this.loadedCompanyId !== company.companyId
      this.activeCompany = company
      this.loadedCompanyId = company.companyId
      this.setData({
        bootLoading: false,
        bootError: '',
        company: companyView,
        ...(switched
          ? {
              hasSummary: false,
              summaryLoading: true,
              summaryError: '',
              summaryStale: false,
              alarmCount: 0,
              alarmCountText: '—',
              distributionTotal: 0,
              distributionRingStyle: EMPTY_DISTRIBUTION_RING_STYLE,
              distributionItems: [],
              alarmsLoading: true,
              alarmsError: '',
              alarms: [],
              sitesLoading: true,
              sitesError: '',
              sites: [],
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
    const sitesPromise = this.loadSites(active, seq)
    await Promise.all([
      this.loadSummary(active, seq),
      this.loadAlarmCount(active, seq),
      this.loadAlarms(active, seq),
      sitesPromise.then((records) => this.loadWeather(records, seq)),
    ])
    if (seq === this.requestSeq) {
      this.lastLoadedAt = Date.now()
    }
  },

  async loadWeather(siteRecords: CompanySite[], seq: number) {
    const fallbackSite = siteRecords.find(
      (s) =>
        s.latitude != null &&
        s.longitude != null &&
        Number.isFinite(s.latitude) &&
        Number.isFinite(s.longitude) &&
        (s.latitude !== 0 || s.longitude !== 0),
    )
    try {
      const data = await fetchIpWeather()
      if (seq !== this.requestSeq) return
      const view = formatWeatherView(data, fallbackSite?.name)
      if (view) {
        this.setData({ weather: view })
        return
      }
    } catch {
      // IP 天气失败时尝试按园区坐标兜底
    }
    if (fallbackSite && fallbackSite.latitude != null && fallbackSite.longitude != null) {
      try {
        const data = await fetchSiteWeather(fallbackSite.latitude, fallbackSite.longitude)
        if (seq !== this.requestSeq) return
        const view = formatWeatherView(data, fallbackSite.name)
        if (view) {
          this.setData({ weather: view })
          return
        }
      } catch {
        // 园区天气同样失败，静默隐藏天气卡片
      }
    }
    if (seq === this.requestSeq && this.data.weather !== null) {
      this.setData({ weather: null })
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
      this.setData({
        alarmCount: count.count ?? 0,
        alarmCountText: formatUnprocessedCount(count),
      })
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

  async loadSites(company: MyCompany, seq: number): Promise<CompanySite[]> {
    if (!this.data.sites.length) {
      this.setData({ sitesLoading: true, sitesError: '' })
    }
    try {
      const records = await fetchSites(company.companyId, 6, company.role)
      if (seq !== this.requestSeq) return []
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
      return records
    } catch (error) {
      if (seq !== this.requestSeq) return []
      if (this.handleAuthError(error)) return []
      this.setData({
        sitesLoading: false,
        sitesError: errorMessage(error),
      })
      return []
    }
  },

  retryAll() {
    void this.loadAll(true)
  },

  retrySummary() {
    if (!this.activeCompany) return
    void this.loadSummary(this.activeCompany, this.requestSeq)
  },

  retryAlarms() {
    if (!this.activeCompany) return
    void this.loadAlarms(this.activeCompany, this.requestSeq)
  },

  retrySites() {
    if (!this.activeCompany) return
    void this.loadSites(this.activeCompany, this.requestSeq)
  },

  openCompanyInfo() {
    openH5('company-info')
  },

  openSites() {
    openH5('sites')
  },

  openDevices() {
    openH5('device-list')
  },

  openDeviceType(event: WechatMiniprogram.TouchEvent) {
    const raw = event.currentTarget.dataset.typeId
    const deviceTypeId = raw === '' || raw === null || raw === undefined ? null : Number(raw)
    if (deviceTypeId !== null && Number.isSafeInteger(deviceTypeId) && deviceTypeId > 0) {
      openH5('device-list', { deviceTypeId })
    } else {
      openH5('device-list')
    }
  },

  openAlarms() {
    openH5('alarm-list', { processed: 'false' })
  },

  openAlarmDetail(event: WechatMiniprogram.TouchEvent) {
    const alarmId = Number(event.currentTarget.dataset.id)
    if (Number.isSafeInteger(alarmId) && alarmId > 0) {
      openH5('alarms', { alarmId })
    } else {
      openH5('alarm-list')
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

  openGisTab() {
    wx.switchTab({ url: GIS_TAB_PAGE })
  },

  openOperations() {
    openH5('operations')
  },
})
