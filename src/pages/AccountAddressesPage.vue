<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { Pencil, Plus, Trash2, TriangleAlert } from 'lucide-vue-next'
import SearchableSelect from '../components/common/SearchableSelect.vue'
import { IRAN_PROVINCES, citiesForProvince } from '../data/iran-locations'
import { supabase } from '../services/supabase'
import { useAuthStore } from '../stores/auth'
import { useLocaleStore } from '../stores/locale'
import { normalizeDigits, normalizeIranMobile } from '../utils/checkoutValidation'

interface SavedAddress {
  id: string
  recipient_name: string
  phone: string
  province: string
  city: string
  address_line: string
  postal_code: string
  is_default: boolean
}

const auth = useAuthStore()
const locale = useLocaleStore()
const addresses = ref<SavedAddress[]>([])
const loading = ref(true)
const saving = ref(false)
const deletingId = ref('')
const error = ref('')
const fieldErrors = reactive<Record<string, string>>({})
const editingId = ref('')
const formVisible = ref(false)
const notice = ref('')
const form = reactive({
  recipient_name: '',
  phone: '',
  province: '',
  city: '',
  address_line: '',
  postal_code: '',
  is_default: false,
})
const availableCities = computed(() => citiesForProvince(form.province))

function setProvince(value: string) {
  if (form.province !== value) form.city = ''
  form.province = value
}

function resetForm() {
  editingId.value = ''
  Object.assign(form, { recipient_name: '', phone: '', province: '', city: '', address_line: '', postal_code: '', is_default: false })
  for (const key of Object.keys(fieldErrors)) delete fieldErrors[key]
}

function editAddress(address: SavedAddress) {
  Object.assign(form, {
    recipient_name: address.recipient_name,
    phone: address.phone,
    province: address.province,
    city: address.city,
    address_line: address.address_line,
    postal_code: address.postal_code,
    is_default: address.is_default,
  })
  editingId.value = address.id
  formVisible.value = true
  notice.value = ''
}

async function loadAddresses() {
  loading.value = true
  error.value = ''
  if (!supabase || !auth.user) {
    error.value = locale.t('accountLoadFailed')
    loading.value = false
    return
  }
  const result = await supabase.from('addresses').select('*').eq('user_id', auth.user.id).order('is_default', { ascending: false })
  if (result.error) {
    console.error('Unable to load saved addresses.', result.error)
    error.value = locale.t('accountLoadFailed')
  } else {
    addresses.value = result.data as SavedAddress[]
  }
  loading.value = false
}

function validateForm(): boolean {
  for (const key of Object.keys(fieldErrors)) delete fieldErrors[key]
  const phone = normalizeIranMobile(form.phone)
  const postalCode = normalizeDigits(form.postal_code)
  if (form.recipient_name.trim().length < 2 || form.recipient_name.trim().length > 120) fieldErrors.recipient_name = locale.t('profileNameValidation')
  if (!phone) fieldErrors.phone = locale.t('addressPhoneInvalid')
  if (!IRAN_PROVINCES.includes(form.province)) fieldErrors.province = locale.t('addressProvinceInvalid')
  if (!availableCities.value.includes(form.city)) fieldErrors.city = locale.t('addressCityInvalid')
  if (form.address_line.trim().length < 5) fieldErrors.address_line = locale.t('addressLineInvalid')
  if (!/^\d{10}$/.test(postalCode)) fieldErrors.postal_code = locale.t('addressPostalInvalid')
  return Object.keys(fieldErrors).length === 0
}

async function saveAddress() {
  error.value = ''
  notice.value = ''
  if (!validateForm()) return
  if (!supabase || !auth.user) {
    error.value = locale.t('accountSaveFailed')
    return
  }
  saving.value = true
  const result = await supabase.rpc('save_address', {
    p_address_id: editingId.value || null,
    p_recipient_name: form.recipient_name.trim(),
    p_phone: normalizeIranMobile(form.phone),
    p_province: form.province,
    p_city: form.city,
    p_address_line: form.address_line.trim(),
    p_postal_code: normalizeDigits(form.postal_code),
    p_is_default: form.is_default,
  })
  if (result.error) {
    console.error('Unable to save address.', result.error)
    error.value = locale.t('accountSaveFailed')
  } else {
    formVisible.value = false
    resetForm()
    notice.value = locale.t('addressSaved')
    await loadAddresses()
  }
  saving.value = false
}

async function deleteAddress(id: string) {
  if (!supabase || !auth.user) {
    error.value = locale.t('accountSaveFailed')
    return
  }
  error.value = ''
  deletingId.value = id
  const result = await supabase.from('addresses').delete().eq('id', id).eq('user_id', auth.user.id)
  if (result.error) {
    console.error('Unable to delete saved address.', result.error)
    error.value = locale.t('accountSaveFailed')
  } else {
    addresses.value = addresses.value.filter(address => address.id !== id)
    notice.value = locale.t('addressDeleted')
  }
  deletingId.value = ''
}

onMounted(() => {
  void loadAddresses().catch(reason => {
    console.error('Unable to load saved addresses.', reason)
    error.value = locale.t('accountLoadFailed')
    loading.value = false
  })
})
</script>

<template>
  <section class="section">
    <div class="container account-subpage">
      <RouterLink class="account-back-link" to="/account">{{ locale.t('account') }}</RouterLink>
      <div class="account-address-heading">
        <h1 class="section-title">{{ locale.t('myAddresses') }}</h1>
        <button class="button button-outline" type="button" @click="formVisible = !formVisible; resetForm()">
          <Plus aria-hidden="true" />{{ locale.t('addNew') }}
        </button>
      </div>
      <p v-if="notice" class="muted" role="status">{{ notice }}</p>
      <p v-if="error" class="form-error" role="alert"><TriangleAlert aria-hidden="true" />{{ error }}</p>
      <p v-if="loading" class="notice" role="status">{{ locale.t('loading') }}</p>

      <form v-if="formVisible" class="summary-card account-profile-form account-address-form" @submit.prevent="saveAddress">
        <label class="field">
          <span>{{ locale.t('fullName') }}</span>
          <input v-model="form.recipient_name" autocomplete="name" required minlength="2" maxlength="120" />
          <small v-if="fieldErrors.recipient_name" class="field-error">{{ fieldErrors.recipient_name }}</small>
        </label>
        <label class="field">
          <span>{{ locale.t('mobile') }}</span>
          <input v-model="form.phone" type="tel" autocomplete="tel" required />
          <small v-if="fieldErrors.phone" class="field-error">{{ fieldErrors.phone }}</small>
        </label>
        <SearchableSelect
          id="saved-address-province"
          name="province"
          :label="locale.t('province')"
          :model-value="form.province"
          @update:model-value="setProvince"
          :options="IRAN_PROVINCES"
          :placeholder="locale.t('searchProvince')"
          :empty-message="locale.t('noSearchResults')"
          :error="fieldErrors.province"
        />
        <SearchableSelect
          id="saved-address-city"
          name="city"
          :label="locale.t('city')"
          v-model="form.city"
          :options="availableCities"
          :placeholder="locale.t('searchCity')"
          :empty-message="locale.t('noSearchResults')"
          :disabled="!form.province"
          :error="fieldErrors.city"
        />
        <label class="field">
          <span>{{ locale.t('address') }}</span>
          <textarea v-model="form.address_line" required minlength="5" autocomplete="street-address" />
          <small v-if="fieldErrors.address_line" class="field-error">{{ fieldErrors.address_line }}</small>
        </label>
        <label class="field">
          <span>{{ locale.t('postalCode') }}</span>
          <input v-model="form.postal_code" inputmode="numeric" autocomplete="postal-code" required />
          <small v-if="fieldErrors.postal_code" class="field-error">{{ fieldErrors.postal_code }}</small>
        </label>
        <label class="account-default-address">
          <input v-model="form.is_default" type="checkbox" />
          <span>{{ locale.t('setDefaultAddress') }}</span>
        </label>
        <div class="account-address-actions">
          <button class="button button-primary" type="submit" :disabled="saving">{{ saving ? locale.t('loading') : locale.t('saveChanges') }}</button>
          <button class="button button-outline" type="button" @click="formVisible = false; resetForm()">{{ locale.t('cancel') }}</button>
        </div>
      </form>

      <div v-if="!loading && !addresses.length && !formVisible" class="account-empty-orders">{{ locale.t('noSavedAddresses') }}</div>
      <ul class="account-address-list">
        <li v-for="address in addresses" :key="address.id" class="account-address-item">
          <div>
            <strong>{{ address.recipient_name }} <span v-if="address.is_default" class="status">{{ locale.t('defaultAddress') }}</span></strong>
            <p>{{ address.province }}، {{ address.city }} — {{ address.address_line }}</p>
            <p><bdi dir="ltr">{{ address.phone }}</bdi> · {{ address.postal_code }}</p>
          </div>
          <div class="account-address-item-actions">
            <button type="button" class="icon-button" :aria-label="locale.t('edit')" @click="editAddress(address)"><Pencil aria-hidden="true" /></button>
            <button type="button" class="icon-button" :aria-label="locale.t('delete')" :disabled="deletingId === address.id" @click="deleteAddress(address.id)"><Trash2 aria-hidden="true" /></button>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>
