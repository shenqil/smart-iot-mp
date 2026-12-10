Component({
  options: {
    styleIsolation: 'apply-shared',
  },
  properties: {
    loading: {
      type: Boolean,
      value: false,
    },
    error: {
      type: String,
      value: '',
    },
    alarms: {
      type: Array,
      value: [],
    },
  },
  methods: {
    onAllTap() {
      this.triggerEvent('alltap')
    },
    onRetry() {
      this.triggerEvent('retry')
    },
    onItemTap(event: WechatMiniprogram.TouchEvent) {
      const id = Number(event.currentTarget.dataset.id)
      this.triggerEvent('itemtap', { id: Number.isSafeInteger(id) && id > 0 ? id : null })
    },
  },
})
