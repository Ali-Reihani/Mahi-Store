<script setup lang="ts">
import { House, Scale, ShoppingBag, UserRound } from 'lucide-vue-next'
import { useCartStore } from '../../stores/cart'
import { useLocaleStore } from '../../stores/locale'
import { formatNumber } from '../../utils/currency'

const locale = useLocaleStore()
const cart = useCartStore()
</script>

<template>
  <nav class="bottom-nav glass-bottom-nav" :aria-label="locale.t('mainNavigation')">
    <RouterLink to="/" exact-active-class="active" active-class="active">
      <span class="bottom-nav-icon"><House /></span>
      <span>{{ locale.t('home') }}</span>
    </RouterLink>
    <RouterLink to="/compare" active-class="active">
      <span class="bottom-nav-icon"><Scale /></span>
      <span>{{ locale.t('compare') }}</span>
    </RouterLink>
    <RouterLink class="bottom-cart-link" to="/cart" active-class="active" :aria-label="`${locale.t('bag')}، ${formatNumber(cart.itemCount, locale.current)} ${locale.t('cartCountUnit')}`">
      <span class="bottom-nav-icon">
        <ShoppingBag />
        <span v-if="cart.itemCount > 0" class="cart-count-badge" aria-hidden="true">{{ formatNumber(Math.min(cart.itemCount, 99), locale.current) }}{{ cart.itemCount > 99 ? '+' : '' }}</span>
      </span>
      <span>{{ locale.t('bag') }}</span>
    </RouterLink>
    <RouterLink to="/account" active-class="active" :class="{ active: $route.path.startsWith('/account') }">
      <span class="bottom-nav-icon"><UserRound /></span>
      <span>{{ locale.t('account') }}</span>
    </RouterLink>
  </nav>
</template>
