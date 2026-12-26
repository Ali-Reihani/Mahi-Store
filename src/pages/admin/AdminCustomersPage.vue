<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { supabase } from '../../services/supabase'
import { useAuthStore } from '../../stores/auth'
import { useLocaleStore } from '../../stores/locale'
import { formatTry } from '../../utils/currency'
import PhoneText from '../../components/common/PhoneText.vue'

interface CustomerRow {
  id: string
  full_name: string
  phone: string | null
  email: string | null
  is_blocked: boolean
  created_at: string
  role: string
  order_count: number
  total_spend_try: number
}

interface RoleRow {
  user_id: string
  role: string
}

interface PaidOrderRow {
  user_id: string
  total_try: number
  payment_status: string
}

const locale = useLocaleStore()
const auth = useAuthStore()
const customers = ref<CustomerRow[]>([])
const query = ref('')
const error = ref('')
const loading = ref(false)
const busyUserId = ref('')
const page = ref(0)
const pageSize = 50
const hasMore = ref(false)

const visibleCustomers = computed(() => {
  const term = query.value.trim().toLocaleLowerCase()
  if (!term) return customers.value
  return customers.value.filter(customer =>
    [customer.full_name, customer.phone, customer.email]
      .some(value => value?.toLocaleLowerCase().includes(term)),
  )
})

async function loadCustomers() {
  if (!supabase) {
    error.value = locale.t('supabaseNotice')
    return
  }
  loading.value = true
  error.value = ''
  try {
    const from = page.value * pageSize
    const profileResult = await supabase.from('profiles')
      .select('id,full_name,phone,email,is_blocked,created_at', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, from + pageSize)
    if (profileResult.error) throw profileResult.error

    const profiles = profileResult.data ?? []
    hasMore.value = profiles.length > pageSize
    const pageProfiles = profiles.slice(0, pageSize)
    const userIds = pageProfiles.map(profile => profile.id)
    if (!userIds.length) {
      customers.value = []
      return
    }

    const [rolesResult, ordersResult] = await Promise.all([
      supabase.from('user_roles').select('user_id,role').in('user_id', userIds),
      supabase.from('orders').select('user_id,total_try,payment_status').in('user_id', userIds),
    ])
    if (rolesResult.error) throw rolesResult.error
    if (ordersResult.error) throw ordersResult.error

    const roles = new Map((rolesResult.data ?? []).map((role: RoleRow) => [role.user_id, role.role]))
    const orderTotals = new Map<string, { count: number; total: number }>()
    for (const order of (ordersResult.data ?? []) as PaidOrderRow[]) {
      const current = orderTotals.get(order.user_id) ?? { count: 0, total: 0 }
      current.count += 1
      if (order.payment_status === 'paid') current.total += Number(order.total_try)
      orderTotals.set(order.user_id, current)
    }
    customers.value = pageProfiles
      .filter(profile => roles.get(profile.id) === 'customer')
      .map(profile => {
        const totals = orderTotals.get(profile.id) ?? { count: 0, total: 0 }
        return {
          ...profile,
          role: roles.get(profile.id) ?? 'customer',
          order_count: totals.count,
          total_spend_try: totals.total,
        }
      })
  } catch (reason) {
    console.error('Unable to load customer records.', reason)
    error.value = locale.t('customersLoadFailed')
  } finally {
    loading.value = false
  }
}

async function setBlocked(customer: CustomerRow) {
  if (!supabase || !auth.isAdmin) return
  busyUserId.value = customer.id
  error.value = ''
  try {
    const { error: rpcError } = await supabase.rpc('admin_set_user_blocked', {
      p_user_id: customer.id,
      p_blocked: !customer.is_blocked,
    })
    if (rpcError) throw rpcError
    customer.is_blocked = !customer.is_blocked
  } catch (reason) {
    console.error('Unable to change customer access.', reason)
    error.value = locale.t('customerBlockFailed')
  } finally {
    busyUserId.value = ''
  }
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(locale.current, { dateStyle: 'medium' }).format(new Date(value))
}

function movePage(offset: number) {
  page.value += offset
  void loadCustomers()
}

onMounted(() => { void loadCustomers() })
</script>

<template>
  <div>
    <div class="page-heading">
      <div>
        <span class="eyebrow">{{ locale.t('administration') }}</span>
        <h1 class="section-title" style="font-size:38px">{{ locale.t('customers') }}</h1>
      </div>
    </div>

    <section class="summary-card">
      <label class="field">
        <span>{{ locale.t('searchCustomers') }}</span>
        <input v-model="query" type="search" :placeholder="locale.t('searchCustomersPlaceholder')" />
      </label>
      <p v-if="error" class="notice" role="alert">{{ error }}</p>
      <p v-if="loading" class="muted" role="status">{{ locale.t('loading') }}</p>
      <p v-else-if="!visibleCustomers.length" class="muted">{{ locale.t('noCustomers') }}</p>

      <div v-if="visibleCustomers.length" class="data-table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>{{ locale.t('customer') }}</th>
              <th>{{ locale.t('contact') }}</th>
              <th>{{ locale.t('orders') }}</th>
              <th>{{ locale.t('totalSpend') }}</th>
              <th>{{ locale.t('joined') }}</th>
              <th>{{ locale.t('accountStatus') }}</th>
              <th>{{ locale.t('orderHistory') }}</th>
              <th v-if="auth.isAdmin">{{ locale.t('access') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="customer in visibleCustomers" :key="customer.id">
              <td>{{ customer.full_name || locale.t('notProvided') }}</td>
              <td>
                <PhoneText v-if="customer.phone">{{ customer.phone }}</PhoneText>
                <span v-else>{{ locale.t('notProvided') }}</span>
                <br />
                <span class="muted">{{ customer.email || '' }}</span>
              </td>
              <td>{{ customer.order_count }}</td>
              <td>{{ formatTry(customer.total_spend_try, locale.current) }}</td>
              <td>{{ formatDate(customer.created_at) }}</td>
              <td>{{ locale.t(customer.is_blocked ? 'blocked' : 'active') }}</td>
              <td>
                <RouterLink class="text-link" :to="`/admin/orders?customer=${customer.id}`">
                  {{ locale.t('viewOrders') }}
                </RouterLink>
              </td>
              <td v-if="auth.isAdmin">
                <button class="button button-outline" type="button" :disabled="busyUserId === customer.id" @click="setBlocked(customer)">
                  {{ busyUserId === customer.id ? locale.t('loading') : locale.t(customer.is_blocked ? 'unblock' : 'block') }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="admin-pagination">
        <button class="button button-outline" type="button" :disabled="page === 0 || loading" @click="movePage(-1)">
          {{ locale.t('previous') }}
        </button>
        <span class="muted">{{ locale.t('page') }} {{ page + 1 }}</span>
        <button class="button button-outline" type="button" :disabled="!hasMore || loading" @click="movePage(1)">
          {{ locale.t('next') }}
        </button>
      </div>
    </section>
  </div>
</template>
