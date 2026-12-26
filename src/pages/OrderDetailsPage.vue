<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import DepositPaymentPanel from '../components/orders/DepositPaymentPanel.vue'
import PhoneText from '../components/common/PhoneText.vue'
import { supabase } from '../services/supabase'
import { useLocaleStore } from '../stores/locale'
import { formatNumber, formatTry, formatTomanRate } from '../utils/currency'
import { logErrorCodeMessage } from '../utils/errorLogging'
import { orderProgress, orderStatusLabelFa, orderStatusView } from '../utils/orderStatus'
import type { OrderItemRecord, OrderReceipt, OrderRecord, OrderStatus, OrderStatusChange } from '../types/order'

const route = useRoute()
const locale = useLocaleStore()
const order = ref<OrderRecord | null>(null)
const items = ref<OrderItemRecord[]>([])
const history = ref<OrderStatusChange[]>([])
const receipt = ref<OrderReceipt | null>(null)
const receiptUrl = ref('')
const error = ref('')
const loading = ref(true)
const busy = ref(false)
let channel: ReturnType<NonNullable<typeof supabase>['channel']> | undefined
const progressIndex = computed(() => order.value ? orderProgress.indexOf(order.value.status) : -1)
const orderView = computed(() => order.value ? orderStatusView(order.value.status) : null)
const canCancel = computed(() => order.value?.status === 'awaiting_payment' || order.value?.status === 'slip_rejected')

function statusLabel(status: OrderStatus) {
  return orderStatusLabelFa(status)
}

function friendlyOrderError() {
  error.value = 'بارگذاری اطلاعات سفارش انجام نشد. لطفاً دوباره تلاش کنید.'
}

async function loadOrder() {
  if (!supabase) {
    error.value = 'اطلاعات سفارش در دسترس نیست.'
    loading.value = false
    return
  }
  loading.value = true
  const orderId = typeof route.params.id === 'string' ? route.params.id : ''
  const orderResult = await supabase.from('orders').select('*').eq('id', orderId).maybeSingle()
  if (orderResult.error) throw orderResult.error
  if (!orderResult.data) {
    order.value = null
    error.value = 'سفارشی با این شناسه پیدا نشد.'
    loading.value = false
    return
  }

  const [itemResult, historyResult, receiptResult] = await Promise.all([
    supabase.from('order_items').select('*').eq('order_id', orderId),
    supabase.from('order_status_history').select('*').eq('order_id', orderId).order('changed_at'),
    supabase.from('order_receipts').select('*').eq('order_id', orderId).order('created_at', { ascending: false }).limit(1),
  ])
  for (const result of [itemResult, historyResult, receiptResult]) {
    if (result.error) throw result.error
  }

  order.value = orderResult.data as OrderRecord
  items.value = itemResult.data as OrderItemRecord[]
  history.value = historyResult.data as OrderStatusChange[]
  receipt.value = (receiptResult.data?.[0] as OrderReceipt | undefined) ?? null
  receiptUrl.value = ''
  if (receipt.value) {
    const signed = await supabase.storage.from('deposit-slips').createSignedUrl(receipt.value.object_path, 60)
    if (signed.error) throw signed.error
    receiptUrl.value = signed.data.signedUrl
  }
  error.value = ''
  loading.value = false
}

function refreshOrder() {
  void loadOrder().catch(reason => {
    logErrorCodeMessage('Unable to load order details.', reason)
    friendlyOrderError()
    loading.value = false
  })
}

onMounted(() => {
  void loadOrder().then(() => {
    if (!supabase || !order.value) return
    channel = supabase.channel(`customer-order-${order.value.id}`)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'orders',
        filter: `id=eq.${order.value.id}`,
      }, refreshOrder)
      .subscribe()
  }).catch(reason => {
    logErrorCodeMessage('Unable to load order details.', reason)
    friendlyOrderError()
    loading.value = false
  })
})

onUnmounted(() => {
  if (channel && supabase) void supabase.removeChannel(channel)
})

async function cancelOrder() {
  if (!supabase || !order.value || !canCancel.value || busy.value) return
  if (!window.confirm('آیا از لغو این سفارش مطمئن هستید؟')) return
  busy.value = true
  error.value = ''
  try {
    const result = await supabase.rpc('transition_order', {
      p_order_id: order.value.id,
      p_to_status: 'cancelled',
      p_note: null,
      p_tracking_code: null,
    })
    if (result.error) throw result.error
    await loadOrder()
  } catch (reason) {
    logErrorCodeMessage('Unable to cancel order.', reason)
    error.value = 'لغو سفارش انجام نشد. لطفاً دوباره تلاش کنید.'
  } finally {
    busy.value = false
  }
}

function itemName(item: OrderItemRecord) {
  return item.name_fa_snapshot || item.product_name
}
</script>

<template>
  <section class="section">
    <div class="container order-details-container">
      <div v-if="loading" class="notice" role="status">در حال بارگذاری سفارش…</div>
      <p v-else-if="error" class="notice" role="alert">{{ error }}</p>
      <div v-else-if="order">
        <span class="eyebrow">جزئیات سفارش</span>
        <h1 class="section-title">شماره سفارش: <bdi dir="ltr">{{ order.order_number }}</bdi></h1>

        <div class="order-summary-grid">
          <section class="summary-card">
            <h2>خلاصه سفارش</h2>
            <div v-for="item in items" :key="item.id" class="price-row order-item-row">
              <span>{{ itemName(item) }} · {{ item.size }} × {{ formatNumber(item.quantity, 'fa') }}</span>
              <strong>{{ formatTry(item.unit_price_try * item.quantity, 'fa') }}</strong>
            </div>
            <div class="price-row">
              <span>هزینه ارسال</span>
              <strong>{{ order.shipping_try === 0 ? 'رایگان' : formatTry(order.shipping_try, 'fa') }}</strong>
            </div>
            <div class="order-total-toman">
              <span>مبلغ کل قابل پرداخت</span>
              <strong dir="rtl">{{ formatNumber(order.total_toman, 'fa') }} تومان</strong>
              <small>{{ formatTry(order.total_try, 'fa') }}</small>
            </div>
            <p class="rate-locked">نرخ: ۱ لیر = {{ formatTomanRate('fa', order.exchange_rate_used) }}</p>
            <p class="status">{{ statusLabel(order.status) }}</p>
            <p v-if="order.tracking_code" class="muted">کد پیگیری: <bdi dir="ltr">{{ order.tracking_code }}</bdi></p>
            <button v-if="canCancel" class="button button-outline" type="button" :disabled="busy" @click="cancelOrder">
              {{ busy ? 'در حال انجام…' : 'لغو سفارش' }}
            </button>
          </section>

          <section class="summary-card">
            <h2>نشانی تحویل</h2>
            <p>{{ order.full_name }}</p>
            <p><PhoneText>{{ order.phone }}</PhoneText></p>
            <p>{{ order.province }}, {{ order.city }} · {{ order.postal_code }}</p>
            <p>{{ order.address }}</p>
          </section>
        </div>

        <DepositPaymentPanel
          v-if="orderView === 'payment' || orderView === 'awaiting-review' || orderView === 'cancelled'"
          :order="order"
          @uploaded="refreshOrder"
        />

        <section v-if="orderView === 'timeline'" class="summary-card order-timeline">
          <h2>مراحل سفارش</h2>
          <ol class="order-progress">
            <li
              v-for="(status, index) in orderProgress"
              :key="status"
              :class="{ complete: index <= progressIndex, current: status === order.status }"
            >
              <span class="progress-dot">{{ index < progressIndex ? '✓' : formatNumber(index + 1, 'fa') }}</span>
              <span>{{ statusLabel(status) }}</span>
              <time v-if="history.find(change => change.new_status === status)" class="muted">
                {{ new Date(history.find(change => change.new_status === status)!.changed_at).toLocaleString('fa-IR') }}
              </time>
            </li>
          </ol>
        </section>

        <section v-if="receipt && receiptUrl" class="summary-card receipt-preview">
          <h2>فیش واریزی</h2>
          <a v-if="receipt.mime_type === 'application/pdf'" :href="receiptUrl" target="_blank" rel="noopener noreferrer">
            {{ receipt.file_name }}
          </a>
          <img v-else :src="receiptUrl" :alt="receipt.file_name" />
        </section>

        <RouterLink class="button button-outline" to="/account/orders">بازگشت به سفارش‌ها</RouterLink>
      </div>
    </div>
  </section>
</template>
