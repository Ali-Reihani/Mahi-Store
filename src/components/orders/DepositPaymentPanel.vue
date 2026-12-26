<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { Copy, TriangleAlert } from 'lucide-vue-next'
import { supabase } from '../../services/supabase'
import { useAuthStore } from '../../stores/auth'
import { useLocaleStore } from '../../stores/locale'
import { formatNumber } from '../../utils/currency'
import {
  createDepositSlipObjectPath,
  getDepositSlipExtension,
  MAX_DEPOSIT_SLIP_BYTES,
  shrinkDepositSlipImage,
  validateDepositSlip,
} from '../../utils/depositSlip'
import { logErrorCodeMessage } from '../../utils/errorLogging'
import { DELIVERY_TIME_TEXT } from '../../constants/order'
import { WHATSAPP_SUPPORT } from '../../constants/contact'
import type { OrderRecord } from '../../types/order'

interface PaymentSettings {
  bank_name: string
  account_holder: string
  card_number: string
  iban: string | null
}

interface DeadlineSettings {
  cancel_after_hours: number
}

const props = defineProps<{
  order: OrderRecord
}>()
const emit = defineEmits<{
  uploaded: []
}>()

const auth = useAuthStore()
const locale = useLocaleStore()
const payment = ref<PaymentSettings | null>(null)
const cancelAfterHours = ref<number | null>(null)
const loading = ref(true)
const selectedFile = ref<File | null>(null)
const previewUrl = ref('')
const error = ref('')
const copied = ref('')
const busy = ref(false)
const compressing = ref(false)
const uploadComplete = ref(false)

const persianMessages = {
  bankLoadFailed: 'اطلاعات بانکی فعلاً در دسترس نیست. لطفاً بعداً دوباره تلاش کنید.',
  chooseFile: 'ابتدا تصویر یا فایل فیش را انتخاب کنید.',
  invalidType: 'فقط عکس (JPG یا PNG) یا PDF مجاز است.',
  tooLarge: 'حجم فایل بیشتر از ۵ مگابایت است. فایل کوچک‌تری انتخاب کنید.',
  emptyFile: 'فایل انتخاب‌شده خالی است.',
  compressionFailed: 'فشرده‌سازی تصویر انجام نشد. لطفاً تصویر دیگری انتخاب کنید.',
  uploadFailed: 'بارگذاری فیش انجام نشد. لطفاً دوباره تلاش کنید.',
  copyFailed: 'کپی انجام نشد؛ متن را دستی انتخاب کنید.',
}

function localizeDigits(value: string) {
  return value.replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)] ?? digit)
}

function groupedCardNumber(value: string) {
  const digits = value.replace(/\D/g, '')
  return localizeDigits(digits.match(/.{1,4}/g)?.join(' ') ?? '')
}

async function loadPaymentDetails() {
  if (!supabase) {
    error.value = persianMessages.bankLoadFailed
    loading.value = false
    return
  }

  const [paymentResult, deadlineResult] = await Promise.all([
    supabase.from('payment_settings')
      .select('bank_name,account_holder,card_number,iban')
      .eq('id', true)
      .maybeSingle(),
    supabase.from('order_deadline_settings')
      .select('cancel_after_hours')
      .eq('id', true)
      .maybeSingle(),
  ])

  if (paymentResult.error) {
    logErrorCodeMessage('Unable to load bank transfer settings.', paymentResult.error)
  } else {
    payment.value = paymentResult.data as PaymentSettings | null
  }

  if (deadlineResult.error) {
    logErrorCodeMessage('Unable to load unpaid order deadline.', deadlineResult.error)
  } else {
    cancelAfterHours.value = (deadlineResult.data as DeadlineSettings | null)?.cancel_after_hours ?? null
  }

  if (paymentResult.error || !payment.value) {
    error.value = persianMessages.bankLoadFailed
  }
  loading.value = false
}

function revokePreview() {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = ''
}

function validationMessage(reason: 'type' | 'size' | 'empty') {
  if (reason === 'type') return persianMessages.invalidType
  if (reason === 'empty') return persianMessages.emptyFile
  return persianMessages.tooLarge
}

function fileSizeLabel(size: number) {
  if (size >= 1024 * 1024) {
    const megabytes = Math.round((size / (1024 * 1024)) * 10) / 10
    return `${formatNumber(megabytes, 'fa')} مگابایت`
  }
  return `${formatNumber(Math.ceil(size / 1024), 'fa')} کیلوبایت`
}

function uploadErrorMessage(reason: unknown) {
  if (typeof reason === 'object' && reason !== null) {
    const details = reason as { code?: unknown; message?: unknown }
    const code = typeof details.code === 'string' ? details.code : ''
    const message = typeof details.message === 'string' ? details.message.toLowerCase() : ''
    if (code === '413' || code === 'EntityTooLarge' || message.includes('too large')) {
      return persianMessages.tooLarge
    }
    if (message.includes('status') || message.includes('not allowed')) {
      return 'در وضعیت فعلی سفارش امکان بارگذاری فیش وجود ندارد.'
    }
  }
  return persianMessages.uploadFailed
}

async function selectFile(event: Event) {
  error.value = ''
  revokePreview()
  const input = event.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  selectedFile.value = null
  if (!file) {
    return
  }

  const extension = getDepositSlipExtension(file)
  if (!extension) {
    input.value = ''
    error.value = persianMessages.invalidType
    return
  }

  if (file.size === 0) {
    input.value = ''
    error.value = persianMessages.emptyFile
    return
  }

  let finalFile = file
  if (file.size > MAX_DEPOSIT_SLIP_BYTES) {
    if (extension === 'pdf') {
      input.value = ''
      error.value = persianMessages.tooLarge
      return
    }

    compressing.value = true
    try {
      finalFile = await shrinkDepositSlipImage(file)
    } catch (reason) {
      logErrorCodeMessage('Unable to compress the selected deposit slip image.', reason)
      input.value = ''
      error.value = persianMessages.compressionFailed
      return
    } finally {
      compressing.value = false
    }
  }

  const validation = validateDepositSlip(finalFile)
  if (!validation.valid) {
    input.value = ''
    error.value = validationMessage(validation.reason)
    return
  }

  selectedFile.value = finalFile
  if (finalFile.type === 'image/jpeg' || finalFile.type === 'image/png') {
    previewUrl.value = URL.createObjectURL(finalFile)
  }
}

async function copyValue(key: string, value: string) {
  try {
    await navigator.clipboard.writeText(value)
    copied.value = key
    window.setTimeout(() => {
      if (copied.value === key) copied.value = ''
    }, 1800)
  } catch (reason) {
    logErrorCodeMessage('Unable to copy payment details.', reason)
    error.value = persianMessages.copyFailed
  }
}

async function removeIfUnreferenced(objectPath: string) {
  if (!supabase) return

  const reference = await supabase.from('order_receipts')
    .select('id')
    .eq('object_path', objectPath)
    .maybeSingle()
  if (reference.error) {
    logErrorCodeMessage('Unable to verify an uploaded slip reference before cleanup.', reference.error)
    return
  }
  if (reference.data) return

  const cleanup = await supabase.storage.from('deposit-slips').remove([objectPath])
  if (cleanup.error) logErrorCodeMessage('Unable to remove an unreferenced deposit slip.', cleanup.error)
}

async function uploadSlip() {
  if (!selectedFile.value) {
    error.value = persianMessages.chooseFile
    return
  }
  if (!supabase || !auth.user || busy.value) {
    error.value = persianMessages.uploadFailed
    return
  }

  const file = selectedFile.value
  const validation = validateDepositSlip(file)
  if (!validation.valid) {
    error.value = validationMessage(validation.reason)
    return
  }

  error.value = ''
  busy.value = true

  try {
    const objectPath = createDepositSlipObjectPath(
      auth.user.id,
      props.order.id,
      validation.extension,
      crypto.randomUUID(),
    )
    const uploaded = await supabase.storage.from('deposit-slips').upload(objectPath, file, {
      contentType: file.type,
      upsert: false,
    })
    if (uploaded.error) throw uploaded.error

    const submitted = await supabase.rpc('submit_deposit_slip', {
      p_order_id: props.order.id,
      p_object_path: objectPath,
      p_file_name: file.name,
      p_mime_type: file.type,
      p_file_size: file.size,
    })
    if (submitted.error) {
      logErrorCodeMessage('Unable to register the uploaded deposit slip.', submitted.error)
      await removeIfUnreferenced(objectPath)
      error.value = uploadErrorMessage(submitted.error)
      return
    }

    selectedFile.value = null
    revokePreview()
    uploadComplete.value = true
    emit('uploaded')
  } catch (reason) {
    logErrorCodeMessage('Unable to upload the deposit slip.', reason)
    error.value = uploadErrorMessage(reason)
  } finally {
    busy.value = false
  }
}

watch(() => props.order.status, (status, previousStatus) => {
  uploadComplete.value = status === 'slip_uploaded'
  if (
    previousStatus === 'slip_uploaded'
    && (status === 'awaiting_payment' || status === 'slip_rejected')
    && !payment.value
  ) {
    loading.value = true
    void loadPaymentDetails().catch(reason => {
      logErrorCodeMessage('Unable to load payment instructions.', reason)
      error.value = persianMessages.bankLoadFailed
      loading.value = false
    })
  }
})

onMounted(() => {
  if (props.order.status === 'slip_uploaded') {
    loading.value = false
    return
  }
  void loadPaymentDetails().catch(reason => {
    logErrorCodeMessage('Unable to load payment instructions.', reason)
    error.value = persianMessages.bankLoadFailed
    loading.value = false
  })
})

onUnmounted(revokePreview)
</script>

<template>
  <section v-if="(order.status === 'awaiting_payment' || order.status === 'slip_rejected') && !uploadComplete" class="summary-card deposit-payment-panel">
    <h2>اطلاعات واریز</h2>
    <div class="deposit-amount">
      <span>مبلغ دقیق قابل واریز</span>
      <div>
        <span class="deposit-amount-value">
          <strong dir="rtl">{{ formatNumber(order.total_toman, 'fa') }} تومان</strong>
          <small dir="ltr">{{ formatNumber(order.total_try, 'fa') }} TL</small>
        </span>
        <button class="deposit-copy-button" type="button" aria-label="کپی مبلغ واریز" @click="copyValue('amount', String(order.total_toman))">
          <Copy :size="16" :stroke-width="1.5" aria-hidden="true" />
          {{ copied === 'amount' ? 'کپی شد' : 'کپی مبلغ' }}
        </button>
      </div>
    </div>

    <p v-if="loading" class="muted" role="status">در حال دریافت اطلاعات بانکی…</p>
    <p v-else-if="payment" class="deposit-bank-details">
      <span><strong>بانک:</strong> {{ payment.bank_name }}</span>
      <span><strong>به نام:</strong> {{ payment.account_holder }}</span>
      <span v-if="payment.card_number" class="deposit-copy-row">
        <bdi dir="ltr">{{ groupedCardNumber(payment.card_number) }}</bdi>
        <button class="deposit-copy-button" type="button" aria-label="کپی شماره کارت" @click="copyValue('card', payment.card_number.replace(/\D/g, ''))">
          <Copy :size="16" :stroke-width="1.5" aria-hidden="true" />
          {{ copied === 'card' ? 'کپی شد' : 'کپی کارت' }}
        </button>
      </span>
      <span v-if="payment.iban" class="deposit-copy-row">
        <bdi dir="ltr">{{ payment.iban }}</bdi>
        <button class="deposit-copy-button" type="button" aria-label="کپی شماره شبا" @click="copyValue('iban', payment.iban ?? '')">
          <Copy :size="16" :stroke-width="1.5" aria-hidden="true" />
          {{ copied === 'iban' ? 'کپی شد' : 'کپی شبا' }}
        </button>
      </span>
    </p>
    <p class="deposit-delivery-time">{{ DELIVERY_TIME_TEXT }}</p>
    <p v-if="cancelAfterHours !== null" class="deposit-deadline">
      در صورت عدم پرداخت تا {{ formatNumber(cancelAfterHours, 'fa') }} ساعت، سفارش لغو می‌شود.
    </p>
    <p v-else-if="!loading" class="deposit-deadline">مهلت پرداخت در حال حاضر در دسترس نیست.</p>

    <p v-if="order.status === 'slip_rejected' && order.rejection_reason" class="deposit-rejection" role="alert">
      علت رد فیش: {{ order.rejection_reason }}
    </p>
    <p class="deposit-upload-instruction">مبلغ دقیق بالا را واریز کنید، سپس عکس یا فایل فیش را بارگذاری کنید.</p>
    <p v-if="error" class="notice deposit-error" role="alert"><TriangleAlert aria-hidden="true" />{{ error }}</p>

    <template v-if="!loading && payment">
      <label class="field">
        <span>تصویر یا فایل فیش (JPG، PNG یا PDF، حداکثر ۵ مگابایت)</span>
        <input
          type="file"
          accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
          :disabled="busy || compressing"
          @change="selectFile"
        />
      </label>
      <div v-if="previewUrl" class="slip-preview">
        <img :src="previewUrl" :alt="selectedFile?.name ?? 'پیش‌نمایش فیش واریزی'" />
        <p v-if="selectedFile" class="muted" dir="auto">
          <bdi>{{ selectedFile.name }}</bdi> · {{ fileSizeLabel(selectedFile.size) }}
        </p>
      </div>
      <p v-else-if="selectedFile" class="muted" dir="auto">
        <bdi>{{ selectedFile.name }}</bdi> · {{ fileSizeLabel(selectedFile.size) }}
      </p>
      <p v-if="compressing" class="muted" role="status">در حال آماده‌سازی تصویر…</p>
      <p v-if="busy" class="muted" role="status">فیش در حال بارگذاری است…</p>
      <button class="button button-primary" type="button" :disabled="busy || compressing || !selectedFile" @click="uploadSlip">
        {{ busy ? 'در حال بارگذاری…' : 'ارسال فیش واریزی' }}
      </button>
      <a class="deposit-help-link" :href="WHATSAPP_SUPPORT.iran.whatsappUrl" target="_blank" rel="noopener noreferrer">
        {{ locale.t('checkoutNeedHelp') }}
      </a>
    </template>
  </section>

  <section v-else-if="order.status === 'slip_uploaded' || uploadComplete" class="notice deposit-upload-success" role="status">
    <p>فیش شما دریافت شد و در انتظار تأیید است.</p>
    <p>شماره سفارش: <bdi dir="ltr">{{ order.order_number }}</bdi></p>
    <nav aria-label="پیوندهای پس از بارگذاری فیش">
      <RouterLink class="button button-outline" :to="`/account/orders/${order.id}`">پیگیری سفارش</RouterLink>
      <RouterLink class="button button-outline" to="/">صفحه اصلی</RouterLink>
    </nav>
  </section>
  <p v-else-if="order.status === 'cancelled'" class="notice" role="status">سفارش لغو شد.</p>
  <p v-else-if="copied" class="muted" role="status">اطلاعات کپی شد.</p>
</template>
