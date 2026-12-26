<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter, RouterLink } from 'vue-router'
import { Scale, Search, ShoppingBag } from 'lucide-vue-next'
import { brands } from '../data/brands'
import { productCatalogLoading, products } from '../data/products'
import ProductCard from '../components/product/ProductCard.vue'
import ProductImage from '../components/common/ProductImage.vue'
import BrandMark from '../components/common/BrandMark.vue'
import { useCatalogMediaStore } from '../stores/catalogMedia'
import { useLocaleStore } from '../stores/locale'
import { usePricingStore } from '../stores/pricing'
import { customerTotalTry, formatNumber, formatTry } from '../utils/currency'
import type { Product } from '../types/product'

interface PriceDifference {
  product: Product
  image: string
  differencePercent: number
  referenceBrand: string
  storesCompared: number
}

const locale = useLocaleStore()
const media = useCatalogMediaStore()
const pricing = usePricingStore()
const router = useRouter()
const searchQuery = ref('')
const catalogLoading = productCatalogLoading
const featuredProducts = computed(() => products.slice(0, 4))

const categories = [
  { name: 'Women', image: 'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=900&q=85' },
  { name: 'Men', image: 'https://images.unsplash.com/photo-1617137968427-85924c800a22?auto=format&fit=crop&w=900&q=85' },
  { name: 'Shoes', image: 'https://images.unsplash.com/photo-1543163521-1bf539c55dd2?auto=format&fit=crop&w=900&q=85' },
  { name: 'Bags', image: 'https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=900&q=85' },
  { name: 'Accessories', image: 'https://images.unsplash.com/photo-1511499767150-a48a237f0083?auto=format&fit=crop&w=900&q=85' },
  { name: 'Beauty', image: 'https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=900&q=85' },
]

const priceDifferences = computed<PriceDifference[]>(() => {
  const grouped = new Map<string, Product[]>()
  for (const product of products) {
    const group = grouped.get(product.productType) ?? []
    group.push(product)
    grouped.set(product.productType, group)
  }

  return [...grouped.values()].flatMap(group => {
    const brandsCompared = new Set(group.map(product => product.brandSlug))
    if (brandsCompared.size < 2) return []

    const finalPrice = (product: Product) => customerTotalTry(
      product.price,
      product.weightKg,
      pricing.serviceFeePercent,
      pricing.shippingPerKgTry,
      pricing.serviceFeeFixedTry,
    )
    const lowest = group.reduce((current, product) =>
      finalPrice(product) < finalPrice(current) ? product : current)
    let reference = group.find(product => product.brandSlug === 'zara')
    if (!reference || finalPrice(reference) <= finalPrice(lowest)) {
      reference = group.reduce((current, product) =>
        finalPrice(product) > finalPrice(current) ? product : current)
    }

    const referencePrice = finalPrice(reference)
    if (referencePrice <= 0 || reference === lowest) return []
    const differencePercent = Math.round((referencePrice - finalPrice(lowest)) / referencePrice * 100)
    if (differencePercent < 1) return []

    return [{
      product: lowest,
      image: media.imagesFor(lowest)[0] ?? '',
      differencePercent,
      referenceBrand: reference.brand,
      storesCompared: brandsCompared.size,
    }]
  }).sort((a, b) => b.differencePercent - a.differencePercent).slice(0, 8)
})

function categoryKey(name: string) {
  return ({
    Women: 'women',
    Men: 'men',
    Shoes: 'shoes',
    Bags: 'bags',
    Accessories: 'accessories',
    Beauty: 'beauty',
  } as Record<string, string>)[name] ?? name
}

function productName(product: Product) {
  if (locale.current === 'fa') return product.nameFa
  if (locale.current === 'tr') return product.nameTr
  return product.name
}

function priceDifferenceLabel(item: PriceDifference) {
  return locale.t('priceDifferenceVs')
    .replace('{percent}', formatNumber(item.differencePercent, locale.current))
    .replace('{brand}', item.referenceBrand)
}

function submitSearch() {
  const query = searchQuery.value.trim()
  void router.push({ path: '/search', query: query ? { q: query } : {} })
}
</script>

<template>
  <section class="hero">
    <img class="hero-image" src="https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&w=1800&q=90" alt="Fashion editorial" fetchpriority="high" />
    <div class="container hero-content">
      <h1>{{ locale.t('tagline') }}</h1>
      <p>{{ locale.t('heroSubtitle') }}</p>
      <RouterLink class="button hero-cta" to="/products">{{ locale.t('explore') }} →</RouterLink>
    </div>
  </section>

  <form class="container home-search" role="search" @submit.prevent="submitSearch">
    <Search :size="21" aria-hidden="true" />
    <input
      v-model="searchQuery"
      type="search"
      :placeholder="locale.t('homeSearchPlaceholder')"
      :aria-label="locale.t('search')"
    />
    <button class="home-search-submit" type="submit" :aria-label="locale.t('search')">
      <Search :size="19" aria-hidden="true" />
    </button>
  </form>

  <section class="brand-strip-section">
    <div class="container brand-strip">
      <span class="eyebrow">{{ locale.t('brands') }}</span>
      <RouterLink v-for="brand in brands" :key="brand.slug" :to="{ path: '/products', query: { brand: brand.name } }" :aria-label="brand.name">
        <BrandMark :name="brand.name" :brand-slug="brand.slug" :icon-only="true" />
      </RouterLink>
    </div>
  </section>

  <section class="section how-it-works">
    <div class="container">
      <h2 class="section-title">{{ locale.t('howItWorks') }}</h2>
      <ol class="how-it-works-steps">
        <li>
          <span class="how-step-number" aria-hidden="true">1</span>
          <Search :size="30" aria-hidden="true" />
          <div><strong>{{ locale.t('findProduct') }}</strong><p>{{ locale.t('findProductDescription') }}</p></div>
        </li>
        <li>
          <span class="how-step-number" aria-hidden="true">2</span>
          <Scale :size="30" aria-hidden="true" />
          <div><strong>{{ locale.t('comparePricesStores') }}</strong><p>{{ locale.t('comparePricesDescription') }}</p></div>
        </li>
        <li>
          <span class="how-step-number" aria-hidden="true">3</span>
          <ShoppingBag :size="30" aria-hidden="true" />
          <div><strong>{{ locale.t('buyCheapestStore') }}</strong><p>{{ locale.t('buyCheapestDescription') }}</p></div>
        </li>
      </ol>
    </div>
  </section>

  <section v-if="catalogLoading || featuredProducts.length" class="section">
    <div class="container">
      <div class="page-heading">
        <h2 class="section-title">{{ locale.t('featuredProducts') }}</h2>
        <RouterLink to="/products" class="muted">{{ locale.t('viewAll') }} →</RouterLink>
      </div>
      <div v-if="catalogLoading" class="product-grid product-grid-skeleton" role="status" :aria-label="locale.t('loading')">
        <div v-for="item in 4" :key="item" class="product-skeleton" aria-hidden="true">
          <span class="product-skeleton-image"></span>
          <span class="product-skeleton-line product-skeleton-line-long"></span>
          <span class="product-skeleton-line product-skeleton-line-short"></span>
          <span class="product-skeleton-line product-skeleton-line-price"></span>
        </div>
      </div>
      <div v-else class="product-grid">
        <ProductCard v-for="product in featuredProducts" :key="product.slug" :product="product" />
      </div>
    </div>
  </section>

  <section class="section section-highlight">
    <div class="container">
      <span class="eyebrow">{{ locale.t('discover') }}</span>
      <h2 class="section-title">{{ locale.t('popularCategories') }}</h2>
      <div class="category-grid">
        <RouterLink
          v-for="category in categories"
          :key="category.name"
          class="category-card"
          :to="{ path: '/products', query: { category: category.name } }"
        >
          <img :src="category.image" :alt="locale.t(categoryKey(category.name))" loading="lazy" width="600" height="750" />
          <span>{{ locale.t(categoryKey(category.name)) }}</span>
        </RouterLink>
      </div>
    </div>
  </section>

  <section v-if="catalogLoading || priceDifferences.length" class="section price-differences-section">
    <div class="container">
      <h2 class="section-title">{{ locale.t('priceDifferencesToday') }}</h2>
      <div v-if="catalogLoading" class="price-difference-track" role="status" :aria-label="locale.t('loading')">
        <div v-for="item in 3" :key="item" class="difference-skeleton" aria-hidden="true">
          <span class="product-skeleton-image"></span>
          <span class="product-skeleton-line product-skeleton-line-long"></span>
          <span class="product-skeleton-line product-skeleton-line-price"></span>
        </div>
      </div>
      <div v-else class="price-difference-track" role="list">
        <RouterLink
          v-for="item in priceDifferences"
          :key="item.product.productType"
          class="price-difference-card"
          :to="`/products/${item.product.slug}`"
          role="listitem"
          :aria-label="`${productName(item.product)}, ${priceDifferenceLabel(item)}, ${item.storesCompared} ${locale.t('storesCompared')}`"
        >
          <ProductImage :src="item.image" :alt="productName(item.product)" />
          <span class="price-difference-badge">{{ priceDifferenceLabel(item) }}</span>
          <h3>{{ productName(item.product) }}</h3>
          <div class="price-pair">
            <strong class="price-primary">{{ formatTry(customerTotalTry(item.product.price, item.product.weightKg, pricing.serviceFeePercent, pricing.shippingPerKgTry, pricing.serviceFeeFixedTry), locale.current) }}</strong>
          </div>
          <span class="stores-compared">{{ item.storesCompared }} {{ locale.t('storesCompared') }}</span>
        </RouterLink>
      </div>
    </div>
  </section>

</template>
