<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { ArrowLeft, TriangleAlert } from 'lucide-vue-next'
import SearchableSelect from '../components/common/SearchableSelect.vue'
import { DELIVERY_TIME_TEXT } from '../constants/order'
import { WHATSAPP_SUPPORT } from '../constants/contact'
import { IRAN_LOCATIONS, IRAN_PROVINCES, citiesForProvince } from '../data/iran-locations'
import { useCartStore } from '../stores/cart'
import { useLocaleStore } from '../stores/locale'
import { usePricingStore } from '../stores/pricing'
import { supabase } from '../services/supabase'
import { customerTotalTry, formatTry, formatToman, formatTomanRate } from '../utils/currency'
import { normalizeDigits, normalizeIranMobile, validateCheckoutFields, type CheckoutField } from '../utils/checkoutValidation'
import { logErrorCodeMessage } from '../utils/errorLogging'
import type { CartLine } from '../stores/cart'
import type { Product } from '../types/product'

const locale = useLocaleStore()
const cart = useCartStore()
const pricing = usePricingStore()
const router = useRouter()
const fullName = ref('')
const phone = ref('')
const province = ref('')
const city = ref('')
const postalCode = ref('')
const address = ref('')
const errorMessage = ref('')
const busy = ref(false)
const deliveryExpanded = ref(false)
const paymentExpanded = ref(false)
const submitAttempted = ref(false)
const citiesByProvince = Object.fromEntries(IRAN_LOCATIONS.map(item => [item.name, item.cities]))
const cityOptions = computed(() => citiesForProvince(province.value))
const fieldErrors = computed(() => validateCheckoutFields({
  fullName: fullName.value,
  phone: phone.value,
  province: province.value,
  city: city.value,
  postalCode: postalCode.value,
  address: address.value,
}, IRAN_PROVINCES, citiesByProvince))
const checkoutFieldOrder: CheckoutField[] = ['fullName', 'phone', 'province', 'city', 'postalCode', 'address']
const itemsTotalTry = computed(() => cart.lines.reduce((total, item) => total
  + itemTotalTry(item), 0))
const shippingTry = computed(() => cart.lines.reduce(
  (total, item) => total + item.product.weightKg * item.quantity * pricing.shippingPerKgTry, 0,
))
const totalTry = computed(() => itemsTotalTry.value + shippingTry.value)
function productName(product: Product) {
  if (locale.current === 'fa') return product.nameFa
  if (locale.current === 'tr') return product.nameTr
  return product.name
}

function itemTotalTry(item: CartLine) {
  return customerTotalTry(
    item.product.price,
    item.product.weightKg,
    pricing.serviceFeePercent,
    pricing.shippingPerKgTry,
    pricing.serviceFeeFixedTry,
  ) * item.quantity
}

function variantDescription(item: CartLine) {
  const size = item.size === 'one-size' ? locale.t('oneSize') : item.size
  return `${locale.t('color')}: ${locale.t(item.color)} · ${locale.t('size')}: ${size}`
}

function fieldError(field: CheckoutField) {
  return submitAttempted.value ? fieldErrors.value[field] ?? '' : ''
}

function setProvince(value: string) {
  if (province.value !== value) city.value = ''
  province.value = value
}

async function submitOrder(event: SubmitEvent) {
  const form = event.currentTarget as HTMLFormElement | null
  submitAttempted.value = true
  errorMessage.value = ''
  if (!cart.lines.length) {
    errorMessage.value = 'سبد خرید شما خالی است.'
    return
  }

  const firstInvalidField = checkoutFieldOrder.find(field => fieldErrors.value[field])
  if (firstInvalidField) {
    deliveryExpanded.value = true
    await nextTick()
    form?.querySelector<HTMLElement>(`[name="${firstInvalidField}"]`)?.focus()
    return
  }

  const normalizedPhone = normalizeIranMobile(phone.value)
  const postalDigits = normalizeDigits(postalCode.value)
  if (!normalizedPhone) {
    errorMessage.value = 'شماره موبایل معتبر وارد کنید.'
    return
  }
  if (!supabase) {
    errorMessage.value = 'ثبت سفارش در حال حاضر در دسترس نیست. لطفاً بعداً دوباره تلاش کنید.'
    return
  }

  busy.value = true
  let createdOrderId = ''
  try {
    const { data, error } = await supabase.functions.invoke('create-order', {
      body: {
        address: {
          recipient_name: fullName.value.trim(),
          phone: normalizedPhone,
          province: province.value,
          city: city.value,
          postal_code: postalDigits,
          address_line: address.value.trim(),
        },
        items: cart.lines.map(item => ({
        slug: item.product.slug,
        quantity: item.quantity,
        size: item.size,
        color: item.color,
          price_seen_try: customerTotalTry(
            item.product.price,
            item.product.weightKg,
            pricing.serviceFeePercent,
            pricing.shippingPerKgTry,
            pricing.serviceFeeFixedTry,
          ),
        })),
      },
    })
    if (error) {
      logErrorCodeMessage('Unable to create the order.', error)
      errorMessage.value = 'ثبت سفارش انجام نشد. لطفاً اطلاعات را بررسی و دوباره تلاش کنید.'
      return
    }
    const created = data && typeof data === 'object' && 'order' in data ? data.order : null
    if (!created || typeof created !== 'object' || !('id' in created) || typeof created.id !== 'string'
      || !('order_number' in created) || typeof created.order_number !== 'string') {
      errorMessage.value = 'ثبت سفارش انجام نشد. پاسخ سفارش معتبر نبود.'
      return
    }
    createdOrderId = created.id
    cart.clear()
  } catch (reason) {
    logErrorCodeMessage('Unable to create the order.', reason)
    errorMessage.value = 'ثبت سفارش انجام نشد. لطفاً دوباره تلاش کنید.'
  } finally {
    busy.value = false
  }
  if (!createdOrderId) return
  await router.replace(`/order-submitted/${createdOrderId}`)
}

</script>

<template>
  <section class="checkout-section">
    <div class="container checkout-container">
      <div>
        <div class="checkout-mobile">
          <header class="checkout-mobile-topbar">
            <RouterLink to="/cart" :aria-label="locale.t('back')"><ArrowLeft :size="20" :stroke-width="1.5" /></RouterLink>
            <h1>{{ locale.t('checkout') }}</h1>
            <span aria-hidden="true" />
          </header>

          <form class="checkout-mobile-form" @submit.prevent="submitOrder">
            <div class="checkout-mobile-content">
              <section class="checkout-total-block" :aria-label="locale.t('total')">
                <span>{{ locale.t('total') }}</span>
                <strong>{{ formatToman(totalTry, locale.current, pricing.tryToToman) }}</strong>
                <small>{{ formatTry(totalTry, locale.current) }}</small>
                <small>{{ locale.t('rateLocked') }}: ۱ لیر = {{ formatTomanRate(locale.current, pricing.tryToToman) }}</small>
              </section>

              <div class="checkout-info-rows">
                <div class="checkout-info-row">
                  <div>
                    <span>{{ locale.t('deliverTo') }}</span>
                    <p>{{ fullName.trim() || locale.t('recipientNotEntered') }}, {{ city.trim() || locale.t('cityNotEntered') }}</p>
                  </div>
                  <button class="checkout-edit-button" type="button" @click="deliveryExpanded = !deliveryExpanded">
                    {{ locale.t('edit') }}
                  </button>
                </div>
                <div class="checkout-info-row">
                  <div>
                    <span>{{ locale.t('paymentMethod') }}</span>
                    <p>واریز بانکی</p>
                  </div>
                  <button class="checkout-edit-button" type="button" @click="paymentExpanded = !paymentExpanded">
                    {{ locale.t('edit') }}
                  </button>
                </div>
              </div>

              <section class="checkout-cost-rows" :aria-label="locale.t('orderSummary')">
                <div v-for="item in cart.lines" :key="item.id" class="checkout-item-line">
                  <div class="checkout-item-description">
                    <strong>{{ item.product.brand }} · {{ productName(item.product) }} × {{ item.quantity }}</strong>
                    <small>{{ variantDescription(item) }}</small>
                  </div>
                  <strong class="checkout-item-price">{{ formatTry(itemTotalTry(item), locale.current) }}</strong>
                </div>
                <div class="checkout-cost-row">
                  <span>{{ locale.t('itemsLabel') }} ({{ cart.itemCount }})</span>
                  <strong>{{ formatTry(itemsTotalTry, locale.current) }}</strong>
                </div>
                <div class="checkout-cost-row">
                  <span>{{ locale.t('shippingCost') }}</span>
                  <strong>{{ shippingTry === 0 ? locale.t('free') : formatTry(shippingTry, locale.current) }}</strong>
                </div>
              </section>

              <section v-if="deliveryExpanded" class="checkout-edit-panel" :aria-label="locale.t('deliveryAddress')">
                <label class="field">
                  <span>{{ locale.t('fullName') }}</span>
                  <input id="mobile-full-name" v-model="fullName" name="fullName" autocomplete="name" :aria-required="true" :aria-invalid="fieldError('fullName') ? 'true' : undefined" :aria-describedby="fieldError('fullName') ? 'mobile-full-name-error' : undefined" />
                  <small v-if="fieldError('fullName')" id="mobile-full-name-error" class="field-error">{{ fieldError('fullName') }}</small>
                </label>
                <label class="field">
                  <span>{{ locale.t('mobile') }}</span>
                  <input id="mobile-phone" v-model="phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" :placeholder="locale.t('iranPhonePlaceholder')" :aria-required="true" :aria-invalid="fieldError('phone') ? 'true' : undefined" :aria-describedby="fieldError('phone') ? 'mobile-phone-error' : undefined" />
                  <small v-if="fieldError('phone')" id="mobile-phone-error" class="field-error">{{ fieldError('phone') }}</small>
                </label>
                <SearchableSelect
                  id="mobile-province"
                  name="province"
                  :label="locale.t('province')"
                  :model-value="province"
                  :options="IRAN_PROVINCES"
                  :placeholder="locale.t('searchProvince')"
                  :empty-message="locale.t('noSearchResults')"
                  :error="fieldError('province')"
                  @update:model-value="setProvince"
                />
                <SearchableSelect
                  id="mobile-city"
                  name="city"
                  :label="locale.t('city')"
                  :model-value="city"
                  :options="cityOptions"
                  :placeholder="locale.t('searchCity')"
                  :empty-message="locale.t('noSearchResults')"
                  :disabled="!province"
                  :error="fieldError('city')"
                  @update:model-value="city = $event"
                />
                <label class="field">
                  <span>{{ locale.t('postalCode') }}</span>
                  <input id="mobile-postal-code" v-model="postalCode" name="postalCode" inputmode="numeric" autocomplete="postal-code" maxlength="10" :aria-required="true" :aria-invalid="fieldError('postalCode') ? 'true' : undefined" :aria-describedby="fieldError('postalCode') ? 'mobile-postal-code-error' : undefined" />
                  <small v-if="fieldError('postalCode')" id="mobile-postal-code-error" class="field-error">{{ fieldError('postalCode') }}</small>
                </label>
                <label class="field">
                  <span>{{ locale.t('address') }}</span>
                  <textarea id="mobile-address" v-model="address" name="address" autocomplete="street-address" rows="3" :aria-required="true" :aria-invalid="fieldError('address') ? 'true' : undefined" :aria-describedby="fieldError('address') ? 'mobile-address-error' : undefined" />
                  <small v-if="fieldError('address')" id="mobile-address-error" class="field-error">{{ fieldError('address') }}</small>
                </label>
              </section>

              <section v-if="paymentExpanded" class="checkout-edit-panel checkout-payment-details" :aria-label="locale.t('paymentMethod')">
                <p class="checkout-inline-muted">اطلاعات واریز پس از ثبت سفارش نمایش داده می‌شود.</p>
              </section>
            </div>

            <div class="checkout-mobile-actions">
              <p v-if="errorMessage && submitAttempted" class="checkout-submit-error" role="alert"><TriangleAlert aria-hidden="true" />{{ errorMessage }}</p>
              <button class="checkout-pay-button" type="submit" :disabled="busy || !cart.itemCount">
                {{ busy ? 'در حال ثبت سفارش…' : `ثبت سفارش · ${formatToman(totalTry, 'fa', pricing.tryToToman)}` }}
              </button>
              <a class="checkout-help-link" :href="WHATSAPP_SUPPORT.iran.whatsappUrl" target="_blank" rel="noopener noreferrer">
                {{ locale.t('checkoutNeedHelp') }}
              </a>
              <p>{{ locale.t('checkoutReassurance') }}</p>
              <p class="checkout-delivery-time">{{ DELIVERY_TIME_TEXT }}</p>
            </div>
          </form>
        </div>

        <div class="checkout-layout checkout-desktop">
          <div>
            <span class="eyebrow">{{ locale.t('checkout') }}</span>
            <h1 class="section-title">{{ locale.t('checkoutTitle') }}</h1>
            <p class="notice">پس از ثبت سفارش، اطلاعات واریز بانکی و امکان بارگذاری فیش نمایش داده می‌شود.</p>
            <form class="summary-card order-request-form" @submit.prevent="submitOrder">
              <h2>{{ locale.t('customerInfo') }}</h2>
              <label class="field">
                <span>{{ locale.t('fullName') }}</span>
                <input id="desktop-full-name" v-model="fullName" name="fullName" autocomplete="name" :aria-required="true" :aria-invalid="fieldError('fullName') ? 'true' : undefined" :aria-describedby="fieldError('fullName') ? 'desktop-full-name-error' : undefined" />
                <small v-if="fieldError('fullName')" id="desktop-full-name-error" class="field-error">{{ fieldError('fullName') }}</small>
              </label>
              <label class="field">
                <span>{{ locale.t('mobile') }}</span>
                <input id="desktop-phone" v-model="phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" :placeholder="locale.t('iranPhonePlaceholder')" :aria-required="true" :aria-invalid="fieldError('phone') ? 'true' : undefined" :aria-describedby="fieldError('phone') ? 'desktop-phone-error' : undefined" />
                <small v-if="fieldError('phone')" id="desktop-phone-error" class="field-error">{{ fieldError('phone') }}</small>
              </label>
              <SearchableSelect
                id="desktop-province"
                name="province"
                :label="locale.t('province')"
                :model-value="province"
                :options="IRAN_PROVINCES"
                :placeholder="locale.t('searchProvince')"
                :empty-message="locale.t('noSearchResults')"
                :error="fieldError('province')"
                @update:model-value="setProvince"
              />
              <SearchableSelect
                id="desktop-city"
                name="city"
                :label="locale.t('city')"
                :model-value="city"
                :options="cityOptions"
                :placeholder="locale.t('searchCity')"
                :empty-message="locale.t('noSearchResults')"
                :disabled="!province"
                :error="fieldError('city')"
                @update:model-value="city = $event"
              />
              <label class="field">
                <span>{{ locale.t('postalCode') }}</span>
                <input id="desktop-postal-code" v-model="postalCode" name="postalCode" inputmode="numeric" autocomplete="postal-code" maxlength="10" :aria-required="true" :aria-invalid="fieldError('postalCode') ? 'true' : undefined" :aria-describedby="fieldError('postalCode') ? 'desktop-postal-code-error' : undefined" />
                <small v-if="fieldError('postalCode')" id="desktop-postal-code-error" class="field-error">{{ fieldError('postalCode') }}</small>
              </label>
              <label class="field">
                <span>{{ locale.t('address') }}</span>
                <textarea id="desktop-address" v-model="address" name="address" autocomplete="street-address" rows="3" :aria-required="true" :aria-invalid="fieldError('address') ? 'true' : undefined" :aria-describedby="fieldError('address') ? 'desktop-address-error' : undefined" />
                <small v-if="fieldError('address')" id="desktop-address-error" class="field-error">{{ fieldError('address') }}</small>
              </label>
              <p v-if="errorMessage" class="form-error" role="alert"><TriangleAlert aria-hidden="true" />{{ errorMessage }}</p>
              <button class="button button-primary" type="submit" :disabled="busy || !cart.lines.length">
                {{ busy ? locale.t('loading') : locale.t('placeOrder') }}
              </button>
              <a class="checkout-help-link" :href="WHATSAPP_SUPPORT.iran.whatsappUrl" target="_blank" rel="noopener noreferrer">
                {{ locale.t('checkoutNeedHelp') }}
              </a>
            </form>
          </div>

          <aside class="summary-card">
            <h2>{{ locale.t('orderSummary') }}</h2>
            <p v-if="!cart.lines.length" class="muted">{{ locale.t('cartEmpty') }}</p>
            <div v-for="item in cart.lines" :key="item.id" class="price-row checkout-line">
              <div class="checkout-item-description">
                <strong>{{ item.product.brand }} · {{ productName(item.product) }} × {{ item.quantity }}</strong>
                <small>{{ variantDescription(item) }}</small>
              </div>
              <strong class="checkout-line-price">{{ formatTry(itemTotalTry(item), locale.current) }}</strong>
            </div>
            <div class="price-row">
              <span>{{ locale.t('shippingCost') }}</span>
              <strong>{{ shippingTry === 0 ? locale.t('free') : formatTry(shippingTry, locale.current) }}</strong>
            </div>
            <div class="price-row checkout-total-row">
              <span>{{ locale.t('total') }}</span>
              <span>
                <strong>{{ formatToman(totalTry, locale.current, pricing.tryToToman) }}</strong>
                <small class="checkout-total-try">{{ formatTry(totalTry, locale.current) }}</small>
              </span>
            </div>
            <p class="rate-locked">{{ formatTry(totalTry, locale.current) }} · {{ locale.t('rateLocked') }}: ۱ لیر = {{ formatTomanRate(locale.current, pricing.tryToToman) }}</p>
            <p class="checkout-reassurance">{{ locale.t('checkoutReassurance') }}</p>
            <p class="checkout-delivery-time">{{ DELIVERY_TIME_TEXT }}</p>
          </aside>
        </div>
      </div>
    </div>
  </section>
</template>
