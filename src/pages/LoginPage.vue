<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useLocaleStore } from '../stores/locale'
import { useAuthStore } from '../stores/auth'
import { PHONE_ACCOUNT_RECOVERY_MESSAGE } from '../constants/support'
import { resolveAuthIdentity } from '../utils/authIdentity'
import SiteLogo from '../components/common/SiteLogo.vue'
import PasswordField from '../components/common/PasswordField.vue'
import { WHATSAPP_SUPPORT } from '../constants/contact'

const locale = useLocaleStore()
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const identity = ref('')
const password = ref('')
const error = ref(auth.error === 'authUnavailable'
  ? locale.t('authUnavailable')
  : auth.error === 'accountBlocked' ? locale.t('accountBlocked') : '')
const busy = ref(false)
const isPhoneIdentity = computed(() => resolveAuthIdentity(identity.value)?.kind === 'phone')

async function submit() {
  error.value = ''
  auth.error = ''
  busy.value = true
  try {
    await auth.signIn(identity.value, password.value)
    if (route.query.admin === '1' && !auth.isAdminOrStaff) {
      error.value = locale.t('adminAccessRequired')
      return
    }
    const redirect = typeof route.query.redirect === 'string'
      ? route.query.redirect
      : auth.isAdminOrStaff ? '/admin/dashboard' : '/account'
    await router.replace(redirect)
  } catch (reason) {
    console.error('Sign-in failed.', reason)
    const code = reason instanceof Error ? reason.message : ''
    error.value = code === 'wrongPhoneOrPassword'
      ? 'شماره موبایل یا رمز عبور اشتباه است.'
      : code === 'invalidPhone'
        ? 'شماره موبایل معتبر وارد کنید.'
        : code === 'authUnavailable'
          ? locale.t('authUnavailable')
          : code === 'accountBlocked'
            ? locale.t('accountBlocked')
            : locale.t('loginFailed')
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
        <h1>{{ locale.t('welcomeBack') }}</h1>
        <p v-if="!auth.isConfigured" class="notice" role="status">{{ locale.t('supabaseNotice') }}</p>
        <label class="field">
          <span>{{ locale.t('mobileOrEmail') }}</span>
          <input v-model="identity" type="text" autocomplete="username" :placeholder="locale.t('mobileOrEmail')" required />
        </label>
        <PasswordField
          id="login-password"
          v-model="password"
          name="password"
          :label="locale.t('password')"
          autocomplete="current-password"
        />
        <p v-if="error" class="notice" role="alert">{{ error }}</p>
        <button class="button button-primary" type="submit" :disabled="busy || !auth.isConfigured">
          {{ busy ? locale.t('loading') : locale.t('login') }}
        </button>
        <p v-if="isPhoneIdentity" class="muted" style="text-align:center;margin-top:12px">
          {{ PHONE_ACCOUNT_RECOVERY_MESSAGE }}
          <a :href="WHATSAPP_SUPPORT.iran.whatsappUrl" target="_blank" rel="noopener noreferrer" style="color:var(--black)">
            {{ locale.t('contactSupport') }}
          </a>
        </p>
        <p v-else class="muted" style="text-align:center;margin-top:12px">
          <RouterLink to="/forgot-password" style="color:var(--black)">{{ locale.t('forgotPassword') }}</RouterLink>
        </p>
        <p class="muted" style="text-align:center;margin-top:20px">
          <RouterLink to="/signup" style="color:var(--black)">{{ locale.t('createAccount') }}</RouterLink>
        </p>
      </form>
    </div>
  </div>
</template>
