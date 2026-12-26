<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { Search } from 'lucide-vue-next'
import { useRoute, useRouter } from 'vue-router'
import { products } from '../data/products'
import ProductCard from '../components/product/ProductCard.vue'
import { useLocaleStore } from '../stores/locale'
import { formatNumber } from '../utils/currency'
import type { Product } from '../types/product'

const locale = useLocaleStore()
const route = useRoute()
const router = useRouter()
const query = ref(typeof route.query.q === 'string' ? route.query.q : '')
const results = ref<Product[]>([])
const loading = ref(true)
const error = ref('')
let searchTimer: number | undefined

const categoryKeys: Record<string, string> = {
  women: 'women', men: 'men', shoes: 'shoes', bags: 'bags',
  accessories: 'accessories', kids: 'kids', beauty: 'beauty',
}

function categoryLabel(product: Product) {
  const key = categoryKeys[product.categorySlug]
  if (locale.current === 'fa') return product.categoryFa
  if (locale.current === 'tr' && key) return locale.t(key)
  return product.category
}

function runSearch() {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
  loading.value = true
  error.value = ''
  searchTimer = window.setTimeout(() => {
    try {
      const term = query.value.trim().toLocaleLowerCase(locale.current)
      results.value = term
        ? products.filter(product => [
          product.name,
          product.nameFa,
          product.nameTr,
          product.brand,
          product.category,
          product.categoryFa,
          categoryLabel(product),
        ].some(value => value.toLocaleLowerCase(locale.current).includes(term)))
        : products
    } catch (reason) {
      console.error('Unable to search products.', reason)
      error.value = locale.t('searchLoadFailed')
    } finally {
      loading.value = false
    }
  }, 180)
}

watch(() => route.query.q, value => {
  query.value = typeof value === 'string' ? value : ''
  runSearch()
}, { immediate: true })
watch(() => locale.current, runSearch)

function submitSearch() {
  const value = query.value.trim()
  void router.replace({ path: '/search', query: value ? { q: value } : {} })
  runSearch()
}

const resultLabel = computed(() =>
  `${formatNumber(results.value.length, locale.current)} ${results.value.length === 1 ? locale.t('searchResultOne') : locale.t('searchResultMany')}`,
)

onBeforeUnmount(() => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
})
</script>

<template>
  <section class="section search-page">
    <div class="container">
      <h1 class="search-page-title">{{ locale.t('search') }}</h1>
      <form class="search-panel" role="search" @submit.prevent="submitSearch">
        <input
          v-model="query"
          type="search"
          :placeholder="locale.t('searchPlaceholder')"
          :aria-label="locale.t('search')"
          autofocus
        />
        <button type="submit" :aria-label="locale.t('search')">
          <Search :size="24" :stroke-width="1.8" aria-hidden="true" />
        </button>
      </form>

      <h2 v-if="!loading && !error" class="search-results-heading">{{ resultLabel }}</h2>
      <div v-if="loading" class="product-grid search-skeleton-grid" aria-label="Loading" role="status">
        <div v-for="index in 4" :key="index" class="search-result-skeleton">
          <span />
          <i />
          <i />
        </div>
      </div>
      <div v-else-if="error" class="notice search-state" role="alert">
        <p>{{ error }}</p>
        <button type="button" class="button button-outline" @click="runSearch">{{ locale.t('retry') }}</button>
      </div>
      <div v-else-if="results.length" class="product-grid search-results-grid">
        <ProductCard v-for="product in results" :key="product.slug" :product="product" />
      </div>
      <div v-else class="notice search-state" role="status">
        <p>{{ locale.t('searchEmptyTitle') }}</p>
        <small>{{ locale.t('searchNoResultsHint') }}</small>
        <RouterLink class="button button-outline" to="/products">{{ locale.t('browseAllProducts') }}</RouterLink>
      </div>
    </div>
  </section>
</template>
