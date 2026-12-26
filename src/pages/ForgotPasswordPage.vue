<script setup lang="ts">
import { computed, ref } from 'vue'
import { useLocaleStore } from '../stores/locale'
import { useAuthStore } from '../stores/auth'
import { PHONE_ACCOUNT_RECOVERY_MESSAGE } from '../constants/support'
import { resolveAuthIdentity } from '../utils/authIdentity'
import SiteLogo from '../components/common/SiteLogo.vue'
import { WHATSAPP_SUPPORT } from '../constants/contact'

const locale = useLocaleStore()
const auth = useAuthStore()
const identity = ref('')
const error = ref('')
const submitted = ref(false)
const busy = ref(false)
const isPhoneIdentity = computed(() => resolveAuthIdentity(identity.value)?.kind === 'phone')

async function submit() {
  error.value = ''
  if (isPhoneIdentity.value) return
  if (!identity.value.trim().includes('@')) {
    error.value = 'شماره موبایل یا ایمیل معتبر وارد کنید.'
    return
  }
  busy.value = true
  try {
    await auth.requestPasswordReset(identity.value)
    submitted.value = true
  } catch (reason) {
    console.error('Password reset request failed.', reason)
    const code = reason instanceof Error ? reason.message : ''
    error.value = code === 'phonePasswordRecoverySupport'
      ? PHONE_ACCOUNT_RECOVERY_MESSAGE
      : code === 'authUnavailable'
        ? locale.t('authUnavailable')
        : locale.t('passwordResetFailed')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="auth-layout">
    <div class="auth-visual" />
    <div class="auth-panel">
      <form class="auth-card" @submit.prevent="submit">
        <RouterLink class="brand site-logo-link" to="/"><SiteLogo variant="auth" /></RouterLink>
        <h1>{{ locale.t('forgotPassword') }}</h1>
        <p v-if="!auth.isConfigured" class="notice" role="status">{{ locale.t('authUnavailable') }}</p>
        <template v-if="!submitted">
          <label class="field">
            <span>{{ locale.t('mobileOrEmail') }}</span>
            <input v-model="identity" type="text" autocomplete="username" required />
          </label>
          <template v-if="isPhoneIdentity">
            <p class="notice" role="status">{{ PHONE_ACCOUNT_RECOVERY_MESSAGE }}</p>
            <a class="button button-outline" :href="WHATSAPP_SUPPORT.iran.whatsappUrl" target="_blank" rel="noopener noreferrer">
              {{ locale.t('contactSupport') }}
            </a>
          </template>
          <template v-else>
            <p class="muted">{{ locale.t('emailResetOnly') }}</p>
            <p v-if="error" class="notice" role="alert">{{ error }}</p>
            <button class="button button-primary" type="submit" :disabled="busy || !auth.isConfigured">
              {{ busy ? locale.t('loading') : locale.t('sendResetLink') }}
            </button>
          </template>
        </template>
        <p v-else class="notice" role="status">{{ locale.t('passwordResetSent') }}</p>
        <p class="muted" style="text-align:center;margin-top:20px">
          <RouterLink to="/login" style="color:var(--black)">{{ locale.t('login') }}</RouterLink>
        </p>
      </form>
    </div>
  </div>
</template>
