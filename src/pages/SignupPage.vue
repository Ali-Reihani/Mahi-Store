<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useLocaleStore } from '../stores/locale'
import { useAuthStore } from '../stores/auth'
import SiteLogo from '../components/common/SiteLogo.vue'
import PasswordField from '../components/common/PasswordField.vue'

const locale = useLocaleStore()
const auth = useAuthStore()
const router = useRouter()
const fullName = ref('')
const identity = ref('')
const password = ref('')
const confirmPassword = ref('')
const verificationMode = ref<'email' | null>(null)
const error = ref('')
const busy = ref(false)

async function submit() {
  error.value = ''
  busy.value = true
  try {
    if (password.value.length < 8) throw new Error('passwordTooShort')
    if (password.value !== confirmPassword.value) {
      error.value = locale.t('passwordsDoNotMatch')
      return
    }
    verificationMode.value = await auth.signUp(identity.value, password.value, fullName.value)
    if (!verificationMode.value) await router.replace('/account')
  } catch (reason) {
    console.error('Sign-up failed.', reason)
    const code = reason instanceof Error ? reason.message : ''
    error.value = code === 'passwordTooShort'
      ? 'رمز عبور باید حداقل ۸ نویسه باشد.'
      : code === 'phoneAlreadyRegistered'
        ? 'این شماره موبایل قبلاً ثبت شده است.'
        : code === 'invalidPhone'
          ? 'شماره موبایل یا ایمیل معتبر وارد کنید.'
          : code === 'phoneEmailConfirmationRequired'
            ? 'برای فعال شدن حساب شماره‌ای، تأیید ایمیل Supabase باید غیرفعال باشد.'
            : code === 'authUnavailable'
              ? locale.t('authUnavailable')
              : locale.t('signupFailed')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="auth-layout">
    <div class="auth-visual" />
    <div class="auth-panel">
      <form v-if="!verificationMode" class="auth-card" @submit.prevent="submit">
        <RouterLink class="brand site-logo-link" to="/"><SiteLogo variant="auth" /></RouterLink>
        <h1>{{ locale.t('createAccount') }}</h1>
        <p v-if="!auth.isConfigured" class="notice" role="status">{{ locale.t('supabaseNotice') }}</p>
        <label class="field">
          <span>{{ locale.t('fullName') }}</span>
          <input v-model="fullName" autocomplete="name" required />
        </label>
        <label class="field">
          <span>{{ locale.t('mobileOrEmail') }}</span>
          <input v-model="identity" type="text" autocomplete="username" :placeholder="locale.t('mobileOrEmail')" required />
        </label>
        <PasswordField
          id="signup-password"
          v-model="password"
          name="password"
          :label="locale.t('password')"
          autocomplete="new-password"
          :minlength="8"
        />
        <PasswordField
          id="signup-confirm-password"
          v-model="confirmPassword"
          name="confirmPassword"
          :label="locale.t('confirmPassword')"
          autocomplete="new-password"
        />
        <label class="auth-terms"><input type="checkbox" required /> {{ locale.t('acceptTerms') }}</label>
        <p v-if="error" class="notice" role="alert">{{ error }}</p>
        <button class="button button-primary" type="submit" :disabled="busy || !auth.isConfigured">
          {{ busy ? locale.t('loading') : locale.t('createAccount') }}
        </button>
        <p class="muted" style="text-align:center">
          {{ locale.t('alreadyRegistered') }} <RouterLink to="/login" style="color:var(--black)">{{ locale.t('login') }}</RouterLink>
        </p>
      </form>

      <div v-else class="auth-card">
        <RouterLink class="brand site-logo-link" to="/"><SiteLogo variant="auth" /></RouterLink>
        <h1>{{ locale.t('checkEmail') }}</h1>
        <p class="muted">{{ locale.t('emailVerificationSent') }}</p>
        <RouterLink class="button button-primary" to="/login">{{ locale.t('login') }}</RouterLink>
      </div>
    </div>
  </div>
</template>
