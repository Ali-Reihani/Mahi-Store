import { defineStore } from 'pinia'
import { supabase } from '../services/supabase'

export interface PricingSettings {
  tryToToman: number
  serviceFeePercent: number
  serviceFeeFixedTry: number
  shippingPerKgTry: number
  rateUpdatedAt: string
}

export const usePricingStore = defineStore('pricing', {
  state: (): PricingSettings & { loadError: string; loading: boolean } => ({
    tryToToman: 6000,
    serviceFeePercent: 0,
    serviceFeeFixedTry: 0,
    shippingPerKgTry: 0,
    rateUpdatedAt: new Date().toISOString(),
    loadError: '',
    loading: Boolean(supabase),
  }),
  actions: {
    async load() {
      if (!supabase) return
      this.loading = true
      try {
        const [rateResult, settingsResult] = await Promise.all([
          supabase.from('exchange_rates')
            .select('try_to_toman,effective_at')
            .eq('is_current', true)
            .single(),
          supabase.from('store_settings')
            .select('service_fee_model,service_fee_percent,service_fee_fixed_try,shipping_per_kg_try')
            .eq('id', true)
            .single(),
        ])
        if (rateResult.error) {
          this.loadError = rateResult.error.message
          throw rateResult.error
        }
        if (settingsResult.error) {
          this.loadError = settingsResult.error.message
          throw settingsResult.error
        }
        this.tryToToman = Number(rateResult.data.try_to_toman)
        this.serviceFeePercent = ['percent', 'mixed'].includes(settingsResult.data.service_fee_model)
          ? Number(settingsResult.data.service_fee_percent)
          : 0
        this.serviceFeeFixedTry = ['fixed', 'mixed'].includes(settingsResult.data.service_fee_model)
          ? Number(settingsResult.data.service_fee_fixed_try)
          : 0
        this.shippingPerKgTry = Number(settingsResult.data.shipping_per_kg_try)
        this.rateUpdatedAt = rateResult.data.effective_at
        this.loadError = ''
      } catch (error) {
        this.loadError = error instanceof Error ? error.message : String(error)
        throw error
      } finally {
        this.loading = false
      }
    },
    async save(settings: Omit<PricingSettings, 'rateUpdatedAt'>) {
      if (!supabase) throw new Error('Pricing settings are unavailable.')
      const { error } = await supabase.rpc('save_store_pricing', {
        p_try_to_toman: settings.tryToToman,
        p_service_fee_percent: settings.serviceFeePercent,
        p_service_fee_fixed_try: settings.serviceFeeFixedTry,
        p_shipping_per_kg_try: settings.shippingPerKgTry,
      })
      if (error) throw new Error('Pricing settings were not saved.', { cause: error })

      this.tryToToman = settings.tryToToman
      this.serviceFeePercent = settings.serviceFeePercent
      this.serviceFeeFixedTry = settings.serviceFeeFixedTry
      this.shippingPerKgTry = settings.shippingPerKgTry
      this.rateUpdatedAt = new Date().toISOString()
    },
  },
})
