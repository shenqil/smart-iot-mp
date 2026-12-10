import {
  fetchDeviceSummary,
  fetchDeviceTypes,
  fetchMyCompanies,
  fetchRecentUnprocessedAlarms,
  fetchSites,
  fetchSiteSummary,
  fetchUnprocessedAlarmCount,
  formatUnprocessedCount,
  resolveActiveCompany,
  type DeviceType,
  type MyCompany,
} from '../../services/api'
import { openH5, redirectToLogin, requireAuth } from '../../services/navigation'
import { clearSessionIfMatches, errorMessage, getSelectedCompanyId, RequestError } from '../../services/session'
import type { ShortcutKey } from './components/shortcut-grid-card/index'
import {
  buildDistribution,
  EMPTY_DISTRIBUTION_RING_STYLE,
  formatAlarms,
  formatCompanyView,
  formatSites,
  type AlarmItem,
  type CompanyView,
  type DistributionItem,
  type SiteItem,
} from './presenter'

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
      })
    }

    let company: MyCompany | null = null
    try {
      const companies = await fetchMyCompanies()
      if (seq !== this.requestSeq) return
      company = resolveActiveCompany(companies)
      if (!company) {
        this.activeCompany = null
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
      this.activeCompany = company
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
    openH5('devices')
  },

  openDeviceType(event: WechatMiniprogram.CustomEvent<{ deviceTypeId: number | null }>) {
    const deviceTypeId = event.detail?.deviceTypeId
    if (typeof deviceTypeId === 'number' && Number.isSafeInteger(deviceTypeId) && deviceTypeId > 0) {
      openH5('devices', { deviceTypeId })
    } else {
      openH5('devices')
    }
  },

  openAlarms() {
    openH5('alarms')
  },

  openAlarmDetail(event: WechatMiniprogram.CustomEvent<{ id: number | null }>) {
    const alarmId = event.detail?.id
    if (typeof alarmId === 'number' && Number.isSafeInteger(alarmId) && alarmId > 0) {
      openH5('alarms', { alarmId })
    } else {
      openH5('alarms')
    }
  },

  openSiteDetail(event: WechatMiniprogram.CustomEvent<{ id: number | null }>) {
    const siteId = event.detail?.id
    if (typeof siteId === 'number' && Number.isSafeInteger(siteId) && siteId > 0) {
      openH5('sites', { siteId })
    } else {
      openH5('sites')
    }
  },

  handleShortcutTap(event: WechatMiniprogram.CustomEvent<{ key: ShortcutKey }>) {
    switch (event.detail?.key) {
      case 'favorites':
        openH5('devices', { mode: 'favorites' })
        break
      case 'recent':
        openH5('devices', { mode: 'recent' })
        break
      case 'map':
        openH5('map')
        break
      case 'operations':
        openH5('operations')
        break
    }
  },

  goProfile() {
    wx.switchTab({ url: '/pages/profile/index' })
  },
})
