<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { supabase } from '../../services/supabase'
import { useAuthStore } from '../../stores/auth'
import { useLocaleStore } from '../../stores/locale'
import { formatNumber, formatTry } from '../../utils/currency'
import { logErrorCodeMessage } from '../../utils/errorLogging'
import { orderStatusLabelFa } from '../../utils/orderStatus'
import type { OrderRecord } from '../../types/order'

interface AdminNotification {
  id: string
  order_id: string
  event: string
  safe_payload: Record<string, unknown>
  created_at: string
}

const locale = useLocaleStore()
const auth = useAuthStore()
const orders = ref<OrderRecord[]>([])
const notifications = ref<AdminNotification[]>([])
const stats = ref({ orders: 0, pending: 0, progress: 0, customers: 0 })
const error = ref('')
let channel: ReturnType<NonNullable<typeof supabase>['channel']> | undefined

async function loadDashboard() {
  if (!supabase || !auth.user) {
    error.value = locale.t('supabaseNotice')
    return
  }
  const [allOrders, slips, inProgress, customers, recent, alerts] = await Promise.all([
    supabase.from('orders').select('id', { count: 'exact', head: true }),
    supabase.from('orders').select('id', { count: 'exact', head: true }).eq('status', 'slip_uploaded'),
    supabase.from('orders').select('id', { count: 'exact', head: true }).in('status', ['registered','purchased','shipped_from_turkey','in_iran']),
    supabase.from('user_roles').select('user_id', { count: 'exact', head: true }).eq('role', 'customer'),
    supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(8),
    supabase.from('notifications').select('id,order_id,event,safe_payload,created_at')
      .eq('user_id', auth.user.id).eq('event', 'new_order')
      .order('created_at', { ascending: false }).limit(8),
  ])
  for (const result of [allOrders, slips, inProgress, customers, recent, alerts]) {
    if (result.error) {
      error.value = 'بارگذاری اطلاعات داشبورد انجام نشد.'
      logErrorCodeMessage('Unable to load administrator dashboard data.', result.error)
      return
    }
  }
  stats.value = {
    orders: allOrders.count ?? 0,
    pending: slips.count ?? 0,
    progress: inProgress.count ?? 0,
    customers: customers.count ?? 0,
  }
  orders.value = recent.data as OrderRecord[]
  notifications.value = alerts.data as AdminNotification[]
  error.value = ''
}

onMounted(() => {
  void loadDashboard().then(() => {
    if (!supabase || !auth.user) return
    channel = supabase.channel('admin-dashboard-notifications')
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'notifications',
        filter: `user_id=eq.${auth.user.id}`,
      }, () => { void loadDashboard() })
      .subscribe()
  })
})

onUnmounted(() => {
  if (channel && supabase) void supabase.removeChannel(channel)
})
</script>

<template>
  <div>
    <span class="eyebrow">{{ locale.t('overview') }}</span>
    <h1 class="section-title" style="font-size:30px">{{ locale.t('dashboard') }}</h1>
    <p class="muted">{{ locale.t('adminDashboardNotice') }}</p>
    <p v-if="error" class="notice" role="alert">{{ error }}</p>
    <div class="stats-grid">
      <div v-for="stat in [
        { value: stats.orders, label: locale.t('orders') },
        { value: stats.pending, label: locale.t('pendingReviewOrders') },
        { value: stats.progress, label: locale.t('inProgress') },
        { value: stats.customers, label: locale.t('customers') },
      ]" :key="stat.label" class="stat-card">
        <span class="muted" style="font-size:12px">{{ stat.label }}</span>
        <strong>{{ stat.value }}</strong>
      </div>
    </div>

    <section v-if="notifications.length" class="summary-card admin-notifications">
      <h2>{{ locale.t('payments') }}</h2>
      <RouterLink v-for="notification in notifications" :key="notification.id" to="/admin/payments" class="admin-notification">
        <span>{{ locale.t('newOrderNotification') }} · {{ notification.safe_payload.order_number }}</span>
        <small class="muted">{{ new Date(notification.created_at).toLocaleString(locale.current === 'fa' ? 'fa-IR' : locale.current === 'tr' ? 'tr-TR' : 'en-US') }}</small>
      </RouterLink>
    </section>

    <section class="summary-card admin-recent-orders">
      <div class="page-heading">
        <h2>{{ locale.t('orders') }}</h2>
        <RouterLink to="/admin/orders" class="button button-outline">{{ locale.t('viewAll') }}</RouterLink>
      </div>
      <div v-for="order in orders" :key="order.id" class="customer-order-row">
        <div>
          <strong>سفارش <bdi dir="ltr">{{ order.order_number }}</bdi></strong>
          <span class="status">{{ orderStatusLabelFa(order.status) }}</span>
          <p class="muted">{{ order.full_name }} · {{ new Date(order.created_at).toLocaleDateString(locale.current === 'fa' ? 'fa-IR' : locale.current === 'tr' ? 'tr-TR' : 'en-US') }}</p>
        </div>
        <div class="price-pair">
          <strong class="price-primary" dir="rtl">{{ formatNumber(order.total_toman, 'fa') }} تومان</strong>
          <span class="price-secondary">{{ formatTry(order.total_try, 'fa') }}</span>
        </div>
        <RouterLink :to="`/admin/orders/${order.id}`">{{ locale.t('orderDetails') }}</RouterLink>
      </div>
    </section>
  </div>
</template>
