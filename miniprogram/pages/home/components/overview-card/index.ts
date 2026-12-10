Component({
  options: {
    styleIsolation: 'apply-shared',
  },
  properties: {
    company: {
      type: Object,
      value: null,
    },
    loading: {
      type: Boolean,
      value: false,
    },
    error: {
      type: String,
      value: '',
    },
    stale: {
      type: Boolean,
      value: false,
    },
    hasSummary: {
      type: Boolean,
      value: false,
    },
    siteCount: {
      type: Number,
      value: 0,
    },
    deviceCount: {
      type: Number,
      value: 0,
    },
    alarmCountText: {
      type: String,
      value: '—',
    },
  },
  methods: {
    onCompanyTap() {
      this.triggerEvent('companytap')
    },
    onSitesTap() {
      this.triggerEvent('sitestap')
    },
    onDevicesTap() {
      this.triggerEvent('devicestap')
    },
    onAlarmsTap() {
      this.triggerEvent('alarmstap')
    },
    onRetry() {
      this.triggerEvent('retry')
    },
  },
})
