<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { isDemoCatalog, products } from '../data/products'
import { useLocaleStore } from '../stores/locale'
import { usePricingStore } from '../stores/pricing'
import { useCatalogMediaStore } from '../stores/catalogMedia'
import { customerTotalTry, formatTry, formatTomanApprox } from '../utils/currency'
import { createWhatsAppUrl } from '../utils/orderContact'
import BrandMark from '../components/common/BrandMark.vue'
import ProductImage from '../components/common/ProductImage.vue'

const locale = useLocaleStore()
const pricing = usePricingStore()
const media = useCatalogMediaStore()
const route = useRoute()
const router = useRouter()
const productTypes = [...new Set(products.map(product => product.productType))]
const selectedType = computed(() => {
  const queryType = route.query.type
  return typeof queryType === 'string' && productTypes.includes(queryType) ? queryType : productTypes[0] ?? ''
})

const comparedProducts = computed(() => products
  .filter(product => product.productType === selectedType.value)
  .sort((a, b) => customerTotalTry(a.price, a.weightKg, pricing.serviceFeePercent, pricing.shippingPerKgTry, pricing.serviceFeeFixedTry)
    - customerTotalTry(b.price, b.weightKg, pricing.serviceFeePercent, pricing.shippingPerKgTry, pricing.serviceFeeFixedTry)))
const similarRequestUrl = computed(() => createWhatsAppUrl(`${locale.t('requestSimilar')}: ${selectedType.value}`))

const typeNames = computed(() => productTypes.map(type => ({
  value: type,
  name: products.find(product => product.productType === type),
})))

watch(() => route.query.type, value => {
  if (typeof value === 'string' && productTypes.includes(value)) return
  const firstType = productTypes[0]
  if (firstType) void router.replace({ path: '/compare', query: { type: firstType } })
}, { immediate: true })

function setType(value: string) {
  void router.replace({ path: '/compare', query: { type: value } })
}
</script>

<template>
  <section class="section">
    <div class="container">
      <span class="eyebrow">{{ locale.t('sideBySide') }}</span>
      <h1 class="section-title">{{ locale.t('compare') }}</h1>

      <label class="compare-type-select">
        <span>{{ locale.t('chooseProductType') }}</span>
        <select :value="selectedType" @change="setType(($event.target as HTMLSelectElement).value)">
          <option v-for="type in typeNames" :key="type.value" :value="type.value">
            {{ type.name
              ? locale.current === 'fa' ? type.name.nameFa : locale.current === 'tr' ? type.name.nameTr : type.name.name
              : type.value }}
          </option>
        </select>
      </label>

      <p v-if="isDemoCatalog" class="muted comparison-demo-note">{{ locale.t('demoCatalogNotice') }}</p>

      <div v-if="comparedProducts.length" class="compare-grid">
        <article
          v-for="(product, index) in comparedProducts"
          :key="product.slug"
          class="summary-card compare-card"
          :class="{ 'compare-card-cheapest': index === 0 }"
        >
          <span v-if="index === 0" class="best-badge">{{ locale.t('cheapest') }}</span>
          <ProductImage
            :src="media.imagesFor(product)[0] ?? ''"
            :alt="locale.current === 'fa' ? product.nameFa : locale.current === 'tr' ? product.nameTr : product.name"
          />
          <p class="eyebrow"><BrandMark :name="product.brand" :brand-slug="product.brandSlug" /> · {{ locale.t(product.tier) }}</p>
          <h2>{{ locale.current === 'fa' ? product.nameFa : locale.current === 'tr' ? product.nameTr : product.name }}</h2>
          <div class="price-pair">
            <strong class="price-primary">{{ formatTry(customerTotalTry(product.price, product.weightKg, pricing.serviceFeePercent, pricing.shippingPerKgTry, pricing.serviceFeeFixedTry), locale.current) }}</strong>
            <span class="price-secondary">{{ formatTomanApprox(customerTotalTry(product.price, product.weightKg, pricing.serviceFeePercent, pricing.shippingPerKgTry, pricing.serviceFeeFixedTry), locale.current, pricing.tryToToman) }}</span>
          </div>
          <RouterLink class="button button-outline" :to="`/products/${product.slug}`">
            {{ locale.t('discover') }}
          </RouterLink>
        </article>
      </div>
      <div v-else class="notice compare-empty">
        <p>{{ locale.t('noSimilarItem') }}</p>
        <a v-if="similarRequestUrl" class="button button-primary" :href="similarRequestUrl" target="_blank" rel="noopener noreferrer">{{ locale.t('requestSimilar') }}</a>
        <button v-else class="button button-primary" type="button" disabled>{{ locale.t('requestSimilar') }}</button>
        <p v-if="!similarRequestUrl" class="muted">{{ locale.t('orderRequestUnavailable') }}</p>
      </div>
    </div>
  </section>
</template>
