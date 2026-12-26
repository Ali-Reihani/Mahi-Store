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
const password = ref('')
const confirmPassword = ref('')
const error = ref('')
const busy = ref(false)

async function submit() {
  error.value = ''
  if (password.value.length < 8) {
    error.value = locale.t('passwordRequirements')
    return
  }
  if (password.value !== confirmPassword.value) {
    error.value = locale.t('passwordsDoNotMatch')
    return
  }
  busy.value = true
  try {
    await auth.updatePassword(password.value)
    await router.replace('/account')
  } catch (reason) {
    console.error('Password update failed.', reason)
    error.value = reason instanceof Error && reason.message === 'authUnavailable'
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
        <h1>{{ locale.t('setNewPassword') }}</h1>
        <PasswordField
          id="reset-password"
          v-model="password"
          name="password"
          :label="locale.t('password')"
          autocomplete="new-password"
          :minlength="8"
        />
        <PasswordField
          id="reset-confirm-password"
          v-model="confirmPassword"
          name="confirmPassword"
          :label="locale.t('confirmPassword')"
          autocomplete="new-password"
        />
        <p v-if="error" class="notice" role="alert">{{ error }}</p>
        <button class="button button-primary" type="submit" :disabled="busy || !auth.isConfigured">
          {{ busy ? locale.t('loading') : locale.t('saveChanges') }}
        </button>
      </form>
    </div>
  </div>
</template>
