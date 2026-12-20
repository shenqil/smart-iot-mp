import type { AppDevice, CompanySite, DeviceType } from '../../services/api'

export interface DeviceItemView {
  deviceSn: string
  name: string
  subtext: string
  iconName: string
  tileBg: string
  statusText: string
  statusTone: 'online' | 'offline' | 'fault'
  inactive: boolean
  favorite: boolean
}

export interface FilterOptionView {
  value: string
  label: string
}

export interface SiteOptionView {
  id: number | null
  key: string
  name: string
  addressText: string
}

export function deviceTileStyle(typeName: string): { iconName: string; tileBg: string } {
  if (/视频|摄像/.test(typeName)) {
    return { iconName: 'video-camera', tileBg: 'linear-gradient(150deg, #60a5fa, #2563eb)' }
  }
  if (/气象/.test(typeName)) {
    return { iconName: 'sunny', tileBg: 'linear-gradient(150deg, #38bdf8, #0284c7)' }
  }
  if (/温室/.test(typeName)) {
    return { iconName: 'sensors', tileBg: 'linear-gradient(150deg, #fbbf24, #f97316)' }
  }
  if (/灌溉|水肥/.test(typeName)) {
    return { iconName: 'rain-medium', tileBg: 'linear-gradient(150deg, #2dd4bf, #0d9488)' }
  }
  if (/控制|阀/.test(typeName)) {
    return { iconName: 'control-platform', tileBg: 'linear-gradient(150deg, #a78bfa, #7c3aed)' }
  }
  if (/墒情|土壤/.test(typeName)) {
    return { iconName: 'tree-round-dot', tileBg: 'linear-gradient(150deg, #34d399, #059669)' }
  }
  return { iconName: 'device', tileBg: 'linear-gradient(150deg, #34d399, #0b7a58)' }
}

export function resolveDeviceTypeName(
  deviceTypeId: number | null | undefined,
  typesMap: Map<number, string>,
): string {
  if (deviceTypeId == null) return '未分类'
  return typesMap.get(deviceTypeId) ?? `类型 ${deviceTypeId}`
}

export function formatDeviceItem(
  device: AppDevice,
  typeName: string,
  favorite: boolean,
): DeviceItemView {
  const { iconName, tileBg } = deviceTileStyle(typeName)
  let statusText = '未知'
  let statusTone: DeviceItemView['statusTone'] = 'offline'
  if (device.onlineState === 'fault') {
    statusText = '故障'
    statusTone = 'fault'
  } else if (device.online === true) {
    statusText = '在线'
    statusTone = 'online'
  } else if (device.online === false) {
    statusText = '离线'
    statusTone = 'offline'
  }

  return {
    deviceSn: device.deviceSn,
    name: device.name || device.deviceSn,
    subtext: `${typeName} · ${device.deviceSn}`,
    iconName,
    tileBg,
    statusText,
    statusTone,
    inactive: device.status !== 'active',
    favorite,
  }
}

export function buildDeviceTypeMap(types: DeviceType[]): Map<number, string> {
  const map = new Map<number, string>()
  for (const t of types) {
    map.set(t.id, t.name)
  }
  return map
}

export function buildTypeFilterOptions(types: DeviceType[]): FilterOptionView[] {
  return [
    { label: '全部', value: '' },
    ...types.map((t) => ({ label: t.name, value: String(t.id) })),
  ]
}

export function buildSiteOptions(sites: CompanySite[]): SiteOptionView[] {
  return [
    { id: null, key: '', name: '全部园区', addressText: '查看企业下全部设备' },
    ...sites.map((site) => ({
      id: site.id,
      key: String(site.id),
      name: site.name,
      addressText: [site.city, site.district, site.address].filter(Boolean).join(' ') || '',
    })),
  ]
}

export function buildModalFilterLabels(params: {
  deviceTypeId: number | null
  hasAlarm: boolean
  typeName?: string
}): string[] {
  const labels: string[] = []
  if (params.deviceTypeId != null) {
    labels.push(params.typeName || '类型')
  }
  if (params.hasAlarm) {
    labels.push('有告警')
  }
  return labels
}
