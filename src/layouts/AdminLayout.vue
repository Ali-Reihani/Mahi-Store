<script setup lang="ts">
import { LayoutDashboard,Package,Store,ShoppingBag,CreditCard,Users,Tags,Settings,RefreshCw } from 'lucide-vue-next'
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useLocaleStore } from '../stores/locale'
import { useAuthStore } from '../stores/auth'
import { isDemoCatalog } from '../data/products'
import SiteLogo from '../components/common/SiteLogo.vue'
const locale=useLocaleStore()
const auth=useAuthStore()
const router=useRouter()
const signOutError=ref('')
async function signOut() {
 signOutError.value=''
 try {
  await auth.signOut()
  await router.replace('/login')
 } catch (error) {
  console.error('Unable to sign out of the admin dashboard.', error)
  signOutError.value=error instanceof Error ? error.message : locale.t('signOutFailed')
 }
}
</script>
<template>
<div class="admin-shell">
<aside class="admin-sidebar glass-surface"><RouterLink class="brand site-logo-link" to="/admin/dashboard"><SiteLogo variant="admin" /></RouterLink><nav class="admin-nav">
<RouterLink to="/admin/dashboard"><LayoutDashboard :size="18"/><span>{{locale.t('dashboard')}}</span></RouterLink>
<RouterLink to="/admin/products"><Package :size="18"/><span>{{locale.t('collection')}}</span></RouterLink>
<RouterLink to="/admin/stores"><Store :size="18"/><span>{{locale.t('stores')}}</span></RouterLink>
<RouterLink to="/admin/orders"><ShoppingBag :size="18"/><span>{{locale.t('orders')}}</span></RouterLink>
<RouterLink to="/admin/payments"><CreditCard :size="18"/><span>{{locale.t('payments')}}</span></RouterLink>
<RouterLink to="/admin/customers"><Users :size="18"/><span>{{locale.t('customers')}}</span></RouterLink>
<RouterLink to="/admin/categories"><Tags :size="18"/><span>{{locale.t('categories')}}</span></RouterLink>
<RouterLink to="/admin/exchange-rates"><RefreshCw :size="18"/><span>{{locale.t('exchange')}}</span></RouterLink>
<RouterLink to="/admin/settings"><Settings :size="18"/><span>{{locale.t('settings')}}</span></RouterLink>
</nav></aside>
<div class="admin-main"><header class="admin-header"><strong class="admin-header-brand"><SiteLogo variant="admin-header" /> {{ locale.t('admin') }}</strong><div class="admin-header-actions"><RouterLink to="/" class="muted">{{locale.t('discover')}}</RouterLink><button class="button button-outline" type="button" @click="signOut">{{locale.t('logout')}}</button></div></header><div class="admin-content"><p v-if="signOutError" class="notice" role="alert">{{signOutError}}</p>><RouterView/></div></div>
</div>
</template>
