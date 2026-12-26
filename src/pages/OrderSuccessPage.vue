<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import DepositPaymentPanel from '../components/orders/DepositPaymentPanel.vue'
import { supabase } from '../services/supabase'
import { useAuthStore } from '../stores/auth'
import { logErrorCodeMessage } from '../utils/errorLogging'
import type { OrderRecord } from '../types/order'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const order = ref<OrderRecord | null>(null)
const loading = ref(true)
const error = ref('')

async function loadOrder() {
  const orderId = typeof route.params.id === 'string' ? route.params.id : ''
  loading.value = true
  error.value = ''

  if (!auth.user) {
    await router.replace({ path: '/login', query: { redirect: route.fullPath } })
    loading.value = false
    return
  }
  if (!supabase || !orderId) {
    error.value = 'اطلاعات سفارش در دسترس نیست.'
    loading.value = false
    return
  }

  order.value = null
  const result = await supabase.from('orders')
    .select('*')
    .eq('id', orderId)
    .eq('user_id', auth.user.id)
    .maybeSingle()
  if (result.error) {
    logErrorCodeMessage('Unable to load submitted order.', result.error)
    error.value = 'بارگذاری سفارش انجام نشد. لطفاً از بخش سفارش‌های حساب کاربری دوباره تلاش کنید.'
    loading.value = false
    return
  }
  if (!result.data || result.data.user_id !== auth.user.id) {
    loading.value = false
    await router.replace('/account/orders')
    return
  }

  const customerOrder = result.data as OrderRecord
  if (customerOrder.status !== 'awaiting_payment' && customerOrder.status !== 'slip_rejected') {
    loading.value = false
    await router.replace(`/account/orders/${customerOrder.id}`)
    return
  }

  order.value = customerOrder
  loading.value = false
}

function handleLoadError(reason: unknown) {
  logErrorCodeMessage('Unable to load submitted order.', reason)
  error.value = 'بارگذاری سفارش انجام نشد. لطفاً دوباره تلاش کنید.'
  loading.value = false
}

function refreshOrder() {
  void loadOrder().catch(reason => {
    handleLoadError(reason)
  })
}

watch(() => route.params.id, refreshOrder)
onMounted(refreshOrder)
</script>

<template>
  <section class="section">
    <div class="container order-payment-confirmation">
      <p v-if="loading" class="notice" role="status">در حال بارگذاری سفارش…</p>
      <p v-else-if="error" class="notice" role="alert">{{ error }}</p>
      <template v-else-if="order">
        <header class="order-submitted-heading">
          <h1 class="section-title">شماره سفارش: <bdi dir="ltr">{{ order.order_number }}</bdi></h1>
        </header>
        <DepositPaymentPanel :key="order.id" :order="order" />
      </template>
    </div>
  </section>
</template>
