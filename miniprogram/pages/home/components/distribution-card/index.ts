Component({
  options: {
    styleIsolation: 'apply-shared',
  },
  properties: {
    loading: {
      type: Boolean,
      value: false,
    },
    hasSummary: {
      type: Boolean,
      value: false,
    },
    total: {
      type: Number,
      value: 0,
    },
    ringStyle: {
      type: String,
      value: 'background: #e3ebe3',
    },
    items: {
      type: Array,
      value: [],
    },
  },
  methods: {
    onAllTap() {
      this.triggerEvent('alltap')
    },
    onItemTap(event: WechatMiniprogram.TouchEvent) {
      const raw = event.currentTarget.dataset.typeId
      const parsed = typeof raw === 'number' ? raw : Number(raw)
      const deviceTypeId =
        raw !== null && raw !== undefined && raw !== '' && Number.isSafeInteger(parsed) && parsed > 0
          ? parsed
          : null
      this.triggerEvent('itemtap', { deviceTypeId })
    },
  },
})
