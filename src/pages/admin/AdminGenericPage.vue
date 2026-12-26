<script setup lang="ts">
import { computed } from 'vue'
import { useLocaleStore } from '../../stores/locale'
const props = defineProps<{title:string,columns?:string[]}>()
const locale = useLocaleStore()
const titleKeys: Record<string, string> = {
  Stores: 'stores',
  Orders: 'orders',
  'Order details': 'orderDetails',
  Customers: 'customers',
  Categories: 'categories',
  'Exchange rates': 'exchange',
}
const localizedTitle = computed(() => locale.t(titleKeys[props.title] ?? props.title))
</script>
<template><div><span class="eyebrow">{{locale.t('administration')}}</span><h1 class="section-title" style="font-size:38px">{{localizedTitle}}</h1><div class="summary-card"><p class="muted">{{locale.t('adminManagementNotice')}}</p><button class="button button-primary" style="margin-top:12px">{{locale.t('addNew')}}</button></div></div></template>
