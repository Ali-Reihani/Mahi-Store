<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { supabase } from '../../services/supabase'
import { useLocaleStore } from '../../stores/locale'
import { formatNumber, formatTry, formatTomanRate } from '../../utils/currency'
import { logErrorCodeMessage } from '../../utils/errorLogging'
import PhoneText from '../../components/common/PhoneText.vue'
import { orderProgress, orderStatusLabelFa } from '../../utils/orderStatus'
import type { OrderItemRecord, OrderReceipt, OrderRecord, OrderStatus, OrderStatusChange } from '../../types/order'

const route = useRoute()
const locale = useLocaleStore()
const orders = ref<OrderRecord[]>([])
const selectedOrder = ref<OrderRecord | null>(null)
const items = ref<OrderItemRecord[]>([])
const history = ref<OrderStatusChange[]>([])
const slip = ref<OrderReceipt | null>(null)
const slipUrl = ref('')
const rejectionReason = ref('')
const error = ref('')
const notice = ref('')
const loading = ref(true)
const busy = ref(false)
const orderId = computed(() => typeof route.params.id === 'string' ? route.params.id : '')
const customerId = computed(() => typeof route.query.customer === 'string' ? route.query.customer : '')
const nextStatus: Partial<Record<OrderStatus, OrderStatus>> = {
  registered: 'purchased',
  purchased: 'shipped_from_turkey',
  shipped_from_turkey: 'in_iran',
  in_iran: 'delivered',
}
const nextStatusLabel: Partial<Record<OrderStatus, string>> = {
  purchased: 'خریداری شد',
  shipped_from_turkey: 'ارسال از ترکیه',
  in_iran: 'رسید به ایران',
  delivered: 'تحویل شد',
}

function statusLabel(status: OrderStatus) {
  return orderStatusLabelFa(status)
}

function friendlyError() {
  error.value = 'بارگذاری یا به‌روزرسانی سفارش انجام نشد. لطفاً دوباره تلاش کنید.'
}

async function loadOrders() {
  const client = supabase
  if (!client) {
    error.value = 'اطلاعات سفارش‌ها در دسترس نیست.'
    loading.value = false
    return
  }
  loading.value = true
  try {
    if (!orderId.value) {
      let request = client.from('orders').select('*').order('created_at', { ascending: false })
      if (customerId.value) request = request.eq('user_id', customerId.value)
      const result = await request
      if (result.error) throw result.error
      orders.value = result.data as OrderRecord[]
      selectedOrder.value = null
      error.value = ''
      return
    }

    const result = await client.from('orders').select('*').eq('id', orderId.value).maybeSingle()
    if (result.error) throw result.error
    if (!result.data) {
      error.value = 'سفارشی با این شناسه پیدا نشد.'
      selectedOrder.value = null
      return
    }

    const [itemResult, historyResult, receiptResult] = await Promise.all([
      client.from('order_items').select('*').eq('order_id', orderId.value),
      client.from('order_status_history').select('*').eq('order_id', orderId.value).order('changed_at'),
      client.from('order_receipts').select('*').eq('order_id', orderId.value).order('created_at', { ascending: false }).limit(1),
    ])
    for (const response of [itemResult, historyResult, receiptResult]) {
      if (response.error) throw response.error
    }

    selectedOrder.value = result.data as OrderRecord
    items.value = itemResult.data as OrderItemRecord[]
    history.value = historyResult.data as OrderStatusChange[]
    slip.value = (receiptResult.data?.[0] as OrderReceipt | undefined) ?? null
    slipUrl.value = ''
    rejectionReason.value = ''
    if (slip.value) {
      const signed = await client.storage.from('deposit-slips').createSignedUrl(slip.value.object_path, 60)
      if (signed.error) throw signed.error
      slipUrl.value = signed.data.signedUrl
    }
    error.value = ''
  } catch (reason) {
    logErrorCodeMessage('Unable to load administrator order data.', reason)
    friendlyError()
  } finally {
    loading.value = false
  }
}

watch([orderId, customerId], () => { void loadOrders() }, { immediate: true })

async function reviewSlip(approve: boolean) {
  const client = supabase
  const order = selectedOrder.value
  if (!client || !order || order.status !== 'slip_uploaded' || busy.value) return
  const reason = rejectionReason.value.trim()
  if (!approve && reason.length < 3) {
    error.value = 'برای رد فیش، دلیل را با حداقل ۳ نویسه وارد کنید.'
    return
  }
  const confirmation = approve
    ? 'فقط پس از دیدن واریز در حساب بانکی خودتان تأیید کنید؛ تصویر فیش ممکن است جعلی باشد. ادامه می‌دهید؟'
    : 'آیا از رد این فیش مطمئن هستید؟'
  if (!window.confirm(confirmation)) return

  busy.value = true
  error.value = ''
  try {
    const result = await client.rpc('review_deposit_slip', {
      p_order_id: order.id,
      p_approve: approve,
      p_reason: approve ? null : reason,
    })
    if (result.error) throw result.error
    await loadOrders()
    const notification = await client.functions.invoke('notify-order', {
      body: { order_id: order.id, event: approve ? 'registered' : 'slip_rejected' },
    })
    if (notification.error) {
      logErrorCodeMessage('Unable to send order status notification.', notification.error)
      notice.value = 'وضعیت سفارش به‌روزرسانی شد؛ اعلان بیرونی ارسال نشد.'
    } else if (!notification.data?.configured) {
      notice.value = 'وضعیت سفارش به‌روزرسانی شد؛ اعلان بیرونی پیکربندی نشده است.'
    }
  } catch (reason) {
    logErrorCodeMessage('Unable to review deposit slip.', reason)
    friendlyError()
  } finally {
    busy.value = false
  }
}

async function advanceOrder(status: OrderStatus) {
  const client = supabase
  const order = selectedOrder.value
  if (!client || !order || nextStatus[order.status] !== status || busy.value) return
  if (!window.confirm(`وضعیت سفارش به «${nextStatusLabel[status]}» تغییر کند؟`)) return

  busy.value = true
  error.value = ''
  try {
    const result = await client.rpc('transition_order', {
      p_order_id: order.id,
      p_to_status: status,
      p_note: null,
      p_tracking_code: null,
    })
    if (result.error) throw result.error
    await loadOrders()
  } catch (reason) {
    logErrorCodeMessage('Unable to advance order status.', reason)
    friendlyError()
  } finally {
    busy.value = false
  }
}

function itemName(item: OrderItemRecord) {
  return item.name_fa_snapshot || item.product_name
}
</script>

<template>
  <div>
    <span class="eyebrow">{{ locale.t('administration') }}</span>
    <h1 class="section-title" style="font-size:30px">{{ locale.t('orders') }}</h1>
    <p v-if="loading" class="notice" role="status">در حال بارگذاری…</p>
    <p v-if="error" class="notice" role="alert">{{ error }}</p>
    <p v-if="notice" class="notice" role="status">{{ notice }}</p>

    <div v-if="!orderId && !loading && !error" class="admin-order-list">
      <article v-for="order in orders" :key="order.id" class="summary-card customer-order-row">
        <div>
          <strong>سفارش <bdi dir="ltr">{{ order.order_number }}</bdi></strong>
          <p>{{ order.full_name }} · <PhoneText>{{ order.phone }}</PhoneText></p>
          <span class="status">{{ statusLabel(order.status) }}</span>
        </div>
        <div class="price-pair">
          <strong class="admin-payment-amount" dir="rtl">{{ formatNumber(order.total_toman, 'fa') }} تومان</strong>
          <span class="price-secondary">{{ formatTry(order.total_try, 'fa') }}</span>
        </div>
        <RouterLink class="button button-outline" :to="`/admin/orders/${order.id}`">جزئیات سفارش</RouterLink>
      </article>
      <p v-if="!orders.length" class="notice">سفارشی ثبت نشده است.</p>
    </div>

    <div v-else-if="selectedOrder" class="admin-order-detail">
      <RouterLink to="/admin/orders" class="button button-outline">{{ locale.t('orders') }}</RouterLink>
      <h2>سفارش <bdi dir="ltr">{{ selectedOrder.order_number }}</bdi></h2>
      <div class="order-summary-grid">
        <section class="summary-card">
          <h3>اطلاعات مشتری و نشانی</h3>
          <p>{{ selectedOrder.full_name }} · <PhoneText>{{ selectedOrder.phone }}</PhoneText></p>
          <p>{{ selectedOrder.province }}، {{ selectedOrder.city }} · {{ selectedOrder.postal_code }}</p>
          <p>{{ selectedOrder.address }}</p>
          <span class="status">{{ statusLabel(selectedOrder.status) }}</span>
          <p v-if="selectedOrder.rejection_reason" class="deposit-rejection">
            علت رد فیش: {{ selectedOrder.rejection_reason }}
          </p>
        </section>
        <section class="summary-card">
          <h3>{{ locale.t('orderSummary') }}</h3>
          <div class="order-total-toman">
            <span>مبلغ دقیق قابل واریز</span>
            <strong dir="rtl">{{ formatNumber(selectedOrder.total_toman, 'fa') }} تومان</strong>
            <small>{{ formatTry(selectedOrder.total_try, 'fa') }}</small>
          </div>
          <p>نرخ: ۱ لیر = {{ formatTomanRate('fa', selectedOrder.exchange_rate_used) }}</p>
          <div v-for="item in items" :key="item.id" class="price-row">
            <span>{{ itemName(item) }} · {{ item.size }} × {{ formatNumber(item.quantity, 'fa') }}</span>
            <strong>{{ formatTry(item.unit_price_try * item.quantity, 'fa') }}</strong>
          </div>
          <div class="price-row">
            <span>هزینه ارسال</span>
            <strong>{{ selectedOrder.shipping_try === 0 ? 'رایگان' : formatTry(selectedOrder.shipping_try, 'fa') }}</strong>
          </div>
        </section>
      </div>

      <section v-if="slip && slipUrl" class="summary-card admin-slip-detail">
        <h3>فیش واریزی · <span dir="auto">{{ slip.file_name }}</span></h3>
        <a v-if="slip.mime_type === 'application/pdf'" :href="slipUrl" target="_blank" rel="noopener noreferrer">
          باز کردن فایل PDF
        </a>
        <img v-else :src="slipUrl" :alt="slip.file_name" />
      </section>
      <p v-if="selectedOrder.status === 'slip_uploaded'" class="notice admin-payment-warning">
        فقط پس از دیدن واریز در حساب بانکی خودتان تأیید کنید؛ تصویر فیش ممکن است جعلی باشد.
      </p>
      <section v-if="selectedOrder.status === 'slip_uploaded'" class="summary-card">
        <label class="field">
          <span>دلیل رد فیش (حداقل ۳ نویسه)</span>
          <textarea v-model="rejectionReason" rows="2" :disabled="busy" />
        </label>
        <div class="admin-order-actions">
          <button class="button button-outline" type="button" :disabled="busy" @click="reviewSlip(false)">رد فیش</button>
          <button class="button button-primary" type="button" :disabled="busy || !slipUrl" @click="reviewSlip(true)">
            {{ busy ? 'در حال ثبت…' : 'تأیید پرداخت' }}
          </button>
        </div>
      </section>

      <div v-if="nextStatus[selectedOrder.status]" class="admin-order-actions">
        <button
          class="button button-primary"
          type="button"
          :disabled="busy"
          @click="advanceOrder(nextStatus[selectedOrder.status]!)"
        >
          {{ busy ? 'در حال ثبت…' : nextStatusLabel[nextStatus[selectedOrder.status]!] }}
        </button>
      </div>

      <section class="summary-card order-timeline">
        <h3>سابقه وضعیت سفارش</h3>
        <ol class="order-progress">
          <li v-for="(status, index) in orderProgress" :key="status" :class="{ complete: orderProgress.indexOf(selectedOrder.status) >= index, current: status === selectedOrder.status }">
            <span class="progress-dot">{{ formatNumber(index + 1, 'fa') }}</span>
            <span>{{ statusLabel(status) }}</span>
          </li>
        </ol>
        <div v-for="change in history" :key="change.id" class="audit-log-row">
          <span>{{ statusLabel(change.new_status) }}</span>
          <span class="muted">{{ change.note || change.reason || '—' }}</span>
          <time class="muted">{{ new Date(change.changed_at).toLocaleString('fa-IR') }}</time>
        </div>
      </section>
    </div>
  </div>
</template>
