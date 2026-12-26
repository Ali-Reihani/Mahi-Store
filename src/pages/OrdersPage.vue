<script setup lang="ts">
import { onMounted, ref } from 'vue'
import DepositPaymentPanel from '../components/orders/DepositPaymentPanel.vue'
import { supabase } from '../services/supabase'
import { useLocaleStore } from '../stores/locale'
import { formatNumber, formatTry } from '../utils/currency'
import { logErrorCodeMessage } from '../utils/errorLogging'
import { orderStatusLabelFa } from '../utils/orderStatus'
import type { OrderRecord } from '../types/order'

const locale = useLocaleStore()
const orders = ref<OrderRecord[]>([])
const error = ref('')
const loading = ref(true)

async function loadOrders() {
  loading.value = true
  error.value = ''
  if (!supabase) {
    error.value = 'اطلاعات سفارش‌ها در دسترس نیست.'
    loading.value = false
    return
  }
  const result = await supabase.from('orders').select('*').order('created_at', { ascending: false })
  if (result.error) {
    logErrorCodeMessage('Unable to load customer orders.', result.error)
    error.value = 'بارگذاری سفارش‌ها انجام نشد. لطفاً دوباره تلاش کنید.'
    loading.value = false
    return
  }
  orders.value = result.data as OrderRecord[]
  loading.value = false
}

onMounted(() => {
  void loadOrders().catch(reason => {
    logErrorCodeMessage('Unable to load customer orders.', reason)
    error.value = 'بارگذاری سفارش‌ها انجام نشد. لطفاً دوباره تلاش کنید.'
    loading.value = false
  })
})

</script>

<template>
  <section class="section">
    <div class="container">
      <span class="eyebrow">{{ locale.t('account') }}</span>
      <h1 class="section-title">{{ locale.t('orders') }}</h1>
      <p v-if="loading" class="notice" role="status">{{ locale.t('loading') }}</p>
      <p v-else-if="error" class="notice" role="alert">{{ error }}</p>
      <div v-else-if="orders.length" class="order-list">
        <article v-for="order in orders" :key="order.id" class="summary-card customer-order-row">
          <div>
            <strong>سفارش <bdi dir="ltr">{{ order.order_number }}</bdi></strong>
            <p class="muted">{{ locale.t('orderDate') }} · {{ new Date(order.created_at).toLocaleDateString(locale.current === 'fa' ? 'fa-IR' : locale.current === 'tr' ? 'tr-TR' : 'en-US') }}</p>
            <span class="status">{{ orderStatusLabelFa(order.status) }}</span>
          </div>
          <div class="price-pair">
            <strong class="price-primary" dir="rtl">{{ formatNumber(order.total_toman, 'fa') }} تومان</strong>
            <span class="price-secondary">{{ formatTry(order.total_try, 'fa') }}</span>
          </div>
          <RouterLink
            :class="order.status === 'awaiting_payment' || order.status === 'slip_rejected' ? 'button button-primary' : 'button button-outline'"
            :to="`/account/orders/${order.id}`"
          >
            {{ order.status === 'awaiting_payment' || order.status === 'slip_rejected' ? 'ادامه پرداخت' : locale.t('orderDetails') }}
          </RouterLink>
          <div
            v-if="order.status === 'awaiting_payment' || order.status === 'slip_rejected' || order.status === 'slip_uploaded'"
            class="customer-order-payment"
          >
            <DepositPaymentPanel :key="order.id" :order="order" @uploaded="loadOrders" />
          </div>
        </article>
      </div>
      <p v-else class="notice">{{ locale.t('noOrdersYet') }}</p>
    </div>
  </section>
</template>
