<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ChevronRight, Heart, LogOut, MapPin, Package, UserRound, MessageCircle, TriangleAlert } from 'lucide-vue-next'
import type { OrderRecord, OrderStatus } from '../types/order'
import { WHATSAPP_SUPPORT } from '../constants/contact'
import { supabase } from '../services/supabase'
import { useAuthStore } from '../stores/auth'
import { useLocaleStore } from '../stores/locale'
import { formatNumber } from '../utils/currency'
import { countActiveOrders, chooseAttentionOrder, sortNewestOrders, accountOrderStep, getAccountOrderStatusLabel } from '../utils/accountOrders'

const auth = useAuthStore()
const locale = useLocaleStore()
const router = useRouter()
const orders = ref<OrderRecord[]>([])
const fullName = ref('')
const loading = ref(true)
const error = ref('')
const signOutError = ref('')
const email = computed(() => {
  const value = auth.user?.email ?? ''
  return value.endsWith('@phone.mahi.invalid') ? '' : value
})
const greetingName = computed(() => fullName.value.trim().split(/\s+/)[0] ?? '')
const attentionOrder = computed(() => chooseAttentionOrder(orders.value))
const latestOrder = computed(() => sortNewestOrders(orders.value)[0] ?? null)
const activeOrderCount = computed(() => countActiveOrders(orders.value))
const progressLabels = ['accountStepPayment', 'accountStepRegistered', 'accountStepShipping', 'accountStepDelivered']
function orderStatusTranslationKey(status: OrderStatus) {
  return getAccountOrderStatusLabel(status, locale.t)
}

async function loadAccount() {
  loading.value = true
  error.value = ''
  if (!supabase || !auth.user) {
    error.value = locale.t('accountLoadFailed')
    loading.value = false
    return
  }

  const [profileResult, orderResult] = await Promise.all([
    supabase.from('profiles').select('full_name').eq('id', auth.user.id).maybeSingle(),
    supabase.from('orders').select('*').eq('user_id', auth.user.id).order('created_at', { ascending: false }),
  ])
  if (profileResult.error || orderResult.error) {
    console.error('Unable to load account overview.', profileResult.error ?? orderResult.error)
    error.value = locale.t('accountLoadFailed')
    loading.value = false
    return
  }
  fullName.value = profileResult.data?.full_name || String(auth.user.user_metadata.full_name ?? '')
  orders.value = orderResult.data as OrderRecord[]
  loading.value = false
}

async function signOut() {
  signOutError.value = ''
  try {
    await auth.signOut()
    await router.replace('/login')
  } catch (reason) {
    console.error('Unable to sign out of the account.', reason)
    signOutError.value = locale.t('signOutFailed')
  }
}

onMounted(() => {
  void loadAccount().catch(reason => {
    console.error('Unable to load account overview.', reason)
    error.value = locale.t('accountLoadFailed')
    loading.value = false
  })
})
</script>

<template>
  <section class="section account-home">
    <div class="container account-home-container">
      <header class="account-greeting">
        <h1 v-if="greetingName">{{ locale.t('accountGreeting') }}، {{ greetingName }}</h1>
        <h1 v-else>{{ email || locale.t('account') }}</h1>
        <p v-if="greetingName && email" class="muted"><bdi dir="ltr">{{ email }}</bdi></p>
      </header>

      <div v-if="loading" class="account-home-skeleton" role="status" :aria-label="locale.t('loading')">
        <span /><span /><span />
      </div>
      <div v-else-if="error" class="notice account-home-error" role="alert">
        <TriangleAlert aria-hidden="true" />
        <span>{{ error }}</span>
        <button class="button button-outline" type="button" @click="loadAccount">{{ locale.t('retry') }}</button>
      </div>
      <template v-else>
        <article v-if="attentionOrder" class="account-attention">
          <div class="account-attention-content">
            <p class="eyebrow">{{ locale.t('paymentNeedsAttention') }}</p>
            <h2>{{ locale.t('orderNumber') }} <bdi dir="ltr">{{ attentionOrder.order_number }}</bdi></h2>
            <strong class="account-attention-amount" dir="rtl">{{ formatNumber(attentionOrder.total_toman, 'fa') }} تومان</strong>
            <p v-if="attentionOrder.status === 'awaiting_payment'">{{ locale.t('statusAwaitingPayment') }}</p>
            <p v-else>{{ locale.t('statusSlipRejected') }}<span v-if="attentionOrder.rejection_reason">: {{ attentionOrder.rejection_reason }}</span></p>
          </div>
          <div class="account-attention-actions">
            <RouterLink class="button button-primary" :to="`/order-submitted/${attentionOrder.id}`">
              {{ locale.t('continuePayment') }}
            </RouterLink>
            <RouterLink v-if="orders.filter(order => order.status === 'awaiting_payment' || order.status === 'slip_rejected').length > 1" to="/account/orders">
              {{ locale.t('viewAll') }}
            </RouterLink>
          </div>
        </article>

        <section v-if="latestOrder" class="account-latest-order">
          <header>
            <h2>{{ locale.t('latestOrder') }}</h2>
            <span class="status">{{ locale.t(orderStatusTranslationKey(latestOrder.status)) }}</span>
          </header>
          <div class="account-latest-order-main">
            <strong>{{ locale.t('orderNumber') }} <bdi dir="ltr">{{ latestOrder.order_number }}</bdi></strong>
            <RouterLink :to="`/account/orders/${latestOrder.id}`">{{ locale.t('orderDetails') }}</RouterLink>
          </div>
          <ol class="account-order-steps">
            <li v-for="(step, index) in progressLabels" :key="step" :class="{ complete: accountOrderStep(latestOrder.status) >= index, current: accountOrderStep(latestOrder.status) === index }">
              <span class="account-order-step-dot" aria-hidden="true" />
              <span>{{ locale.t(step) }}</span>
            </li>
          </ol>
        </section>
        <section v-else class="account-empty-orders">
          <p>{{ locale.t('noAccountOrders') }}</p>
          <RouterLink class="button button-outline" to="/products">{{ locale.t('browseProducts') }}</RouterLink>
        </section>

        <nav class="account-home-menu" :aria-label="locale.t('accountSections')">
          <RouterLink to="/account/orders" class="account-home-link">
            <Package aria-hidden="true" />
            <span>{{ locale.t('myOrders') }}</span>
            <span v-if="activeOrderCount" class="account-menu-count">{{ formatNumber(activeOrderCount, locale.current) }}</span>
            <ChevronRight aria-hidden="true" class="account-home-chevron" />
          </RouterLink>
          <RouterLink to="/favorites" class="account-home-link">
            <Heart aria-hidden="true" /><span>{{ locale.t('favorites') }}</span><ChevronRight aria-hidden="true" class="account-home-chevron" />
          </RouterLink>
          <RouterLink to="/account/addresses" class="account-home-link">
            <MapPin aria-hidden="true" /><span>{{ locale.t('myAddresses') }}</span><ChevronRight aria-hidden="true" class="account-home-chevron" />
          </RouterLink>
          <RouterLink to="/account/profile" class="account-home-link">
            <UserRound aria-hidden="true" /><span>{{ locale.t('accountInformation') }}</span><ChevronRight aria-hidden="true" class="account-home-chevron" />
          </RouterLink>
          <a class="account-home-link" :href="WHATSAPP_SUPPORT.iran.whatsappUrl" target="_blank" rel="noopener noreferrer">
            <MessageCircle aria-hidden="true" /><span>{{ locale.t('support') }}</span><ChevronRight aria-hidden="true" class="account-home-chevron" />
          </a>
        </nav>
      </template>

      <footer class="account-home-logout">
        <button type="button" class="account-home-link account-logout-link" @click="signOut">
          <LogOut aria-hidden="true" /><span>{{ locale.t('logout') }}</span>
        </button>
        <p v-if="signOutError" class="form-error" role="alert"><TriangleAlert aria-hidden="true" />{{ signOutError }}</p>
      </footer>
    </div>
  </section>
</template>
