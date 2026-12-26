<script setup lang="ts">
import { ref } from 'vue'
import { supabase } from '../services/supabase'
import { useLocaleStore } from '../stores/locale'
import { formatNumber } from '../utils/currency'
import { logErrorCodeMessage } from '../utils/errorLogging'
import { orderProgress, orderStatusLabelFa, orderStatusView } from '../utils/orderStatus'
import type { OrderRecord, OrderStatusChange } from '../types/order'

const locale = useLocaleStore()
const code = ref('')
const order = ref<OrderRecord | null>(null)
const history = ref<OrderStatusChange[]>([])
const searched = ref(false)
const loading = ref(false)
const error = ref('')

async function trackOrder() {
  searched.value = false
  order.value = null
  history.value = []
  error.value = ''
  if (!supabase) {
    error.value = 'اطلاعات پیگیری سفارش در دسترس نیست.'
    searched.value = true
    return
  }
  loading.value = true
  try {
    const result = await supabase.from('orders').select('*')
      .eq('order_number', code.value.trim().toUpperCase()).maybeSingle()
    if (result.error) throw result.error
    if (result.data) {
      order.value = result.data as OrderRecord
      const historyResult = await supabase.from('order_status_history').select('*')
        .eq('order_id', result.data.id).order('changed_at')
      if (historyResult.error) throw historyResult.error
      history.value = historyResult.data as OrderStatusChange[]
    }
    searched.value = true
  } catch (reason) {
    logErrorCodeMessage('Unable to track the order.', reason)
    error.value = 'پیگیری سفارش انجام نشد. لطفاً کد سفارش را بررسی کنید.'
    searched.value = true
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <section class="section">
    <div class="container tracking-container">
      <span class="eyebrow">{{ locale.t('orderTracking') }}</span>
      <h1 class="section-title">{{ locale.t('trackOrder') }}</h1>
      <form class="summary-card tracking-form" @submit.prevent="trackOrder">
        <label class="field">
          <span>{{ locale.t('trackingCode') }}</span>
          <input v-model="code" autocomplete="off" required />
        </label>
        <button class="button button-primary" type="submit" :disabled="loading">{{ locale.t('trackOrder') }}</button>
      </form>

      <p v-if="error" class="notice tracking-result" role="alert">{{ error }}</p>
      <div v-else-if="searched && order" class="summary-card tracking-result">
        <strong>سفارش <bdi dir="ltr">{{ order.order_number }}</bdi></strong>
        <p class="status">{{ orderStatusLabelFa(order.status) }}</p>
        <ol v-if="orderStatusView(order.status) === 'timeline'" class="order-progress">
          <li
            v-for="(status, index) in orderProgress"
            :key="status"
            :class="{ complete: index <= orderProgress.indexOf(order.status), current: status === order.status }"
          >
            <span class="progress-dot">{{ index < orderProgress.indexOf(order.status) ? '✓' : formatNumber(index + 1, 'fa') }}</span>
            <span>{{ orderStatusLabelFa(status) }}</span>
            <time v-if="history.find(change => change.new_status === status)" class="muted">
              {{ new Date(history.find(change => change.new_status === status)!.changed_at).toLocaleString(locale.current === 'fa' ? 'fa-IR' : locale.current === 'tr' ? 'tr-TR' : 'en-US') }}
            </time>
          </li>
          <li v-if="orderStatusView(order.status) === 'cancelled' || orderStatusView(order.status) === 'payment' || orderStatusView(order.status) === 'awaiting-review'" class="current">
            <span class="progress-dot">!</span>
            <span>{{ orderStatusLabelFa(order.status) }}</span>
          </li>
        </ol>
        <p v-if="order.rejection_reason" class="notice">{{ locale.t('slipRejectionReason') }}: {{ order.rejection_reason }}</p>
        <RouterLink class="button button-outline" :to="`/account/orders/${order.id}`">{{ locale.t('orderDetails') }}</RouterLink>
      </div>
      <p v-else-if="searched" class="notice tracking-result" role="status">{{ locale.t('orderNotFound') }}</p>
    </div>
  </section>
</template>
