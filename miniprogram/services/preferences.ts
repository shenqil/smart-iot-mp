const PREF_STORAGE_KEY = 'smart-iot.device-preferences.v1'

export interface DeviceBookmark {
  deviceSn: string
  name: string
  siteId?: number
}

interface PreferenceEntry {
  favorites: DeviceBookmark[]
  recent: DeviceBookmark[]
}

type PreferenceStore = Record<string, PreferenceEntry>

function prefKey(userId: number, companyId: number): string {
  return `${userId}:${companyId}`
}

function readStore(): PreferenceStore {
  try {
    const raw = wx.getStorageSync(PREF_STORAGE_KEY)
    if (raw && typeof raw === 'object') {
      return raw as PreferenceStore
    }
  } catch {
    // 忽略读取异常
  }
  return {}
}

function writeStore(store: PreferenceStore) {
  try {
    wx.setStorageSync(PREF_STORAGE_KEY, store)
  } catch {
    // 忽略写入异常
  }
}

export function getFavoriteSns(userId: number, companyId: number): Set<string> {
  const entry = readStore()[prefKey(userId, companyId)]
  const list = Array.isArray(entry?.favorites) ? entry.favorites : []
  return new Set(list.map((d) => d.deviceSn))
}

export function toggleFavoriteDevice(
  userId: number,
  companyId: number,
  device: DeviceBookmark,
): { favorite: boolean; favoriteSns: Set<string> } {
  const store = readStore()
  const key = prefKey(userId, companyId)
  const entry = store[key] ?? { favorites: [], recent: [] }
  const favorites = Array.isArray(entry.favorites) ? entry.favorites : []
  const exists = favorites.some((d) => d.deviceSn === device.deviceSn)
  const nextFavorites = exists
    ? favorites.filter((d) => d.deviceSn !== device.deviceSn)
    : [...favorites, device]

  store[key] = {
    favorites: nextFavorites,
    recent: Array.isArray(entry.recent) ? entry.recent : [],
  }
  writeStore(store)

  return {
    favorite: !exists,
    favoriteSns: new Set(nextFavorites.map((d) => d.deviceSn)),
  }
}

export function recordRecentDevice(userId: number, companyId: number, device: DeviceBookmark) {
  const store = readStore()
  const key = prefKey(userId, companyId)
  const entry = store[key] ?? { favorites: [], recent: [] }
  const recent = Array.isArray(entry.recent) ? entry.recent : []
  store[key] = {
    favorites: Array.isArray(entry.favorites) ? entry.favorites : [],
    recent: [device, ...recent.filter((d) => d.deviceSn !== device.deviceSn)].slice(0, 20),
  }
  writeStore(store)
}
