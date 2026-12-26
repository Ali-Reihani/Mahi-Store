<script setup lang="ts">
import { computed } from 'vue'
import { Heart } from 'lucide-vue-next'
import { products } from '../../data/products'
import { useLocaleStore } from '../../stores/locale'
import { usePricingStore } from '../../stores/pricing'
import { useCatalogMediaStore } from '../../stores/catalogMedia'
import { customerTotalTry, formatNumber, formatToman, formatTry } from '../../utils/currency'
import type { Product } from '../../types/product'
import BrandMark from '../common/BrandMark.vue'
import ProductImage from '../common/ProductImage.vue'
const locale=useLocaleStore()
const pricing=usePricingStore()
const media=useCatalogMediaStore()
const props=defineProps<{product:Product}>()
const comparableProducts = computed(() => products.filter(item => item.productType === props.product.productType))
const storeCount = computed(() => new Set(comparableProducts.value.map(item => item.brandSlug)).size)
const totalTry = computed(() => customerTotalTry(
  props.product.price,
  props.product.weightKg,
  pricing.serviceFeePercent,
  pricing.shippingPerKgTry,
  pricing.serviceFeeFixedTry,
))
</script>
<template>
<article class="product-card">
  <RouterLink class="product-card-link" :to="`/products/${product.slug}`">
    <div class="product-image">
      <ProductImage :src="media.imagesFor(product)[0] ?? ''" :alt="locale.current==='fa'?product.nameFa:locale.current==='tr'?product.nameTr:product.name">
        <template #fallback>
          <BrandMark :name="product.brand" :brand-slug="product.brandSlug" />
        </template>
      </ProductImage>
    </div>
    <div class="product-meta">
      <div class="product-brand"><BrandMark :name="product.brand" :brand-slug="product.brandSlug"/></div>
      <h3 class="product-name">{{locale.current==='fa'?product.nameFa:locale.current==='tr'?product.nameTr:product.name}}</h3>
      <strong class="price-primary">{{formatToman(totalTry,locale.current)}}</strong>
      <span class="price-secondary">{{formatTry(totalTry,locale.current)}}</span>
      <span v-if="storeCount > 1" class="product-store-badge">{{locale.t('compareStoresPrefix')}} {{formatNumber(storeCount,locale.current)}} {{locale.t('stores')}}</span>
    </div>
  </RouterLink>
  <RouterLink class="product-wishlist" to="/favorites" :aria-label="locale.t('viewWishlist')" :title="locale.t('viewWishlist')">
    <Heart aria-hidden="true"/>
  </RouterLink>
</article>
</template>
