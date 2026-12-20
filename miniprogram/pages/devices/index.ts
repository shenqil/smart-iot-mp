import {
  fetchAllSites,
  fetchDevices,
  fetchDeviceTypes,
  fetchMe,
  fetchMyCompanies,
  resolveActiveCompany,
  type AppDevice,
  type CompanySite,
  type DeviceType,
  type MyCompany,
} from '../../services/api'
import { getNavMetrics } from '../../services/layout'
import {
  openH5,
  redirectToLogin,
  redirectToNoCompany,
  requireAuth,
} from '../../services/navigation'
import {
  getFavoriteSns,
  recordRecentDevice,
  toggleFavoriteDevice,
} from '../../services/preferences'
import {
  clearSessionIfMatches,
  errorMessage,
  getSelectedCompanyId,
  RequestError,
} from '../../services/session'
import {
  buildDeviceTypeMap,
  buildModalFilterLabels,
  buildSiteOptions,
  buildTypeFilterOptions,
  formatDeviceItem,
  resolveDeviceTypeName,
  type DeviceItemView,
  type FilterOptionView,
  type SiteOptionView,
} from './presenter'

const PAGE_SIZE = 20

Page({
  data: {
    navTop: 44,
    navRightPadding: 104,
    authorized: false,

    bootLoading: true,
    bootError: '',

    subtitleText: '按园区与类型浏览全部设备',
    search: '',
    searchPlaceholder: '搜索设备名称、SN',
    countLineText: '全部园区',
    activeFilterText: '',
    hasActiveModalFilters: false,
    emptyTitle: '当前条件下暂无设备',

    hasSites: false,
    sitesError: false,
    currentSiteName: '',
    selectedSiteKey: '',
    siteOptions: [] as SiteOptionView[],
    siteSheetVisible: false,

    typeOptions: [{ label: '全部', value: '' }] as FilterOptionView[],
    selectedTypeKey: '',
    hasAlarm: false,
    filterSheetVisible: false,

    listLoading: true,
    listError: '',
    loadingMore: false,
    loadMoreError: '',
    hasMore: false,
    devices: [] as DeviceItemView[],
  },

  userId: 0,
  activeCompany: null as MyCompany | null,
  loadedCompanyId: null as number | null,
  lastLoadedAt: 0,
  bootstrapSeq: 0,
  listSeq: 0,

  deviceTypes: [] as DeviceType[],
  typeMap: new Map<number, string>(),
  sites: [] as CompanySite[],
  rawDevices: [] as AppDevice[],
  favoriteSns: new Set<string>(),

  keyword: '',
  selectedSiteId: null as number | null,
  selectedTypeId: null as number | null,
  hasAlarmFilter: false,
  currentPage: 0,
  totalCount: null as number | null,
  searchTimer: null as number | null,

  onLoad() {
    const { navTop, navRightPadding } = getNavMetrics()
    this.setData({ navTop, navRightPadding })
    if (this.syncAuth()) {
      void this.bootstrap(true)
    }
  },

  onShow() {
    if (!this.syncAuth()) return
    const selectedId = getSelectedCompanyId()
    const companyChanged = selectedId !== null && selectedId !== this.loadedCompanyId
    const stale = Date.now() - this.lastLoadedAt > 30_000
    if (companyChanged) {
      void this.bootstrap(true)
    } else if (this.loadedCompanyId === null) {
      void this.bootstrap(true)
    } else if (stale) {
      void this.refreshCurrent()
    } else if (this.activeCompany && this.userId) {
      this.syncFavoritesFromStorage()
    }
  },

  onUnload() {
    this.clearSearchTimer()
  },

  async onPullDownRefresh() {
    if (!this.syncAuth()) {
      wx.stopPullDownRefresh()
      return
    }
    try {
      if (!this.activeCompany) {
        await this.bootstrap(false)
      } else {
        await this.refreshCurrent()
      }
    } finally {
      wx.stopPullDownRefresh()
    }
  },

  onReachBottom() {
    if (this.data.hasMore && !this.data.loadingMore && !this.data.listLoading && !this.data.loadMoreError) {
      void this.loadMore()
    }
  },

  syncAuth(): boolean {
    const authorized = requireAuth('devices')
    if (this.data.authorized !== authorized) {
      this.setData({ authorized })
    }
    return authorized
  },

  handleAuthError(error: unknown): boolean {
    if (error instanceof RequestError && error.status === 401) {
      if (clearSessionIfMatches(error.requestToken)) {
        redirectToLogin('devices', 'expired')
      } else {
        this.lastLoadedAt = 0
      }
      return true
    }
    return false
  },

  clearSearchTimer() {
    if (this.searchTimer !== null) {
      clearTimeout(this.searchTimer)
      this.searchTimer = null
    }
  },

  flushPendingSearch() {
    if (this.searchTimer !== null) {
      clearTimeout(this.searchTimer)
      this.searchTimer = null
      this.keyword = this.data.search.trim()
    }
  },

  syncFavoritesFromStorage() {
    if (!this.activeCompany || !this.userId) return
    this.favoriteSns = getFavoriteSns(this.userId, this.activeCompany.companyId)
    if (this.rawDevices.length) {
      this.setData({
        devices: this.formatDeviceList(this.rawDevices),
      })
    }
  },

  formatDeviceList(list: AppDevice[]): DeviceItemView[] {
    return list.map((d) =>
      formatDeviceItem(
        d,
        resolveDeviceTypeName(d.deviceTypeId, this.typeMap),
        this.favoriteSns.has(d.deviceSn),
      ),
    )
  },

  syncDerivedView(listLoadingOverride?: boolean) {
    const currentSite = this.sites.find((s) => s.id === this.selectedSiteId)
    const currentSiteName = currentSite?.name ?? ''
    const typeName =
      this.selectedTypeId != null ? this.typeMap.get(this.selectedTypeId) : undefined
    const modalLabels = buildModalFilterLabels({
      deviceTypeId: this.selectedTypeId,
      hasAlarm: this.hasAlarmFilter,
      typeName,
    })

    const isLoading = listLoadingOverride ?? this.data.listLoading
    const onlineCount = this.rawDevices.filter((d) => d.online).length
    const subtitleText =
      this.totalCount !== null
        ? `共 ${this.totalCount} 台 · 当前已载入在线 ${onlineCount} 台`
        : '按园区与类型浏览全部设备'

    const countBase = currentSiteName || '全部园区'
    const countLineText =
      this.totalCount !== null && !isLoading ? `${countBase} · ${this.totalCount} 台` : countBase

    const emptyTitle = this.keyword
      ? '没有匹配的设备'
      : currentSiteName
        ? '当前园区暂无设备'
        : '当前条件下暂无设备'

    const searchPlaceholder = currentSiteName ? `搜索「${currentSiteName}」设备` : '搜索设备名称、SN'

    this.setData({
      subtitleText,
      searchPlaceholder,
      countLineText,
      currentSiteName,
      activeFilterText: modalLabels.join(' · '),
      hasActiveModalFilters: modalLabels.length > 0,
      emptyTitle,
    })
  },

  async bootstrap(initial: boolean) {
    const seq = ++this.bootstrapSeq
    ++this.listSeq
    this.clearSearchTimer()
    if (initial) {
      this.setData({ bootLoading: true, bootError: '' })
    }

    let company: MyCompany | null = null
    try {
      const [me, companies, types] = await Promise.all([
        fetchMe().catch(() => null),
        fetchMyCompanies(),
        this.deviceTypes.length
          ? Promise.resolve(this.deviceTypes)
          : fetchDeviceTypes().catch(() => [] as DeviceType[]),
      ])
      if (seq !== this.bootstrapSeq) return

      if (me) {
        this.userId = me.id
      }
      if (types.length) {
        this.deviceTypes = types
        this.typeMap = buildDeviceTypeMap(types)
      }

      company = resolveActiveCompany(companies)
      if (!company) {
        this.activeCompany = null
        this.loadedCompanyId = null
        redirectToNoCompany()
        return
      }

      const switched = this.loadedCompanyId !== company.companyId
      this.activeCompany = company
      this.loadedCompanyId = company.companyId
      this.favoriteSns = this.userId ? getFavoriteSns(this.userId, company.companyId) : new Set()

      if (switched) {
        this.keyword = ''
        this.selectedSiteId = null
        this.selectedTypeId = null
        this.hasAlarmFilter = false
        this.sites = []
        this.rawDevices = []
        this.currentPage = 0
        this.totalCount = null
      }

      this.setData({
        bootLoading: false,
        bootError: '',
        typeOptions: buildTypeFilterOptions(this.deviceTypes),
        ...(switched
          ? {
              search: '',
              selectedSiteKey: '',
              selectedTypeKey: '',
              hasAlarm: false,
              hasSites: false,
              sitesError: false,
              siteOptions: [],
              devices: [],
              listLoading: true,
              listError: '',
              loadingMore: false,
              loadMoreError: '',
              hasMore: false,
            }
          : {}),
      })
      this.syncDerivedView(switched ? true : undefined)
    } catch (error) {
      if (seq !== this.bootstrapSeq) return
      if (this.handleAuthError(error)) return
      this.setData({
        bootLoading: false,
        bootError: errorMessage(error),
      })
      return
    }

    await Promise.all([
      this.loadSites(company, seq),
      this.loadDevicesPage(1, false),
    ])
    if (seq === this.bootstrapSeq) {
      this.lastLoadedAt = Date.now()
    }
  },

  async refreshCurrent() {
    if (!this.activeCompany) return
    this.flushPendingSearch()
    const seq = this.bootstrapSeq
    const company = this.activeCompany
    const tasks: Promise<unknown>[] = [
      this.loadSites(company, seq),
      this.loadDevicesPage(1, false, true),
    ]
    if (!this.userId) {
      tasks.push(
        fetchMe()
          .then((me) => {
            if (seq !== this.bootstrapSeq || !me) return
            this.userId = me.id
            this.syncFavoritesFromStorage()
          })
          .catch(() => null),
      )
    }
    if (!this.deviceTypes.length) {
      tasks.push(
        fetchDeviceTypes()
          .then((types) => {
            if (seq !== this.bootstrapSeq || !types.length) return
            this.deviceTypes = types
            this.typeMap = buildDeviceTypeMap(types)
            this.setData({
              typeOptions: buildTypeFilterOptions(types),
              ...(this.rawDevices.length ? { devices: this.formatDeviceList(this.rawDevices) } : {}),
            })
            this.syncDerivedView()
          })
          .catch(() => null),
      )
    }
    await Promise.all(tasks)
    if (seq === this.bootstrapSeq) {
      this.lastLoadedAt = Date.now()
    }
  },

  async loadSites(company: MyCompany, seq: number) {
    try {
      const records = await fetchAllSites(company.companyId, company.role)
      if (seq !== this.bootstrapSeq) return
      this.sites = records
      const hasSites = records.length > 0
      const siteStillExists =
        this.selectedSiteId === null || records.some((s) => s.id === this.selectedSiteId)
      if (!siteStillExists) {
        this.selectedSiteId = null
        this.rawDevices = []
        this.totalCount = null
      }
      this.setData({
        hasSites,
        sitesError: false,
        siteOptions: hasSites ? buildSiteOptions(records) : [],
        selectedSiteKey: this.selectedSiteId != null ? String(this.selectedSiteId) : '',
        ...(!siteStillExists ? { devices: [], hasMore: false } : {}),
      })
      this.syncDerivedView(!siteStillExists ? true : undefined)
      if (!siteStillExists) {
        void this.loadDevicesPage(1, false)
      }
    } catch (error) {
      if (seq !== this.bootstrapSeq) return
      if (this.handleAuthError(error)) return
      this.setData({ sitesError: true })
    }
  },

  async loadDevicesPage(page: number, append: boolean, silent = false) {
    if (!this.activeCompany) return
    const seq = ++this.listSeq
    const company = this.activeCompany

    if (append) {
      this.setData({ loadingMore: true, loadMoreError: '' })
    } else if (!silent) {
      this.setData({
        listLoading: true,
        listError: '',
        loadMoreError: '',
      })
      this.syncDerivedView(true)
    }

    try {
      const res = await fetchDevices(
        company.companyId,
        {
          page,
          pageSize: PAGE_SIZE,
          siteId: this.selectedSiteId ?? undefined,
          deviceTypeId: this.selectedTypeId ?? undefined,
          hasAlarm: this.hasAlarmFilter || undefined,
          keyword: this.keyword || undefined,
        },
        company.role,
      )
      if (seq !== this.listSeq) return

      const merged = append ? [...this.rawDevices, ...res.records] : res.records
      const deduped = [...new Map(merged.map((d) => [d.deviceSn, d])).values()]
      this.rawDevices = deduped
      this.currentPage = res.page
      this.totalCount = res.totalCount
      const hasMore = res.records.length > 0 && res.page * res.pageSize < res.totalCount

      this.setData({
        listLoading: false,
        listError: '',
        loadingMore: false,
        loadMoreError: '',
        hasMore,
        devices: this.formatDeviceList(deduped),
      })
      this.syncDerivedView(false)
      this.lastLoadedAt = Date.now()
    } catch (error) {
      if (seq !== this.listSeq) return
      if (this.handleAuthError(error)) return
      const msg = errorMessage(error)
      if (append) {
        this.setData({
          loadingMore: false,
          loadMoreError: msg,
        })
      } else {
        this.setData({
          listLoading: false,
          listError: this.rawDevices.length && silent ? '' : msg,
        })
        this.syncDerivedView(false)
        if (this.rawDevices.length && silent) {
          wx.showToast({ title: msg, icon: 'none' })
        }
      }
    }
  },

  loadMore() {
    if (this.data.loadingMore || !this.data.hasMore) return
    void this.loadDevicesPage(this.currentPage + 1, true)
  },

  retryBootstrap() {
    void this.bootstrap(true)
  },

  retrySites() {
    if (!this.activeCompany) return
    this.setData({ sitesError: false })
    void this.loadSites(this.activeCompany, this.bootstrapSeq)
  },

  retryList() {
    void this.loadDevicesPage(1, false)
  },

  onSearchInput(event: WechatMiniprogram.Input) {
    const value = event.detail.value ?? ''
    this.setData({ search: value })
    this.clearSearchTimer()
    this.searchTimer = setTimeout(() => {
      this.searchTimer = null
      const next = value.trim()
      if (next === this.keyword) return
      this.keyword = next
      this.rawDevices = []
      this.totalCount = null
      this.setData({ devices: [], hasMore: false })
      void this.loadDevicesPage(1, false)
    }, 360) as unknown as number
  },

  onSearchConfirm(event: WechatMiniprogram.InputConfirm) {
    this.clearSearchTimer()
    const value = (event.detail.value ?? this.data.search).trim()
    if (value === this.keyword) return
    this.keyword = value
    this.rawDevices = []
    this.totalCount = null
    this.setData({ devices: [], hasMore: false })
    void this.loadDevicesPage(1, false)
  },

  clearSearch() {
    this.clearSearchTimer()
    const changed = this.keyword !== ''
    this.keyword = ''
    this.setData({ search: '' })
    if (changed) {
      this.rawDevices = []
      this.totalCount = null
      this.setData({ devices: [], hasMore: false })
      void this.loadDevicesPage(1, false)
    }
  },

  openSiteSheet() {
    this.setData({ siteSheetVisible: true })
  },

  closeSiteSheet() {
    this.setData({ siteSheetVisible: false })
  },

  selectSite(event: WechatMiniprogram.TouchEvent) {
    const key = String(event.currentTarget.dataset.key ?? '')
    const nextSiteId = key ? Number(key) : null
    this.setData({ siteSheetVisible: false })
    if (nextSiteId === this.selectedSiteId) return

    this.flushPendingSearch()
    this.selectedSiteId = nextSiteId
    this.rawDevices = []
    this.totalCount = null
    this.setData({
      selectedSiteKey: key,
      devices: [],
      hasMore: false,
    })
    this.syncDerivedView(true)
    wx.pageScrollTo({ scrollTop: 0, duration: 0 })
    void this.loadDevicesPage(1, false)
  },

  openFilterSheet() {
    this.setData({ filterSheetVisible: true })
  },

  closeFilterSheet() {
    this.setData({ filterSheetVisible: false })
  },

  selectDeviceType(event: WechatMiniprogram.TouchEvent) {
    const val = String(event.currentTarget.dataset.value ?? '')
    const nextTypeId = val ? Number(val) : null
    if (nextTypeId === this.selectedTypeId) return

    this.flushPendingSearch()
    this.selectedTypeId = nextTypeId
    this.rawDevices = []
    this.totalCount = null
    this.setData({
      selectedTypeKey: val,
      devices: [],
      hasMore: false,
    })
    this.syncDerivedView(true)
    void this.loadDevicesPage(1, false)
  },

  selectHasAlarm(event: WechatMiniprogram.TouchEvent) {
    const val = String(event.currentTarget.dataset.value ?? '')
    const nextHasAlarm = val === 'true'
    if (nextHasAlarm === this.hasAlarmFilter) return

    this.flushPendingSearch()
    this.hasAlarmFilter = nextHasAlarm
    this.rawDevices = []
    this.totalCount = null
    this.setData({
      hasAlarm: nextHasAlarm,
      devices: [],
      hasMore: false,
    })
    this.syncDerivedView(true)
    void this.loadDevicesPage(1, false)
  },

  clearFilters() {
    if (this.selectedTypeId === null && !this.hasAlarmFilter) return
    this.flushPendingSearch()
    this.selectedTypeId = null
    this.hasAlarmFilter = false
    this.rawDevices = []
    this.totalCount = null
    this.setData({
      selectedTypeKey: '',
      hasAlarm: false,
      devices: [],
      hasMore: false,
    })
    this.syncDerivedView(true)
    void this.loadDevicesPage(1, false)
  },

  resetModalFilters() {
    this.setData({ filterSheetVisible: false })
    this.clearFilters()
  },

  resetAllFilters() {
    this.clearSearchTimer()
    this.keyword = ''
    this.selectedTypeId = null
    this.hasAlarmFilter = false
    this.rawDevices = []
    this.totalCount = null
    this.setData({
      search: '',
      selectedTypeKey: '',
      hasAlarm: false,
      devices: [],
      hasMore: false,
    })
    this.syncDerivedView(true)
    void this.loadDevicesPage(1, false)
  },

  toggleFavorite(event: WechatMiniprogram.TouchEvent) {
    if (!this.activeCompany) return
    if (!this.userId) {
      wx.showToast({ title: '正在同步账号信息，请稍后重试', icon: 'none' })
      const seq = this.bootstrapSeq
      void fetchMe()
        .then((me) => {
          if (seq !== this.bootstrapSeq || !me) return
          this.userId = me.id
          this.syncFavoritesFromStorage()
        })
        .catch(() => null)
      return
    }
    const index = Number(event.currentTarget.dataset.index)
    const deviceSn = String(event.currentTarget.dataset.sn ?? '')
    const name = String(event.currentTarget.dataset.name ?? '')
    if (!deviceSn) return

    const { favorite, favoriteSns } = toggleFavoriteDevice(
      this.userId,
      this.activeCompany.companyId,
      {
        deviceSn,
        name,
        siteId: this.selectedSiteId ?? undefined,
      },
    )
    this.favoriteSns = favoriteSns
    if (Number.isInteger(index) && index >= 0 && index < this.data.devices.length) {
      this.setData({ [`devices[${index}].favorite`]: favorite })
    }
    wx.showToast({
      title: favorite ? '已关注设备' : '已取消关注',
      icon: 'none',
      duration: 1200,
    })
  },

  openDeviceDetail(event: WechatMiniprogram.TouchEvent) {
    const deviceSn = String(event.currentTarget.dataset.sn ?? '')
    const name = String(event.currentTarget.dataset.name ?? '')
    if (!deviceSn) return
    if (this.activeCompany && this.userId) {
      recordRecentDevice(this.userId, this.activeCompany.companyId, {
        deviceSn,
        name,
        siteId: this.selectedSiteId ?? undefined,
      })
    }
    openH5('devices', {
      deviceSn,
      siteId: this.selectedSiteId ?? undefined,
    })
  },

  noop() {
    // 阻止点击弹层内容冒泡到遮罩层
  },
})
