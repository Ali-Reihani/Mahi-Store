<script setup lang="ts">
import { useLocaleStore } from '../stores/locale'
const locale=useLocaleStore()
</script>
<template><section class="section"><div class="container"><span class="eyebrow">{{locale.t('savedItems')}}</span><h1 class="section-title">{{locale.t('favorites')}}</h1><div class="wishlist-empty"><p>{{ locale.t('wishlistEmpty') }}</p><RouterLink class="button button-outline" to="/products">{{ locale.t('browseProducts') }}</RouterLink></div></div></section></template>
