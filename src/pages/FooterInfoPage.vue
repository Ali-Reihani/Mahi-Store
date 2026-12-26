<script setup lang="ts">
import { computed } from 'vue'
import { useLocaleStore } from '../stores/locale'

type FooterInfoKey = 'about' | 'terms' | 'privacy' | 'paymentMethods'

const props = defineProps<{ pageKey: FooterInfoKey }>()
const locale = useLocaleStore()
const pages: Record<FooterInfoKey, { title: string; body: string }> = {
  about: { title: 'aboutUs', body: 'aboutPageBody' },
  terms: { title: 'terms', body: 'termsPageBody' },
  privacy: { title: 'privacy', body: 'privacyPageBody' },
  paymentMethods: { title: 'paymentMethods', body: 'paymentMethodsPageBody' },
}
const content = computed(() => pages[props.pageKey])
</script>

<template>
  <section class="section footer-info">
    <div class="container">
      <span class="eyebrow">{{ locale.t('support') }}</span>
      <h1 class="section-title">{{ locale.t(content.title) }}</h1>
      <p class="footer-info-copy">{{ locale.t(content.body) }}</p>
    </div>
  </section>
</template>
