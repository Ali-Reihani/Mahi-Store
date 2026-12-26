<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowUpDown, SlidersHorizontal, X } from 'lucide-vue-next'
import { productCatalogLoading, products } from '../data/products'
import ProductCard from '../components/product/ProductCard.vue'
import { useLocaleStore } from '../stores/locale'
import { usePricingStore } from '../stores/pricing'
import { customerTotalTry, formatNumber } from '../utils/currency'
import type { BrandTier, ProductCategory } from '../types/product'
import { brands as brandCatalog } from '../data/brands'
import BrandMark from '../components/common/BrandMark.vue'

const locale = useLocaleStore()
const pricing = usePricingStore()
const catalogLoading = productCatalogLoading
const route = useRoute()
const router = useRouter()
type PriceUnit = 'TL' | 'Toman'
type SortOrder = 'featured' | 'lowest' | 'highest' | 'newest'

const categories = computed(() => [...new Map(products.map(product => [product.categorySlug, {
  slug: product.categorySlug,
  nameEn: product.category,
  nameFa: product.categoryFa,
}])).values()])
const clothingSizes = ['XS', 'S', 'M', 'L', 'XL']
const categoryKeys: Record<string, string> = {
  women: 'women', men: 'men', shoes: 'shoes', bags: 'bags',
  accessories: 'accessories', kids: 'kids', beauty: 'beauty',
}
const colorNames: Record<string, string> = {
  black: 'black', beige: 'beige', brown: 'brown', white: 'white', blue: 'blue',
}
const productTypes = [...new Set(products.map(product => product.productType))]
const brands = [...new Set(products.map(product => product.brand))].sort()
const availableColors = [...new Set(products.flatMap(product => product.colors))]
const sizes = [...new Set(products.flatMap(product => product.sizes))]
const tiers: BrandTier[] = ['budget', 'mid', 'premium']

function queryString(key: string) {
  const value = route.query[key]
  return typeof value === 'string' ? value : ''
}

function queryArray(key: string) {
  return queryString(key).split(',').filter(Boolean)
}

function queryPrice(key: string): number | '' {
  const value = Number(queryString(key))
  return Number.isFinite(value) && value >= 0 && queryString(key) !== '' ? value : ''
}

const search = ref(queryString('q'))
function resolveCategory(value: string) {
  return categories.value.find(item => item.slug === value || item.nameEn === value)?.slug ?? ''
}

function categoryLabel(slug: string) {
  const category = categories.value.find(item => item.slug === slug)
  if (!category) return slug
  const key = categoryKeys[slug]
  if (locale.current === 'fa') return category.nameFa
  if (locale.current === 'tr' && key) return locale.t(key)
  return category.nameEn
}

const category = ref<ProductCategory | ''>(resolveCategory(queryString('category')))
const model = ref(productTypes.includes(queryString('model')) ? queryString('model') : '')
const brand = ref(brands.includes(queryString('brand')) ? queryString('brand') : '')
const tier = ref(tiers.find(item => item === queryString('tier')) ?? '')
const selectedColors = ref(queryArray('color'))
const selectedSize = ref(sizes.includes(queryString('size')) ? queryString('size') : '')
const minPrice = ref<number | ''>(queryPrice('min'))
const maxPrice = ref<number | ''>(queryPrice('max'))
const priceUnit = ref<PriceUnit>(queryString('unit') === 'Toman' ? 'Toman' : 'TL')
const sort = ref<SortOrder>((['featured', 'lowest', 'highest', 'newest'].includes(queryString('sort'))
  ? queryString('sort')
  : 'featured') as SortOrder)
const showFilters = ref(false)
let applyingRoute = false

const modelOptions = computed(() => productTypes.map(type => ({
  value: type,
  product: products.find(item => item.productType === type),
})))

const filteredProducts = computed(() => {
  const term = search.value.trim().toLocaleLowerCase(locale.current)
  const matches = products.filter(product => {
    const categoryName = categoryLabel(product.categorySlug).toLocaleLowerCase(locale.current)
    const listedPrice = priceUnit.value === 'Toman'
      ? Math.round(customerTotalTry(product.price, product.weightKg, pricing.serviceFeePercent, pricing.shippingPerKgTry, pricing.serviceFeeFixedTry) * pricing.tryToToman)
      : product.price
    const matchesText = !term || [
      product.name, product.nameFa, product.nameTr, product.brand, product.category, product.categoryFa, categoryName,
    ].some(value => value.toLocaleLowerCase(locale.current).includes(term))

    return matchesText
      && (!category.value || product.categorySlug === category.value)
      && (!model.value || product.productType === model.value)
      && (!brand.value || product.brand === brand.value)
      && (!tier.value || product.tier === tier.value)
      && (!selectedColors.value.length || selectedColors.value.some(color => product.colors.includes(color)))
      && (!selectedSize.value || product.sizes.includes(selectedSize.value))
      && (minPrice.value === '' || listedPrice >= minPrice.value)
      && (maxPrice.value === '' || listedPrice <= maxPrice.value)
  })

  const totalPrice = (price: number, weight: number) => customerTotalTry(price, weight, pricing.serviceFeePercent, pricing.shippingPerKgTry, pricing.serviceFeeFixedTry)
  if (sort.value === 'lowest') return matches.sort((a, b) => totalPrice(a.price, a.weightKg) - totalPrice(b.price, b.weightKg))
  if (sort.value === 'highest') return matches.sort((a, b) => totalPrice(b.price, b.weightKg) - totalPrice(a.price, a.weightKg))
  if (sort.value === 'newest') return matches.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return matches
})

const activeFilters = computed(() => {
  const chips: Array<{ key: string; label: string }> = []
  if (search.value) chips.push({ key: 'q', label: search.value })
  if (category.value) chips.push({ key: 'category', label: categoryLabel(category.value) })
  if (model.value) {
    const product = products.find(item => item.productType === model.value)
    if (product) chips.push({ key: 'model', label: locale.current === 'fa' ? product.nameFa : locale.current === 'tr' ? product.nameTr : product.name })
  }
  if (brand.value) chips.push({ key: 'brand', label: brand.value })
  if (tier.value) chips.push({ key: 'tier', label: locale.t(tier.value) })
  for (const color of selectedColors.value) chips.push({ key: `color:${color}`, label: locale.t(colorNames[color] ?? color) })
  if (selectedSize.value) chips.push({ key: 'size', label: `${locale.t('size')}: ${selectedSize.value}` })
  if (minPrice.value !== '') chips.push({ key: 'min', label: `${locale.t('minPrice')}: ${formatNumber(minPrice.value, locale.current)}` })
  if (maxPrice.value !== '') chips.push({ key: 'max', label: `${locale.t('maxPrice')}: ${formatNumber(maxPrice.value, locale.current)}` })
  return chips
})

function serializeFilters() {
  const query: Record<string, string> = {}
  if (search.value) query.q = search.value
  if (category.value) query.category = category.value
  if (model.value) query.model = model.value
  if (brand.value) query.brand = brand.value
  if (tier.value) query.tier = tier.value
  if (selectedColors.value.length) query.color = selectedColors.value.join(',')
  if (selectedSize.value) query.size = selectedSize.value
  if (minPrice.value !== '') query.min = String(minPrice.value)
  if (maxPrice.value !== '') query.max = String(maxPrice.value)
  if (priceUnit.value !== 'TL') query.unit = priceUnit.value
  if (sort.value !== 'featured') query.sort = sort.value
  return query
}

watch(
  [search, category, model, brand, tier, selectedColors, selectedSize, minPrice, maxPrice, priceUnit, sort],
  () => {
    if (!applyingRoute) void router.replace({ path: '/products', query: serializeFilters() })
  },
  { deep: true },
)

watch(() => route.query, async () => {
  applyingRoute = true
  search.value = queryString('q')
  category.value = resolveCategory(queryString('category'))
  model.value = productTypes.includes(queryString('model')) ? queryString('model') : ''
  brand.value = brands.includes(queryString('brand')) ? queryString('brand') : ''
  tier.value = tiers.find(item => item === queryString('tier')) ?? ''
  selectedColors.value = queryArray('color').filter(color => availableColors.includes(color))
  selectedSize.value = sizes.includes(queryString('size')) ? queryString('size') : ''
  minPrice.value = queryPrice('min')
  maxPrice.value = queryPrice('max')
  priceUnit.value = queryString('unit') === 'Toman' ? 'Toman' : 'TL'
  sort.value = (['featured', 'lowest', 'highest', 'newest'].includes(queryString('sort'))
    ? queryString('sort')
    : 'featured') as SortOrder
  await nextTick()
  applyingRoute = false
}, { deep: true })

watch(
  () => products.map(product => product.categorySlug),
  () => {
    const requestedCategory = queryString('category')
    if (requestedCategory && !category.value) category.value = resolveCategory(requestedCategory)
  },
)

function toggleColor(color: string) {
  selectedColors.value = selectedColors.value.includes(color)
    ? selectedColors.value.filter(item => item !== color)
    : [...selectedColors.value, color]
}

function removeFilter(key: string) {
  if (key.startsWith('color:')) selectedColors.value = selectedColors.value.filter(color => `color:${color}` !== key)
  else if (key === 'category') category.value = ''
  else if (key === 'model') model.value = ''
  else if (key === 'brand') brand.value = ''
  else if (key === 'tier') tier.value = ''
  else if (key === 'size') selectedSize.value = ''
  else if (key === 'min') minPrice.value = ''
  else if (key === 'max') maxPrice.value = ''
  else if (key === 'q') search.value = ''
}

function clearFilters() {
  search.value = ''
  category.value = ''
  model.value = ''
  brand.value = ''
  tier.value = ''
  selectedColors.value = []
  selectedSize.value = ''
  minPrice.value = ''
  maxPrice.value = ''
  sort.value = 'featured'
}
</script>

<template>
  <section class="section">
    <div class="container">
      <div class="page-heading">
        <div>
          <span class="eyebrow">{{ locale.t('shopAll') }}</span>
          <h1>{{ locale.t('collection') }}</h1>
        </div>
        <div class="filters">
          <input v-model="search" class="filter-chip" type="search" :placeholder="locale.t('searchPlaceholder')" :aria-label="locale.t('search')" />
          <button class="filter-chip" type="button" :aria-expanded="showFilters" @click="showFilters = true">
            <SlidersHorizontal :size="15" /> {{ locale.t('filters') }}
          </button>
          <label class="sort-control">
            <ArrowUpDown aria-hidden="true" />
            <select v-model="sort" :aria-label="locale.t('sort')">
              <option value="featured">{{ locale.t('featured') }}</option>
              <option value="lowest">{{ locale.t('lowest') }}</option>
              <option value="highest">{{ locale.t('highest') }}</option>
              <option value="newest">{{ locale.t('newest') }}</option>
            </select>
          </label>
        </div>
      </div>

      <div v-if="activeFilters.length" class="active-filter-list" :aria-label="locale.t('activeFilters')">
        <button v-for="chip in activeFilters" :key="chip.key" class="active-filter-chip" type="button" @click="removeFilter(chip.key)">
          {{ chip.label }} <X :size="13" :aria-label="locale.t('removeFilter')" />
        </button>
        <button class="clear-filters-link" type="button" @click="clearFilters">{{ locale.t('clearFilters') }}</button>
      </div>

      <div v-if="showFilters" class="filter-sheet-backdrop" @click.self="showFilters = false">
        <section class="catalog-filter-panel glass-surface" role="dialog" aria-modal="true" :aria-label="locale.t('filters')">
          <header class="filter-sheet-header">
            <h2>{{ locale.t('filters') }}</h2>
            <button class="glass-icon-button" type="button" :aria-label="locale.t('close')" @click="showFilters = false"><X :size="18" /></button>
          </header>
          <div class="filter-sheet-grid">
            <label>
              <span>{{ locale.t('categories') }}</span>
              <select v-model="category">
                <option value="">{{ locale.t('allCategories') }}</option>
                <option v-for="item in categories" :key="item.slug" :value="item.slug">{{ categoryLabel(item.slug) }}</option>
              </select>
            </label>
            <label>
              <span>{{ locale.t('model') }}</span>
              <select v-model="model">
                <option value="">{{ locale.t('allModels') }}</option>
                <option v-for="option in modelOptions" :key="option.value" :value="option.value">
                  {{ option.product ? locale.current === 'fa' ? option.product.nameFa : locale.current === 'tr' ? option.product.nameTr : option.product.name : option.value }}
                </option>
              </select>
            </label>
            <div class="filter-field">
              <span>{{ locale.t('brands') }}</span>
              <div class="brand-filter-options">
                <button class="brand-filter-option" :class="{ selected: !brand }" type="button" @click="brand = ''">
                  {{ locale.t('allBrands') }}
                </button>
                <button
                  v-for="item in brandCatalog"
                  :key="item.slug"
                  class="brand-filter-option"
                  :class="{ selected: brand === item.name }"
                  :aria-pressed="brand === item.name"
                  type="button"
                  @click="brand = brand === item.name ? '' : item.name"
                >
                  <BrandMark :name="item.name" :brand-slug="item.slug" />
                </button>
              </div>
            </div>
            <label>
              <span>{{ locale.t('brandTier') }}</span>
              <select v-model="tier">
                <option value="">{{ locale.t('allTiers') }}</option>
                <option v-for="item in tiers" :key="item" :value="item">{{ locale.t(item) }}</option>
              </select>
            </label>
            <div class="filter-field">
              <span>{{ locale.t('color') }}</span>
              <div class="filter-color-swatches">
                <button
                  v-for="color in availableColors"
                  :key="color"
                  class="filter-color-swatch"
                  :class="{ selected: selectedColors.includes(color) }"
                  :style="{ '--swatch-color': color }"
                  :aria-label="locale.t(colorNames[color] ?? color)"
                  :aria-pressed="selectedColors.includes(color)"
                  type="button"
                  @click="toggleColor(color)"
                />
              </div>
            </div>
            <label v-if="!category || category === 'women' || category === 'men' || category === 'shoes' || products.some(item => item.categorySlug === category && item.sizes.length)">
              <span>{{ locale.t('size') }}</span>
              <select v-model="selectedSize">
                <option value="">{{ locale.t('allSizes') }}</option>
                <option v-for="item in (category === 'shoes' ? sizes.filter(size => /^\d+$/.test(size)) : category ? products.filter(product => product.categorySlug === category).flatMap(product => product.sizes).filter((value, index, list) => list.indexOf(value) === index) : clothingSizes)" :key="item" :value="item">{{ item }}</option>
              </select>
            </label>
            <fieldset class="price-range-field">
              <legend>{{ locale.t('priceRange') }}</legend>
              <div class="price-unit-toggle">
                <button type="button" :class="{ active: priceUnit === 'TL' }" @click="priceUnit = 'TL'">{{ locale.t('priceInTl') }}</button>
                <button type="button" :class="{ active: priceUnit === 'Toman' }" @click="priceUnit = 'Toman'">{{ locale.t('priceInToman') }}</button>
              </div>
              <div class="price-inputs">
                <input v-model.number="minPrice" type="number" min="0" inputmode="decimal" :placeholder="locale.t('minPrice')" />
                <input v-model.number="maxPrice" type="number" min="0" inputmode="decimal" :placeholder="locale.t('maxPrice')" />
              </div>
            </fieldset>
          </div>
          <footer class="filter-sheet-footer">
            <button class="button button-outline" type="button" @click="clearFilters">{{ locale.t('clearFilters') }}</button>
            <button class="button button-primary" type="button" @click="showFilters = false">{{ filteredProducts.length }} {{ locale.t('productsCount') }}</button>
          </footer>
        </section>
      </div>

      <p v-if="!catalogLoading" class="catalog-count muted" aria-live="polite">{{ formatNumber(filteredProducts.length, locale.current) }} {{ locale.t('productsCount') }}</p>
      <div v-if="catalogLoading" class="product-grid product-grid-skeleton" role="status" :aria-label="locale.t('loading')">
        <div v-for="item in 8" :key="item" class="product-skeleton" aria-hidden="true">
          <span class="product-skeleton-image"></span>
          <span class="product-skeleton-line product-skeleton-line-long"></span>
          <span class="product-skeleton-line product-skeleton-line-short"></span>
          <span class="product-skeleton-line product-skeleton-line-price"></span>
        </div>
      </div>
      <div v-else-if="filteredProducts.length" class="product-grid">
        <ProductCard v-for="product in filteredProducts" :key="product.slug" :product="product" />
      </div>
      <div v-else class="catalog-empty" role="status">{{ locale.t('noProducts') }}</div>
    </div>
  </section>
</template>
