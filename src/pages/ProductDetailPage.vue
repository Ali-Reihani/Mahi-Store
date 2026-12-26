<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Share2, TriangleAlert } from 'lucide-vue-next'
import { products } from '../data/products'
import { useCartStore } from '../stores/cart'
import { useLocaleStore } from '../stores/locale'
import { usePricingStore } from '../stores/pricing'
import { useCatalogMediaStore } from '../stores/catalogMedia'
import { customerTotalTry, formatNumber, formatTry, formatTomanApprox, formatTomanRate } from '../utils/currency'
import { createWhatsAppUrl } from '../utils/orderContact'
import type { Product } from '../types/product'
import BrandMark from '../components/common/BrandMark.vue'
import ProductImage from '../components/common/ProductImage.vue'

const locale = useLocaleStore()
const route = useRoute()
const router = useRouter()
const cart = useCartStore()
const pricing = usePricingStore()
const media = useCatalogMediaStore()
const categoryKeys: Record<string, string> = {
  women: 'women', men: 'men', shoes: 'shoes', bags: 'bags',
  accessories: 'accessories', kids: 'kids', beauty: 'beauty',
}
function categoryLabel(item: Product) {
  const key = categoryKeys[item.categorySlug]
  if (locale.current === 'fa') return item.categoryFa
  if (locale.current === 'tr' && key) return locale.t(key)
  return item.category
}
const slug = computed(() => Array.isArray(route.params.slug) ? route.params.slug[0] : route.params.slug)
const product = computed(() => products.find(item => item.slug === slug.value))
const activeImage = ref(0)
const images = computed(() => product.value ? media.imagesFor(product.value) : [])
const selectedSize = ref('')
const selectedColor = ref('')
const sizeOptions = computed(() => product.value?.sizes ?? [])
const requiresSize = computed(() => sizeOptions.value.length > 0)
const sizeUnavailable = computed(() => !!product.value?.unavailableSizes?.includes(selectedSize.value))
const canAddToCart = computed(() => !!product.value
  && product.value.colors.includes(selectedColor.value)
  && (!requiresSize.value || (product.value.sizes.includes(selectedSize.value) && !sizeUnavailable.value)))
const selectionHint = computed(() => !selectedColor.value
  ? locale.t('selectColor')
  : requiresSize.value && !selectedSize.value ? locale.t('selectSize')
    : sizeUnavailable.value ? locale.t('sizeUnavailable') : '')
const comparisonRows = computed(() => {
  if (!product.value) return []
  return products
    .filter(item => item.productType === product.value?.productType && item.brand !== product.value.brand)
    .sort((a, b) => customerTotalTry(a.price, a.weightKg, pricing.serviceFeePercent, pricing.shippingPerKgTry, pricing.serviceFeeFixedTry)
      - customerTotalTry(b.price, b.weightKg, pricing.serviceFeePercent, pricing.shippingPerKgTry, pricing.serviceFeeFixedTry))
})
const isCurrentCheapest = computed(() => !!product.value && products
  .filter(item => item.productType === product.value?.productType)
  .sort((a, b) => customerTotalTry(a.price, a.weightKg, pricing.serviceFeePercent, pricing.shippingPerKgTry, pricing.serviceFeeFixedTry)
    - customerTotalTry(b.price, b.weightKg, pricing.serviceFeePercent, pricing.shippingPerKgTry, pricing.serviceFeeFixedTry))[0]?.slug === product.value.slug)
const cheapestComparable = computed(() => isCurrentCheapest.value ? '' : comparisonRows.value[0]?.slug)
const similarRequestUrl = computed(() => product.value
  ? createWhatsAppUrl(`${locale.t('requestSimilar')}: ${product.value.productType}`)
  : null)
const colors = [
  { value: 'black', labels: { en: 'Black', fa: 'مشکی', tr: 'Siyah' } },
  { value: 'beige', labels: { en: 'Beige', fa: 'بژ', tr: 'Bej' } },
  { value: 'brown', labels: { en: 'Brown', fa: 'قهوه‌ای', tr: 'Kahverengi' } },
  { value: 'white', labels: { en: 'White', fa: 'سفید', tr: 'Beyaz' } },
  { value: 'blue', labels: { en: 'Blue', fa: 'آبی', tr: 'Mavi' } },
]
const availableColors = computed(() => colors.filter(color => product.value?.colors.includes(color.value)))
const selectedColorName = computed(() => colors.find(color => color.value === selectedColor.value)?.labels[locale.current] ?? '')

watch(slug, () => {
  activeImage.value = 0
  selectedSize.value = ''
  selectedColor.value = ''
})

function addToCart() {
  if (!product.value || !canAddToCart.value) return

  if (cart.addProduct(product.value, requiresSize.value ? selectedSize.value : 'one-size', selectedColor.value)) {
    void router.push('/cart')
  }
}

function shareProduct() {
  if (!product.value || !navigator.share) return
  void navigator.share({ title: product.value.name })
}
</script>

<template>
  <section v-if="product" class="section product-detail-section">
    <div class="container">
      <div class="detail-layout">
        <div class="gallery" :class="{ 'gallery-single': images.length <= 1 }">
          <div class="main-image">
            <ProductImage :src="images[activeImage] ?? ''" :alt="locale.current === 'fa' ? product.nameFa : locale.current === 'tr' ? product.nameTr : product.name" loading="eager" />
          </div>
          <div v-if="images.length > 1" class="gallery-dots" role="group" :aria-label="locale.t('productImages')">
            <button
              v-for="(image, index) in images"
              :key="`${image}-${index}`"
              class="gallery-dot"
              :class="{ active: activeImage === index }"
              type="button"
              :aria-label="`${index + 1} / ${images.length}`"
              :aria-current="activeImage === index ? 'true' : undefined"
              @click="activeImage = index"
            />
          </div>
        </div>

        <div class="detail-info">
          <span class="eyebrow"><BrandMark :name="product.brand" :brand-slug="product.brandSlug" /> / {{ categoryLabel(product) }}</span>
          <h1>{{ locale.current === 'fa' ? product.nameFa : locale.current === 'tr' ? product.nameTr : product.name }}</h1>
          <div class="price-pair detail-price-pair">
            <strong class="detail-price">{{ formatTry(customerTotalTry(product.price, product.weightKg, pricing.serviceFeePercent, pricing.shippingPerKgTry, pricing.serviceFeeFixedTry), locale.current) }}</strong>
            <span class="detail-price-secondary">{{ formatTomanApprox(customerTotalTry(product.price, product.weightKg, pricing.serviceFeePercent, pricing.shippingPerKgTry, pricing.serviceFeeFixedTry), locale.current, pricing.tryToToman) }}</span>
          </div>
          <p class="detail-exchange-rate">
            1 {{ locale.t('currencyLira') }} = {{ formatTomanRate(locale.current, pricing.tryToToman) }}
          </p>
          <span v-if="isCurrentCheapest" class="best-badge">{{ locale.t('cheapest') }}</span>
          <p>
            {{ locale.current === 'fa'
              ? 'یک انتخاب ظریف و چندکاربردی برای کمد لباس شما.'
              : locale.current === 'tr'
                ? 'Gardırobunuz için zarif ve çok yönlü bir seçim.'
                : 'A refined wardrobe essential with considered proportions and everyday versatility.' }}
          </p>

          <div class="option-row">
            <label>{{ locale.current === 'fa' ? 'رنگ' : locale.current === 'tr' ? 'Renk' : 'Color' }}</label>
            <div class="swatches">
              <button
                v-for="color in availableColors"
                :key="color.value"
                class="swatch-button"
                :class="{ active: selectedColor === color.value }"
                :aria-label="color.labels[locale.current]"
                :aria-pressed="selectedColor === color.value"
                type="button"
                @click="selectedColor = color.value"
              >
                <span class="swatch-circle" :style="{ '--swatch-color': color.value }" />
              </button>
              <span v-if="selectedColorName" class="selected-color-label">{{ selectedColorName }}</span>
            </div>
          </div>

          <div v-if="requiresSize" class="option-row">
            <label>{{ locale.t('size') }}</label>
            <div class="sizes">
              <button
                v-for="size in sizeOptions"
                :key="size"
                class="size"
                :class="{ active: selectedSize === size, unavailable: product.unavailableSizes?.includes(size) }"
                :aria-pressed="selectedSize === size"
                :aria-label="product.unavailableSizes?.includes(size) ? `${size} — ${locale.t('unavailable')}` : size"
                :disabled="product.unavailableSizes?.includes(size)"
                type="button"
                @click="selectedSize = size"
              >
                {{ size }}
              </button>
            </div>
          </div>

          <button
            class="icon-button"
            type="button"
            style="margin-top:12px"
            :aria-label="locale.t('share')"
            :title="locale.t('share')"
            @click="shareProduct"
          >
            <Share2 :size="16" />
          </button>
        </div>
      </div>

      <div class="purchase-row">
        <div class="purchase-price">
          <strong class="purchase-price-primary">{{ formatTry(customerTotalTry(product.price, product.weightKg, pricing.serviceFeePercent, pricing.shippingPerKgTry, pricing.serviceFeeFixedTry), locale.current) }}</strong>
        </div>
        <button
          class="button button-primary"
          type="button"
          :disabled="!canAddToCart"
          :aria-describedby="selectionHint ? 'purchase-selection-hint' : undefined"
          @click="addToCart"
        >
          {{ locale.t('addToCart') }}
        </button>
        <p v-if="selectionHint" id="purchase-selection-hint" class="purchase-reason" role="status"><TriangleAlert aria-hidden="true" />{{ selectionHint }}</p>
      </div>

      <div class="comparison">
        <div class="page-heading">
          <div>
            <h2 class="section-title">{{ locale.t('priceComparison') }}</h2>
          </div>
        </div>
        <div v-if="comparisonRows.length" class="comparison-list">
          <article
            v-for="item in comparisonRows"
            :key="item.slug"
            class="comparison-item"
            :class="{ 'comparison-item-cheapest': item.slug === cheapestComparable }"
          >
            <ProductImage :src="media.imagesFor(item)[0] ?? ''" :alt="locale.current === 'fa' ? item.nameFa : locale.current === 'tr' ? item.nameTr : item.name" />
            <div class="comparison-item-info">
              <span class="product-brand"><BrandMark :name="item.brand" :brand-slug="item.brandSlug" :icon-only="true" /></span>
              <strong>{{ locale.current === 'fa' ? item.nameFa : locale.current === 'tr' ? item.nameTr : item.name }}</strong>
              <span v-if="item.slug === cheapestComparable" class="best-badge">{{ locale.t('cheapest') }}</span>
            </div>
            <div class="comparison-item-price">
              <strong class="price-primary">{{ formatTry(customerTotalTry(item.price, item.weightKg, pricing.serviceFeePercent, pricing.shippingPerKgTry, pricing.serviceFeeFixedTry), locale.current) }}</strong>
              <span class="price-difference" :class="{ lower: customerTotalTry(item.price, item.weightKg, pricing.serviceFeePercent, pricing.shippingPerKgTry, pricing.serviceFeeFixedTry) < customerTotalTry(product.price, product.weightKg, pricing.serviceFeePercent, pricing.shippingPerKgTry, pricing.serviceFeeFixedTry) }">
                {{ customerTotalTry(item.price, item.weightKg, pricing.serviceFeePercent, pricing.shippingPerKgTry, pricing.serviceFeeFixedTry) < customerTotalTry(product.price, product.weightKg, pricing.serviceFeePercent, pricing.shippingPerKgTry, pricing.serviceFeeFixedTry) ? '−' : '+' }}                {{ formatNumber(Math.abs(Math.round((customerTotalTry(item.price, item.weightKg, pricing.serviceFeePercent, pricing.shippingPerKgTry, pricing.serviceFeeFixedTry) - customerTotalTry(product.price, product.weightKg, pricing.serviceFeePercent, pricing.shippingPerKgTry, pricing.serviceFeeFixedTry)) / customerTotalTry(product.price, product.weightKg, pricing.serviceFeePercent, pricing.shippingPerKgTry, pricing.serviceFeeFixedTry) * 100)), locale.current) }}%
                {{ locale.t('priceDifference') }}
              </span>
            </div>
          </article>
        </div>
        <div v-else class="notice compare-empty" role="status">
          <p>{{ locale.t('noSimilarItem') }}</p>
          <a v-if="similarRequestUrl" class="button button-outline" :href="similarRequestUrl" target="_blank" rel="noopener noreferrer">{{ locale.t('requestSimilar') }}</a>
          <button v-else class="button button-outline" type="button" disabled>{{ locale.t('requestSimilar') }}</button>
          <p v-if="!similarRequestUrl" class="muted">{{ locale.t('orderRequestUnavailable') }}</p>
        </div>
        <RouterLink v-if="comparisonRows.length" class="button button-outline compare-all-link" :to="{ path: '/compare', query: { type: product.productType } }">
          {{ locale.t('compareAllBrands') }}
        </RouterLink>
      </div>
    </div>
  </section>

  <section v-else class="section">
    <div class="container">
      <h1 class="section-title">{{ locale.t('notFound') }}</h1>
      <RouterLink class="button button-primary" to="/products">{{ locale.t('returnHome') }}</RouterLink>
    </div>
  </section>
</template>
