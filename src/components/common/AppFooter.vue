<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { Check, Copy, MapPin, MessageCircle } from 'lucide-vue-next'
import { CONTACT_ADDRESS, WHATSAPP_SUPPORT } from '../../constants/contact'
import { useLocaleStore } from '../../stores/locale'
import PhoneText from './PhoneText.vue'
import SiteLogo from './SiteLogo.vue'

const locale = useLocaleStore()
const address = computed(() => CONTACT_ADDRESS[locale.current])
const copyrightYear = new Date().getFullYear()
const copyState = ref<'idle' | 'copied' | 'failed'>('idle')
let copyResetTimer: number | undefined

async function copyAddress() {
  try {
    await navigator.clipboard.writeText(address.value)
    copyState.value = 'copied'
  } catch (error) {
    console.error('Unable to copy the footer address.', error)
    copyState.value = 'failed'
  }
  if (copyResetTimer !== undefined) window.clearTimeout(copyResetTimer)
  copyResetTimer = window.setTimeout(() => {
    copyState.value = 'idle'
  }, 1800)
}

onBeforeUnmount(() => {
  if (copyResetTimer !== undefined) window.clearTimeout(copyResetTimer)
})
</script>

<template>
  <footer class="footer">
    <div class="footer-content">
      <div class="footer-brand">
        <RouterLink class="brand site-logo-link" to="/"><SiteLogo variant="footer" /></RouterLink>
        <p>{{ locale.t('tagline') }}</p>
      </div>

      <nav class="footer-main-links" :aria-label="locale.t('discover')">
        <RouterLink to="/products?category=Women">{{ locale.t('women') }}</RouterLink>
        <RouterLink to="/products?category=Men">{{ locale.t('men') }}</RouterLink>
        <RouterLink to="/products">{{ locale.t('newArrivals') }}</RouterLink>
        <RouterLink to="/account/orders">{{ locale.t('trackOrder') }}</RouterLink>
        <RouterLink to="/contact">{{ locale.t('contactUs') }}</RouterLink>
      </nav>

      <section class="footer-support" :aria-label="locale.t('support')">
        <p class="footer-support-label">{{ locale.t('support') }}</p>
        <div class="footer-support-buttons">
          <a :href="WHATSAPP_SUPPORT.iran.whatsappUrl" target="_blank" rel="noopener noreferrer">
            <span class="footer-support-title"><MessageCircle aria-hidden="true" />{{ locale.t('whatsappSupportIran') }}</span>
            <PhoneText>{{ WHATSAPP_SUPPORT.iran.displayNumber }}</PhoneText>
          </a>
          <a :href="WHATSAPP_SUPPORT.turkey.whatsappUrl" target="_blank" rel="noopener noreferrer">
            <span class="footer-support-title"><MessageCircle aria-hidden="true" />{{ locale.t('whatsappSupportTurkey') }}</span>
            <PhoneText>{{ WHATSAPP_SUPPORT.turkey.displayNumber }}</PhoneText>
          </a>
        </div>
      </section>

      <div class="footer-address">
        <MapPin aria-hidden="true" />
        <bdi :dir="locale.current === 'fa' ? 'rtl' : 'ltr'">{{ address }}</bdi>
        <button
          type="button"
          class="footer-copy-address"
          :aria-label="copyState === 'copied' ? locale.t('addressCopied') : locale.t('copyAddress')"
          @click="copyAddress"
        >
          <Check v-if="copyState === 'copied'" aria-hidden="true" />
          <Copy v-else aria-hidden="true" />
          <span>{{ copyState === 'copied' ? locale.t('addressCopied') : locale.t('copyAddress') }}</span>
        </button>
        <span class="sr-only" aria-live="polite">{{ copyState === 'failed' ? locale.t('copyFailed') : '' }}</span>
      </div>

      <div class="footer-divider" aria-hidden="true" />

      <div class="footer-bottom">
        <nav class="footer-legal" :aria-label="locale.t('aboutUs')">
          <RouterLink to="/about">{{ locale.t('aboutUs') }}</RouterLink>
          <span aria-hidden="true">·</span>
          <RouterLink to="/terms">{{ locale.t('terms') }}</RouterLink>
          <span aria-hidden="true">·</span>
          <RouterLink to="/privacy">{{ locale.t('privacy') }}</RouterLink>
          <span aria-hidden="true">·</span>
          <RouterLink to="/payment-methods">{{ locale.t('paymentMethods') }}</RouterLink>
        </nav>
        <small class="footer-copyright">© {{ copyrightYear }} MAHI</small>
      </div>
    </div>
  </footer>
</template>
