import {
  companyDenyReason,
  fetchDeviceSummary,
  fetchMe,
  fetchMyCompanies,
  fetchUnprocessedAlarmCount,
  fmtDate,
  formatUnprocessedCount,
  resolveActiveCompany,
  updatePassword,
  type MyCompany,
  type Profile,
} from '../../services/api'
import { getNavMetrics } from '../../services/layout'
import {
  openH5,
  redirectToLogin,
  redirectToNoCompany,
  requireAuth,
} from '../../services/navigation'
import {
  clearSessionIfMatches,
  errorMessage,
  RequestError,
  setSelectedCompanyId,
  signOut,
} from '../../services/session'

interface CompanyOptionView {
  companyId: number
  name: string
  logo: string
  initial: string
  subtext: string
  current: boolean
  disabled: boolean
  stateText: string
}

interface ProfileView {
  displayName: string
  initial: string
  phoneText: string
  avatar: string
}

interface CurrentCompanyView {
  companyId: number
  name: string
  logo: string
  initial: string
  roleText: string
  subtext: string
}

const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).{8,64}$/

function roleShortLabel(role: MyCompany['role'] | undefined): string {
  return role === 'admin' ? '管理员' : '成员'
}

function roleLabel(role: MyCompany['role'] | undefined): string {
  return role === 'admin' ? '企业管理员' : '企业成员'
}

function formatCompanySubtext(company: MyCompany): string {
  return `${roleLabel(company.role)}${company.joinedAt ? ` · ${fmtDate(company.joinedAt)} 加入` : ''}`
}

function formatProfileView(me: Profile): ProfileView {
  const displayName = me.nickname || me.username || '我的账号'
  return {
    displayName,
    initial: displayName.slice(0, 1).toUpperCase(),
    phoneText: me.phone || '未填写手机号',
    avatar: me.avatar || '',
  }
}

function formatCurrentCompany(company: MyCompany | null): CurrentCompanyView | null {
  if (!company) return null
  return {
    companyId: company.companyId,
    name: company.name || '当前企业',
    logo: company.logo || '',
    initial: (company.name || '企').slice(0, 1),
    roleText: roleShortLabel(company.role),
    subtext: formatCompanySubtext(company),
  }
}

function buildCompanyOptions(companies: MyCompany[], activeId: number | null) {
  const ordered = [...companies].sort(
    (a, b) => Number(b.companyId === activeId) - Number(a.companyId === activeId),
  )
  const options: CompanyOptionView[] = ordered.map((company) => {
    const current = company.companyId === activeId
    const reason = current ? null : companyDenyReason(company)
    return {
      companyId: company.companyId,
      name: company.name,
      logo: company.logo || '',
      initial: (company.name || '企').slice(0, 1),
      subtext: formatCompanySubtext(company),
      current,
      disabled: Boolean(reason),
      stateText: current ? '当前' : (reason ?? '进入'),
    }
  })
  const canSwitch = companies.some((c) => c.accessible && c.companyId !== activeId)
  return { options, canSwitch }
}

Page({
  data: {
    navTop: 44,
    navRightPadding: 104,
    authorized: false,
    loading: true,
    loadError: '',
    profile: {
      displayName: '我的账号',
      initial: '我',
      phoneText: '未填写手机号',
      avatar: '',
    } as ProfileView,
    currentCompany: null as CurrentCompanyView | null,
    companyOptions: [] as CompanyOptionView[],
    canSwitch: false,

    siteCountText: '—',
    deviceCountText: '—',
    alarmCount: 0,
    alarmCountText: '—',

    switching: false,
    switchingLoading: false,

    passwordSheetVisible: false,
    oldPassword: '',
    newPassword: '',
    confirmPassword: '',
    passwordError: '',
    passwordBusy: false,

    logoutBusy: false,
  },

  companiesRaw: [] as MyCompany[],
  requestSeq: 0,

  onLoad() {
    const { navTop, navRightPadding } = getNavMetrics()
    this.setData({ navTop, navRightPadding })
    if (this.syncAuth()) {
      void this.loadProfile(true)
    }
  },

  onShow() {
    if (!this.syncAuth()) return
    void this.loadProfile(this.data.loading)
  },

  async onPullDownRefresh() {
    if (!this.syncAuth()) {
      wx.stopPullDownRefresh()
      return
    }
    try {
      await this.loadProfile(false)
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
      }
      return true
    }
    return false
  },

  async loadProfile(showLoading: boolean) {
    const seq = ++this.requestSeq
    if (showLoading) {
      this.setData({ loading: true, loadError: '' })
    }
    try {
      const [me, companies] = await Promise.all([fetchMe(), fetchMyCompanies()])
      if (seq !== this.requestSeq) return
      this.companiesRaw = companies
      const active = resolveActiveCompany(companies)
      if (!active) {
        redirectToNoCompany()
        return
      }
      const { options, canSwitch } = buildCompanyOptions(companies, active.companyId)
      this.setData({
        loading: false,
        loadError: '',
        profile: formatProfileView(me),
        currentCompany: formatCurrentCompany(active),
        companyOptions: options,
        canSwitch,
      })
      void this.loadStats(active, seq)
    } catch (error) {
      if (seq !== this.requestSeq) return
      if (this.handleAuthError(error)) return
      this.setData({
        loading: false,
        loadError: errorMessage(error),
      })
    }
  },

  async loadStats(company: MyCompany, seq: number) {
    const [summary, alarm] = await Promise.all([
      fetchDeviceSummary(company.companyId, company.role).catch(() => null),
      fetchUnprocessedAlarmCount(company.companyId, company.role).catch(() => null),
    ])
    if (seq !== this.requestSeq) return
    this.setData({
      siteCountText: summary ? String(summary.siteCount ?? 0) : '—',
      deviceCountText: summary ? String(summary.deviceCount ?? 0) : '—',
      alarmCount: alarm?.count ?? 0,
      alarmCountText: alarm ? formatUnprocessedCount(alarm) : '—',
    })
  },

  retryLoad() {
    void this.loadProfile(true)
  },

  openEditProfile() {
    openH5('profile')
  },

  openSites() {
    openH5('sites')
  },

  openDevices() {
    openH5('device-list')
  },

  openPendingAlarms() {
    openH5('alarm-list', { processed: 'false' })
  },

  openAlarms() {
    openH5('alarm-list')
  },

  openCompanyInfo() {
    if (this.data.currentCompany) {
      openH5('company-info')
    } else {
      void this.openCompanySwitcher()
    }
  },

  openFavorites() {
    openH5('devices', { mode: 'favorites' })
  },

  openRecent() {
    openH5('devices', { mode: 'recent' })
  },

  openOperations() {
    openH5('operations')
  },

  async openCompanySwitcher() {
    this.setData({ switching: true, switchingLoading: true })
    try {
      const companies = await fetchMyCompanies()
      this.companiesRaw = companies
      const active = resolveActiveCompany(companies)
      const { options, canSwitch } = buildCompanyOptions(companies, active?.companyId ?? null)
      this.setData({
        switchingLoading: false,
        currentCompany: formatCurrentCompany(active),
        companyOptions: options,
        canSwitch,
      })
    } catch (error) {
      this.setData({ switchingLoading: false })
      if (this.handleAuthError(error)) return
      wx.showToast({ title: errorMessage(error), icon: 'none' })
    }
  },

  closeCompanySwitcher() {
    this.setData({ switching: false })
  },

  chooseCompany(event: WechatMiniprogram.TouchEvent) {
    const companyId = Number(event.currentTarget.dataset.id)
    const disabled = Boolean(event.currentTarget.dataset.disabled)
    if (disabled || !Number.isSafeInteger(companyId) || companyId <= 0) return

    const currentId = this.data.currentCompany?.companyId ?? null
    if (companyId === currentId) {
      this.setData({ switching: false })
      return
    }

    const picked = this.companiesRaw.find((c) => c.companyId === companyId)
    if (!picked || !picked.accessible) return

    setSelectedCompanyId(companyId)
    const { options, canSwitch } = buildCompanyOptions(this.companiesRaw, companyId)
    this.setData({
      switching: false,
      currentCompany: formatCurrentCompany(picked),
      companyOptions: options,
      canSwitch,
      siteCountText: '—',
      deviceCountText: '—',
      alarmCount: 0,
      alarmCountText: '—',
    })
    void this.loadStats(picked, ++this.requestSeq)
    wx.showToast({ title: `已切换至${picked.name}`, icon: 'none' })
  },

  openPasswordSheet() {
    this.setData({
      passwordSheetVisible: true,
      oldPassword: '',
      newPassword: '',
      confirmPassword: '',
      passwordError: '',
    })
  },

  closePasswordSheet() {
    if (this.data.passwordBusy) return
    this.setData({ passwordSheetVisible: false, passwordError: '' })
  },

  onOldPasswordInput(event: WechatMiniprogram.Input) {
    this.setData({ oldPassword: event.detail.value, passwordError: '' })
  },

  onNewPasswordInput(event: WechatMiniprogram.Input) {
    this.setData({ newPassword: event.detail.value, passwordError: '' })
  },

  onConfirmPasswordInput(event: WechatMiniprogram.Input) {
    this.setData({ confirmPassword: event.detail.value, passwordError: '' })
  },

  async submitPassword() {
    if (this.data.passwordBusy) return
    const { oldPassword, newPassword, confirmPassword } = this.data
    if (!oldPassword) {
      this.setData({ passwordError: '请输入当前密码' })
      return
    }
    if (!PASSWORD_PATTERN.test(newPassword)) {
      this.setData({ passwordError: '新密码需 8–64 个字符，且包含字母和数字' })
      return
    }
    if (confirmPassword !== newPassword) {
      this.setData({ passwordError: '两次输入的新密码不一致' })
      return
    }

    this.setData({ passwordBusy: true, passwordError: '' })
    try {
      const updatedUser = await updatePassword(oldPassword, newPassword)
      if (updatedUser) {
        this.setData({ profile: formatProfileView(updatedUser) })
      }
      this.setData({
        passwordSheetVisible: false,
        oldPassword: '',
        newPassword: '',
        confirmPassword: '',
      })
      wx.showToast({ title: '密码已修改', icon: 'success' })
    } catch (error) {
      if (this.handleAuthError(error)) return
      this.setData({ passwordError: errorMessage(error) })
    } finally {
      this.setData({ passwordBusy: false })
    }
  },

  noop() {
    // 阻止点击弹层内容冒泡到遮罩层
  },

  confirmLogout() {
    if (this.data.logoutBusy) return
    wx.showModal({
      title: '退出登录',
      content: '确认退出当前账号？',
      confirmText: '退出',
      confirmColor: '#c23b2e',
      success: (res) => {
        if (res.confirm) {
          void this.performLogout()
        }
      },
    })
  },

  async performLogout() {
    if (this.data.logoutBusy) return
    this.setData({ logoutBusy: true })
    try {
      await signOut()
      this.setData({ authorized: false })
      redirectToLogin()
    } catch (error) {
      wx.showToast({ title: errorMessage(error), icon: 'none' })
    } finally {
      this.setData({ logoutBusy: false })
    }
  },
})
