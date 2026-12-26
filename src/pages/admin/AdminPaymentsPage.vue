<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { supabase } from '../../services/supabase'
import { useLocaleStore } from '../../stores/locale'
import { formatNumber, formatTry } from '../../utils/currency'
import { logErrorCodeMessage } from '../../utils/errorLogging'
import PhoneText from '../../components/common/PhoneText.vue'
import type { OrderRecord, OrderReceipt } from '../../types/order'

interface PendingOrder extends OrderRecord {
  slip: OrderReceipt | null
  slipUrl: string
  reason: string
}

const locale = useLocaleStore()
const orders = ref<PendingOrder[]>([])
const loading = ref(true)
const busyOrder = ref('')
const error = ref('')
const notice = ref('')

async function loadPendingOrders() {
  const client = supabase
  if (!client) {
    error.value = 'اطلاعات سفارش‌ها در دسترس نیست.'
    loading.value = false
    return
  }

  loading.value = true
  try {
    const result = await client.from('orders').select('*')
      .eq('status', 'slip_uploaded')
      .order('created_at', { ascending: true })
    if (result.error) throw result.error

    const rows = result.data as OrderRecord[]
    const nextOrders = await Promise.all(rows.map(async order => {
      const receiptResult = await client.from('order_receipts').select('*')
        .eq('order_id', order.id)
        .order('created_at', { ascending: false })
        .limit(1)
      if (receiptResult.error) throw receiptResult.error
      const slip = (receiptResult.data[0] as OrderReceipt | undefined) ?? null
      let slipUrl = ''
      if (slip) {
        const signed = await client.storage.from('deposit-slips').createSignedUrl(slip.object_path, 60)
        if (signed.error) throw signed.error
        slipUrl = signed.data.signedUrl
      }
      return { ...order, slip, slipUrl, reason: '' }
    }))
    nextOrders.sort((first, second) =>
      Date.parse(first.slip?.created_at ?? first.created_at) - Date.parse(second.slip?.created_at ?? second.created_at))
    orders.value = nextOrders
    error.value = ''
  } catch (reason) {
    logErrorCodeMessage('Unable to load payment slips.', reason)
    error.value = 'دریافت فیش‌های در انتظار بررسی انجام نشد.'
  } finally {
    loading.value = false
  }
}

onMounted(() => { void loadPendingOrders() })

function elapsedSince(value: string) {
  const elapsedSeconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000))
  const units: Array<{ limit: number; seconds: number; unit: Intl.RelativeTimeFormatUnit }> = [
    { limit: 60, seconds: 1, unit: 'second' },
    { limit: 3600, seconds: 60, unit: 'minute' },
    { limit: 86400, seconds: 3600, unit: 'hour' },
    { limit: Number.POSITIVE_INFINITY, seconds: 86400, unit: 'day' },
  ]
  const selected = units.find(unit => elapsedSeconds < unit.limit) ?? units[units.length - 1]!
  const amount = Math.floor(elapsedSeconds / selected.seconds)
  return new Intl.RelativeTimeFormat('fa-IR', { numeric: 'auto' }).format(-amount, selected.unit)
}

function uploadTime(order: PendingOrder) {
  return order.slip ? elapsedSince(order.slip.created_at) : 'زمان ارسال مشخص نیست.'
}

async function review(order: PendingOrder, approve: boolean) {
  const client = supabase
  if (!client || busyOrder.value) return
  if (!approve && order.reason.trim().length < 3) {
    error.value = 'برای رد فیش، دلیل را با حداقل ۳ نویسه وارد کنید.'
    return
  }
  const confirmation = approve
    ? 'فقط پس از مشاهده واریز در حساب بانکی خودتان پرداخت را تأیید کنید. آیا مطمئن هستید؟'
    : 'آیا از رد این فیش مطمئن هستید؟'
  if (!window.confirm(confirmation)) return

  error.value = ''
  notice.value = ''
  busyOrder.value = order.id
  try {
    const result = await client.rpc('review_deposit_slip', {
      p_order_id: order.id,
      p_approve: approve,
      p_reason: approve ? null : order.reason.trim(),
    })
    if (result.error) throw result.error

    const notification = await client.functions.invoke('notify-order', {
      body: { order_id: order.id, event: approve ? 'registered' : 'slip_rejected' },
    })
    if (notification.error) {
      logErrorCodeMessage('Payment review notification failed.', notification.error)
      notice.value = 'وضعیت سفارش به‌روزرسانی شد؛ اعلان بیرونی ارسال نشد.'
    } else if (!notification.data?.configured) {
      notice.value = 'وضعیت سفارش به‌روزرسانی شد؛ اعلان بیرونی پیکربندی نشده است.'
    }
    await loadPendingOrders()
  } catch (reason) {
    logErrorCodeMessage('Unable to review the deposit slip.', reason)
    error.value = 'ثبت نتیجه بررسی فیش انجام نشد. لطفاً دوباره تلاش کنید.'
  } finally {
    busyOrder.value = ''
  }
}
</script>

<template>
  <div>
    <span class="eyebrow">{{ locale.t('overview') }}</span>
    <h1 class="section-title" style="font-size:30px">در انتظار تأیید فیش</h1>
    <p class="notice admin-payment-warning">
      فقط پس از دیدن واریز در حساب بانکی خودتان تأیید کنید؛ تصویر فیش ممکن است جعلی باشد.
    </p>
    <p v-if="loading" class="notice" role="status">در حال بارگذاری…</p>
    <p v-if="error" class="notice" role="alert">{{ error }}</p>
    <p v-if="notice" class="notice" role="status">{{ notice }}</p>
    <p v-if="!loading && !error && !orders.length" class="notice">فیشی برای بررسی وجود ندارد.</p>

    <article v-for="order in orders" :key="order.id" class="summary-card payment-review-card">
      <div class="payment-review-details">
        <div class="receipt-preview">
          <a
            v-if="order.slip?.mime_type === 'application/pdf' && order.slipUrl"
            :href="order.slipUrl"
            target="_blank"
            rel="noopener noreferrer"
          >
            باز کردن فایل PDF
          </a>
          <img v-else-if="order.slipUrl" :src="order.slipUrl" :alt="order.slip?.file_name ?? 'فیش واریزی'" />
          <span v-else class="notice">فیش سفارش در دسترس نیست.</span>
        </div>
        <div>
          <RouterLink class="admin-payment-order-number" :to="`/admin/orders/${order.id}`">
            سفارش <bdi dir="ltr">{{ order.order_number }}</bdi>
          </RouterLink>
          <p>{{ order.full_name }} · <PhoneText>{{ order.phone }}</PhoneText></p>
          <strong class="admin-payment-amount" dir="rtl">{{ formatNumber(order.total_toman, 'fa') }} تومان</strong>
          <p class="muted">زمان ارسال فیش: {{ uploadTime(order) }}</p>
          <p class="muted" dir="auto">{{ order.slip?.file_name }}</p>
        </div>
      </div>

      <label class="field">
        <span>دلیل رد فیش (حداقل ۳ نویسه)</span>
        <textarea v-model="order.reason" rows="2" :disabled="busyOrder === order.id" />
      </label>
      <div class="payment-review-actions">
        <button class="button button-outline" type="button" :disabled="busyOrder === order.id" @click="review(order, false)">
          رد فیش
        </button>
        <button class="button button-primary" type="button" :disabled="busyOrder === order.id || !order.slipUrl" @click="review(order, true)">
          {{ busyOrder === order.id ? 'در حال ثبت…' : 'تأیید پرداخت' }}
        </button>
      </div>
    </article>
  </div>
</template>
