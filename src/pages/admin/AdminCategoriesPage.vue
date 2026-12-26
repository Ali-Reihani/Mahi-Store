<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { supabase } from '../../services/supabase'
import { useLocaleStore } from '../../stores/locale'

interface CategoryRecord {
  id: string
  slug: string
  name_en: string
  name_fa: string
  parent_id: string | null
  sort_order: number
  is_active: boolean
}

const locale = useLocaleStore()
const categories = ref<CategoryRecord[]>([])
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const success = ref('')
const form = reactive({
  slug: '',
  nameEn: '',
  nameFa: '',
  parentId: '',
  sortOrder: 0,
})

function wouldCreateParentCycle(categoryId: string, parentId: string | null) {
  const visited = new Set<string>()
  let current = categories.value.find(category => category.id === parentId)
  while (current && !visited.has(current.id)) {
    if (current.id === categoryId) return true
    visited.add(current.id)
    current = categories.value.find(category => category.id === current?.parent_id)
  }
  return false
}

async function loadCategories() {
  if (!supabase) {
    error.value = locale.t('supabaseNotice')
    return
  }
  loading.value = true
  error.value = ''
  try {
    const { data, error: resultError } = await supabase.from('categories')
      .select('id,slug,name_en,name_fa,parent_id,sort_order,is_active')
      .order('sort_order')
      .order('name_en')
    if (resultError) throw resultError
    categories.value = (data ?? []) as CategoryRecord[]
  } catch (reason) {
    console.error('Unable to load categories.', reason)
    error.value = locale.t('categoriesLoadFailed')
  } finally {
    loading.value = false
  }
}

async function createCategory() {
  error.value = ''
  success.value = ''
  if (!supabase) {
    error.value = locale.t('supabaseNotice')
    return
  }
  const slug = form.slug.trim().toLowerCase()
  const sortOrder = Number(form.sortOrder)
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
    || form.nameEn.trim().length < 2
    || form.nameFa.trim().length < 2
    || !Number.isInteger(sortOrder)
    || (form.parentId && !categories.value.some(category => category.id === form.parentId))) {
    error.value = locale.t('invalidCategory')
    return
  }

  saving.value = true
  try {
    const { error: insertError } = await supabase.from('categories').insert({
      slug,
      name_en: form.nameEn.trim(),
      name_fa: form.nameFa.trim(),
      parent_id: form.parentId || null,
      sort_order: sortOrder,
      is_active: true,
    })
    if (insertError) throw insertError
    form.slug = ''
    form.nameEn = ''
    form.nameFa = ''
    form.parentId = ''
    form.sortOrder = 0
    success.value = locale.t('categoryCreated')
    await loadCategories()
  } catch (reason) {
    console.error('Unable to create category.', reason)
    error.value = locale.t('categorySaveFailed')
  } finally {
    saving.value = false
  }
}

async function saveCategory(category: CategoryRecord) {
  if (!supabase) return
  error.value = ''
  success.value = ''
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(category.slug.trim())
    || category.name_en.trim().length < 2
    || category.name_fa.trim().length < 2
    || !Number.isInteger(Number(category.sort_order))
    || wouldCreateParentCycle(category.id, category.parent_id)) {
    error.value = locale.t('invalidCategory')
    return
  }
  try {
    const { error: updateError } = await supabase.from('categories').update({
      slug: category.slug.trim().toLowerCase(),
      name_en: category.name_en.trim(),
      name_fa: category.name_fa.trim(),
      parent_id: category.parent_id || null,
      sort_order: Number(category.sort_order),
      is_active: category.is_active,
      updated_at: new Date().toISOString(),
    }).eq('id', category.id)
    if (updateError) throw updateError
    success.value = locale.t('categorySaved')
    await loadCategories()
  } catch (reason) {
    console.error('Unable to save category.', reason)
    error.value = locale.t('categorySaveFailed')
  }
}

onMounted(() => { void loadCategories() })
</script>

<template>
  <div>
    <div class="page-heading">
      <div>
        <span class="eyebrow">{{ locale.t('administration') }}</span>
        <h1 class="section-title" style="font-size:38px">{{ locale.t('categories') }}</h1>
      </div>
    </div>
    <section class="summary-card">
      <h2>{{ locale.t('addCategory') }}</h2>
      <form class="pricing-settings-form" @submit.prevent="createCategory">
        <label class="field">
          <span>{{ locale.t('categorySlug') }}</span>
          <input v-model="form.slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" autocomplete="off" />
        </label>
        <label class="field">
          <span>{{ locale.t('nameEnglish') }}</span>
          <input v-model="form.nameEn" required />
        </label>
        <label class="field">
          <span>{{ locale.t('namePersian') }}</span>
          <input v-model="form.nameFa" required />
        </label>
        <label class="field">
          <span>{{ locale.t('parentCategory') }}</span>
          <select v-model="form.parentId">
            <option value="">{{ locale.t('none') }}</option>
            <option v-for="category in categories" :key="category.id" :value="category.id">{{ category.name_en }}</option>
          </select>
        </label>
        <label class="field">
          <span>{{ locale.t('sortOrder') }}</span>
          <input v-model.number="form.sortOrder" type="number" step="1" required />
        </label>
        <button class="button button-dark" type="submit" :disabled="saving">
          {{ saving ? locale.t('loading') : locale.t('addCategory') }}
        </button>
      </form>

      <p v-if="loading" class="muted" role="status">{{ locale.t('loading') }}</p>
      <p v-if="error" class="notice" role="alert">{{ error }}</p>
      <p v-if="success" class="muted" role="status">{{ success }}</p>
      <div v-for="category in categories" :key="category.id" class="admin-category-row">
        <label class="field">
          <span>{{ locale.t('categorySlug') }}</span>
          <input v-model="category.slug" />
        </label>
        <label class="field">
          <span>{{ locale.t('nameEnglish') }}</span>
          <input v-model="category.name_en" />
        </label>
        <label class="field">
          <span>{{ locale.t('namePersian') }}</span>
          <input v-model="category.name_fa" />
        </label>
        <label class="field">
          <span>{{ locale.t('parentCategory') }}</span>
          <select v-model="category.parent_id">
            <option :value="null">{{ locale.t('none') }}</option>
            <option v-for="parent in categories.filter(item => item.id !== category.id)" :key="parent.id" :value="parent.id">
              {{ parent.name_en }}
            </option>
          </select>
        </label>
        <label class="field">
          <span>{{ locale.t('sortOrder') }}</span>
          <input v-model.number="category.sort_order" type="number" step="1" />
        </label>
        <label class="field admin-category-active">
          <span><input v-model="category.is_active" type="checkbox" /> {{ locale.t('active') }}</span>
        </label>
        <button class="button button-outline" type="button" @click="saveCategory(category)">
          {{ locale.t('saveChanges') }}
        </button>
      </div>
    </section>
  </div>
</template>
