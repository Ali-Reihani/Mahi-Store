<script setup lang="ts">
import { useLocaleStore } from '../stores/locale'
const locale=useLocaleStore()
</script>
<template><section class="section"><div class="container" style="text-align:center"><span class="eyebrow">404</span><h1 class="section-title">{{locale.t('notFound')}}</h1><RouterLink class="button button-primary" to="/">{{locale.t('returnHome')}}</RouterLink></div></section></template>
