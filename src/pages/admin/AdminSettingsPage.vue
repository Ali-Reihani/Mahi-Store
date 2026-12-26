<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useLocaleStore } from '../../stores/locale'
import { usePricingStore } from '../../stores/pricing'
import { supabase } from '../../services/supabase'

interface PaymentSettings {
  bank_name: string
  account_holder: string
  card_number: string
  iban: string
}

interface DeadlineSettings {
  reminder_after_hours: number
  cancel_after_hours: number
}

const locale = useLocaleStore()
const pricing = usePricingStore()
const exchangeRate = ref(pricing.tryToToman)
const serviceFeePercent = ref(pricing.serviceFeePercent)
const serviceFeeFixedTry = ref(pricing.serviceFeeFixedTry)
const shippingPerKg = ref(pricing.shippingPerKgTry)
const payment = ref<PaymentSettings>({ bank_name: '', account_holder: '', card_number: '', iban: '' })
const deadlines = ref<DeadlineSettings>({ reminder_after_hours: 24, cancel_after_hours: 48 })
const saved = ref(false)
const error = ref('')
const paymentError = ref('')
const paymentSaved = ref(false)
const deadlineError = ref('')
const deadlineSaved = ref(false)
const loading = ref(false)

onMounted(async () => {
  if (!supabase) return
  loading.value = true
  try {
    const [paymentResult, deadlineResult] = await Promise.all([
      supabase.from('payment_settings').select('bank_name,account_holder,card_number,iban').eq('id', true).single(),
      supabase.from('order_deadline_settings').select('reminder_after_hours,cancel_after_hours').eq('id', true).single(),
      pricing.load(),
    ])
    if (paymentResult.error) throw paymentResult.error
    if (deadlineResult.error) throw deadlineResult.error
    payment.value = paymentResult.data
    deadlines.value = deadlineResult.data
    exchangeRate.value = pricing.tryToToman
    serviceFeePercent.value = pricing.serviceFeePercent
    serviceFeeFixedTry.value = pricing.serviceFeeFixedTry
    shippingPerKg.value = pricing.shippingPerKgTry
  } catch (reason) {
    console.error('Unable to load administrator settings.', reason)
    error.value = reason instanceof Error ? reason.message : locale.t('settingsNotSaved')
  } finally {
    loading.value = false
  }
})

async function saveSettings() {
  saved.value = false
  error.value = ''
  if (!Number.isFinite(exchangeRate.value) || exchangeRate.value <= 0
    || !Number.isFinite(serviceFeePercent.value) || serviceFeePercent.value < 0 || serviceFeePercent.value > 100
    || !Number.isFinite(serviceFeeFixedTry.value) || serviceFeeFixedTry.value < 0
    || !Number.isFinite(shippingPerKg.value) || shippingPerKg.value < 0) {
    error.value = locale.t('invalidPricing')
    return
  }
  try {
    await pricing.save({
      tryToToman: exchangeRate.value,
      serviceFeePercent: serviceFeePercent.value,
      serviceFeeFixedTry: serviceFeeFixedTry.value,
      shippingPerKgTry: shippingPerKg.value,
    })
    saved.value = true
  } catch (reason) {
    console.error('Unable to save administrator pricing.', reason)
    error.value = reason instanceof Error ? reason.message : locale.t('settingsNotSaved')
  }
}

async function savePaymentSettings() {
  paymentSaved.value = false
  paymentError.value = ''
  if (!payment.value.card_number.trim() && !payment.value.iban.trim()) {
    paymentError.value = locale.t('paymentAccountRequired')
    return
  }
  if (!supabase) {
    paymentError.value = locale.t('supabaseNotice')
    return
  }
  try {
    const { data, error: saveError } = await supabase.from('payment_settings')
      .update({ ...payment.value, updated_at: new Date().toISOString() })
      .eq('id', true).select('id').single()
    if (saveError) throw saveError
    if (!data) throw new Error(locale.t('settingsNotSaved'))
    paymentSaved.value = true
  } catch (reason) {
    console.error('Unable to save bank transfer details.', reason)
    paymentError.value = reason instanceof Error ? reason.message : locale.t('settingsNotSaved')
  }
}

async function saveDeadlines() {
  deadlineSaved.value = false
  deadlineError.value = ''
  if (!Number.isInteger(deadlines.value.reminder_after_hours) || deadlines.value.reminder_after_hours < 1
    || !Number.isInteger(deadlines.value.cancel_after_hours)
    || deadlines.value.cancel_after_hours <= deadlines.value.reminder_after_hours) {
    deadlineError.value = locale.t('invalidDeadlineSettings')
    return
  }
  if (!supabase) {
    deadlineError.value = locale.t('supabaseNotice')
    return
  }
  try {
    const { data, error: saveError } = await supabase.from('order_deadline_settings')
      .update({ ...deadlines.value, updated_at: new Date().toISOString() })
      .eq('id', true).select('id').single()
    if (saveError) throw saveError
    if (!data) throw new Error(locale.t('settingsNotSaved'))
    deadlineSaved.value = true
  } catch (reason) {
    console.error('Unable to save payment deadlines.', reason)
    deadlineError.value = reason instanceof Error ? reason.message : locale.t('settingsNotSaved')
  }
}
</script>

<template>
  <div>
    <span class="eyebrow">{{ locale.t('configuration') }}</span>
    <h1 class="section-title">{{ locale.t('settings') }}</h1>
    <p v-if="loading" class="muted" role="status">{{ locale.t('loading') }}</p>
    <section class="summary-card pricing-settings-card">
      <h2>{{ locale.t('priceConfiguration') }}</h2>
      <p class="muted">{{ locale.t('pricingPrototypeNotice') }}</p>
      <form class="pricing-settings-form" @submit.prevent="saveSettings">
        <label class="field">
          <span>{{ locale.t('exchangeRate') }}</span>
          <input v-model.number="exchangeRate" type="number" min="1" step="1" required />
        </label>
        <label class="field">
          <span>{{ locale.t('serviceFeePercent') }}</span>
          <input v-model.number="serviceFeePercent" type="number" min="0" max="100" step="0.1" required />
        </label>
        <label class="field">
          <span>{{ locale.t('serviceFeeFixed') }}</span>
          <input v-model.number="serviceFeeFixedTry" type="number" min="0" step="1" required />
        </label>
        <label class="field">
          <span>{{ locale.t('shippingPerKg') }}</span>
          <input v-model.number="shippingPerKg" type="number" min="0" step="1" required />
        </label>
        <p v-if="saved" class="notice" role="status">{{ locale.t('settingsSaved') }}</p>
        <p v-if="error" class="notice" role="alert">{{ error }}</p>
        <button class="button button-primary" type="submit">{{ locale.t('saveSettings') }}</button>
      </form>
    </section>

    <section class="summary-card" style="margin-top:16px">
      <h2>{{ locale.t('bankTransferDetails') }}</h2>
      <form class="pricing-settings-form" @submit.prevent="savePaymentSettings">
        <label class="field"><span>{{ locale.t('bankName') }}</span><input v-model="payment.bank_name" required /></label>
        <label class="field"><span>{{ locale.t('accountHolder') }}</span><input v-model="payment.account_holder" required /></label>
        <label class="field"><span>{{ locale.t('cardNumber') }}</span><input v-model="payment.card_number" inputmode="numeric" autocomplete="off" /></label>
        <label class="field"><span>IBAN</span><input v-model="payment.iban" autocomplete="off" /></label>
        <p v-if="paymentSaved" class="notice" role="status">{{ locale.t('bankSettingsSaved') }}</p>
        <p v-if="paymentError" class="notice" role="alert">{{ paymentError }}</p>
        <button class="button button-primary" type="submit">{{ locale.t('saveBankDetails') }}</button>
      </form>
    </section>

    <section class="summary-card" style="margin-top:16px">
      <h2>{{ locale.t('deadlineSettings') }}</h2>
      <form class="pricing-settings-form" @submit.prevent="saveDeadlines">
        <label class="field"><span>{{ locale.t('reminderAfterHours') }}</span><input v-model.number="deadlines.reminder_after_hours" type="number" min="1" step="1" required /></label>
        <label class="field"><span>{{ locale.t('cancelAfterHours') }}</span><input v-model.number="deadlines.cancel_after_hours" type="number" min="2" step="1" required /></label>
        <p v-if="deadlineSaved" class="notice" role="status">{{ locale.t('deadlineSettingsSaved') }}</p>
        <p v-if="deadlineError" class="notice" role="alert">{{ deadlineError }}</p>
        <button class="button button-primary" type="submit">{{ locale.t('saveDeadlineSettings') }}</button>
      </form>
    </section>

    <section class="summary-card" style="margin-top:16px">
      <h2>Supabase</h2>
      <p class="muted">{{ locale.t('supabaseNotice') }}</p>
    </section>
  </div>
</template>
