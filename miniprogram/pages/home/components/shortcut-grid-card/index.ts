export type ShortcutKey = 'favorites' | 'recent' | 'map' | 'operations'

Component({
  options: {
    styleIsolation: 'apply-shared',
  },
  data: {
    shortcuts: [
      { key: 'favorites', icon: 'star', label: '我的关注' },
      { key: 'recent', icon: 'time', label: '最近访问' },
      { key: 'map', icon: 'location', label: '天地图' },
      { key: 'operations', icon: 'file-paste', label: '操作记录' },
    ] as Array<{ key: ShortcutKey; icon: string; label: string }>,
  },
  methods: {
    onWorkbenchTap() {
      this.triggerEvent('workbenchtap')
    },
    onShortcutTap(event: WechatMiniprogram.TouchEvent) {
      const key = event.currentTarget.dataset.key as ShortcutKey | undefined
      if (key) {
        this.triggerEvent('shortcuttap', { key })
      }
    },
  },
})
