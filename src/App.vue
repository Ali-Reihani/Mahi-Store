<script setup lang="ts">
import { onMounted, watchEffect } from 'vue'
import { useLocaleStore } from './stores/locale'
import { useCatalogMediaStore } from './stores/catalogMedia'
import { usePricingStore } from './stores/pricing'
import { loadPublishedProducts } from './data/products'
const locale = useLocaleStore()
const media = useCatalogMediaStore()
const pricing = usePricingStore()
onMounted(() => {
  void Promise.all([media.load(), pricing.load(), loadPublishedProducts()]).catch(error => {
    console.error('Unable to load storefront settings from Supabase.', error)
    if (!media.loaded) media.loadError = locale.t('catalogMediaUnavailable')
  })
})
watchEffect(() => {
  document.documentElement.lang = locale.current
  document.documentElement.dir = locale.current === 'fa' ? 'rtl' : 'ltr'
})
</script>
<template><RouterView /></template>
