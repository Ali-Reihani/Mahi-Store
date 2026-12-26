<script setup lang="ts">
import { computed, onUnmounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import AppHeader from '../components/common/AppHeader.vue'
import AppFooter from '../components/common/AppFooter.vue'
import BottomNavigation from '../components/common/BottomNavigation.vue'

const route = useRoute()
const isCheckout = computed(() => route.path === '/checkout')
const isHome = computed(() => route.path === '/')
const stopCheckoutWatch = watch(isCheckout, active => {
  document.body.classList.toggle('checkout-active', active)
}, { immediate: true })

onUnmounted(() => {
  stopCheckoutWatch()
  document.body.classList.remove('checkout-active')
})
</script>
<template>
  <div :class="{ 'main-layout-checkout': isCheckout, 'main-layout-home': isHome }">
    <AppHeader />
    <main><RouterView /></main>
    <AppFooter />
    <BottomNavigation />
  </div>
</template>
