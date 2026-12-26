<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { Check, Copy } from 'lucide-vue-next'
import { CONTACT_ADDRESS, WHATSAPP_SUPPORT } from '../constants/contact'
import { useLocaleStore } from '../stores/locale'
import PhoneText from '../components/common/PhoneText.vue'

const locale = useLocaleStore()
const address = computed(() => CONTACT_ADDRESS[locale.current])
const copyState = ref<'idle' | 'copied' | 'failed'>('idle')
const descriptionMeta = document.querySelector<HTMLMetaElement>('meta[name="description"]')
const previousTitle = document.title
const previousDescription = descriptionMeta?.content ?? ''
let copyResetTimer: number | undefined

function updatePageMeta() {
  document.title = locale.t('contactMetaTitle')
  if (descriptionMeta) descriptionMeta.content = locale.t('contactMetaDescription')
}

async function copyAddress() {
  try {
    await navigator.clipboard.writeText(address.value)
    copyState.value = 'copied'
  } catch (reason) {
    console.error('Unable to copy the contact address.', reason)
    copyState.value = 'failed'
  }
  if (copyResetTimer !== undefined) window.clearTimeout(copyResetTimer)
  copyResetTimer = window.setTimeout(() => {
    copyState.value = 'idle'
  }, 1800)
}

watch(() => locale.current, updatePageMeta, { immediate: true })

onBeforeUnmount(() => {
  document.title = previousTitle
  if (descriptionMeta) descriptionMeta.content = previousDescription
  if (copyResetTimer !== undefined) window.clearTimeout(copyResetTimer)
})
</script>

<template>
  <section class="section contact-page">
    <div class="container">
      <span class="eyebrow">{{ locale.t('support') }}</span>
      <h1 class="section-title">{{ locale.t('contactUs') }}</h1>
      <p class="contact-intro">{{ locale.t('contactIntro') }}</p>

      <div class="contact-rows">
        <div class="contact-row">
          <strong>{{ locale.t('whatsappSupportIran') }}</strong>
          <PhoneText>{{ WHATSAPP_SUPPORT.iran.displayNumber }}</PhoneText>
          <a :href="WHATSAPP_SUPPORT.iran.whatsappUrl" target="_blank" rel="noopener noreferrer">
            {{ locale.t('openWhatsApp') }}
          </a>
        </div>
        <div class="contact-row">
          <strong>{{ locale.t('whatsappSupportTurkey') }}</strong>
          <PhoneText>{{ WHATSAPP_SUPPORT.turkey.displayNumber }}</PhoneText>
          <a :href="WHATSAPP_SUPPORT.turkey.whatsappUrl" target="_blank" rel="noopener noreferrer">
            {{ locale.t('openWhatsApp') }}
          </a>
        </div>
        <div class="contact-row contact-address-row">
          <strong>{{ locale.t('addressLabel') }}</strong>
          <bdi class="contact-address-text" dir="ltr">{{ address }}</bdi>
          <button
            class="contact-copy-button"
            type="button"
            :aria-label="copyState === 'copied' ? locale.t('addressCopied') : locale.t('copyAddress')"
            :title="copyState === 'copied' ? locale.t('addressCopied') : locale.t('copyAddress')"
            @click="copyAddress"
          >
            <Check v-if="copyState === 'copied'" aria-hidden="true" />
            <Copy v-else aria-hidden="true" />
            <span>{{ copyState === 'copied' ? locale.t('addressCopied') : locale.t('copyAddress') }}</span>
          </button>
        </div>
      </div>
      <p v-if="copyState === 'failed'" class="notice" role="alert">{{ locale.t('copyFailed') }}</p>
    </div>
  </section>
</template>
