<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { TriangleAlert } from 'lucide-vue-next'
import PasswordField from '../components/common/PasswordField.vue'
import { supabase } from '../services/supabase'
import { useAuthStore } from '../stores/auth'
import { useLocaleStore } from '../stores/locale'

const auth = useAuthStore()
const locale = useLocaleStore()
const fullName = ref('')
const language = ref<'fa' | 'en' | 'tr'>('fa')
const password = ref('')
const confirmPassword = ref('')
const loading = ref(true)
const savingProfile = ref(false)
const savingPassword = ref(false)
const error = ref('')
const passwordError = ref('')
const notice = ref('')
const passwordNotice = ref('')
const email = auth.user?.email?.endsWith('@phone.mahi.invalid') ? '' : auth.user?.email ?? ''

async function loadProfile() {
  loading.value = true
  error.value = ''
  if (!supabase || !auth.user) {
    error.value = locale.t('accountLoadFailed')
    loading.value = false
    return
  }
  const result = await supabase.from('profiles').select('full_name,language').eq('id', auth.user.id).maybeSingle()
  if (result.error) {
    console.error('Unable to load account profile.', result.error)
    error.value = locale.t('accountLoadFailed')
  } else {
    fullName.value = result.data?.full_name ?? String(auth.user.user_metadata.full_name ?? '')
    language.value = result.data?.language === 'en' || result.data?.language === 'tr' ? result.data.language : 'fa'
  }
  loading.value = false
}

async function saveProfile() {
  error.value = ''
  notice.value = ''
  const name = fullName.value.trim()
  if (name.length < 2 || name.length > 120) {
    error.value = locale.t('profileNameValidation')
    return
  }
  if (!supabase || !auth.user) {
    error.value = locale.t('accountSaveFailed')
    return
  }

  savingProfile.value = true
  const result = await supabase.from('profiles')
    .update({ full_name: name, language: language.value })
    .eq('id', auth.user.id)
  if (result.error) {
    console.error('Unable to save account profile.', result.error)
    error.value = locale.t('accountSaveFailed')
  } else {
    locale.setLocale(language.value)
    notice.value = locale.t('profileSaved')
  }
  savingProfile.value = false
}

async function changePassword() {
  passwordError.value = ''
  passwordNotice.value = ''
  if (password.value.length < 8) {
    passwordError.value = locale.t('passwordRequirements')
    return
  }
  if (password.value !== confirmPassword.value) {
    passwordError.value = locale.t('passwordsDoNotMatch')
    return
  }
  if (!supabase) {
    passwordError.value = locale.t('passwordChangeFailed')
    return
  }

  savingPassword.value = true
  const result = await supabase.auth.updateUser({ password: password.value })
  if (result.error) {
    console.error('Unable to update account password.', result.error)
    passwordError.value = locale.t('passwordChangeFailed')
  } else {
    password.value = ''
    confirmPassword.value = ''
    passwordNotice.value = locale.t('passwordChanged')
  }
  savingPassword.value = false
}

onMounted(() => {
  void loadProfile().catch(reason => {
    console.error('Unable to load account profile.', reason)
    error.value = locale.t('accountLoadFailed')
    loading.value = false
  })
})
</script>

<template>
  <section class="section">
    <div class="container account-subpage">
      <RouterLink class="account-back-link" to="/account">{{ locale.t('account') }}</RouterLink>
      <h1 class="section-title">{{ locale.t('accountInformation') }}</h1>
      <p v-if="loading" class="notice" role="status">{{ locale.t('loading') }}</p>
      <div v-else class="account-profile-sections">
        <form class="summary-card account-profile-form" @submit.prevent="saveProfile">
          <label class="field">
            <span>{{ locale.t('fullName') }}</span>
            <input v-model="fullName" autocomplete="name" required minlength="2" maxlength="120" />
          </label>
          <label class="field">
            <span>{{ locale.t('email') }}</span>
            <input :value="email" type="email" readonly />
          </label>
          <label class="field">
            <span>{{ locale.t('language') }}</span>
            <select v-model="language">
              <option value="fa">فارسی</option>
              <option value="en">English</option>
              <option value="tr">Türkçe</option>
            </select>
          </label>
          <p v-if="error" class="form-error" role="alert"><TriangleAlert aria-hidden="true" />{{ error }}</p>
          <p v-if="notice" class="muted" role="status">{{ notice }}</p>
          <button class="button button-primary" type="submit" :disabled="savingProfile">
            {{ savingProfile ? locale.t('loading') : locale.t('saveChanges') }}
          </button>
        </form>

        <form class="summary-card account-profile-form" @submit.prevent="changePassword">
          <h2>{{ locale.t('changePassword') }}</h2>
          <PasswordField
            id="account-new-password"
            v-model="password"
            name="new-password"
            :label="locale.t('newPassword')"
            autocomplete="new-password"
            :minlength="8"
          />
          <PasswordField
            id="account-confirm-password"
            v-model="confirmPassword"
            name="confirm-password"
            :label="locale.t('confirmPassword')"
            autocomplete="new-password"
          />
          <p v-if="passwordError" class="form-error" role="alert"><TriangleAlert aria-hidden="true" />{{ passwordError }}</p>
          <p v-if="passwordNotice" class="muted" role="status">{{ passwordNotice }}</p>
          <button class="button button-primary" type="submit" :disabled="savingPassword">
            {{ savingPassword ? locale.t('loading') : locale.t('changePassword') }}
          </button>
        </form>
      </div>
    </div>
  </section>
</template>
