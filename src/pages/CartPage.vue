<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { Trash2 } from 'lucide-vue-next'
import { useCartStore } from '../stores/cart'
import type { CartItem } from '../stores/cart'
import { useLocaleStore } from '../stores/locale'
import { usePricingStore } from '../stores/pricing'
import { useCatalogMediaStore } from '../stores/catalogMedia'
import { customerTotalTry, formatNumber, formatTry, formatTomanApprox } from '../utils/currency'
import type { Product } from '../types/product'
import BrandMark from '../components/common/BrandMark.vue'
import ProductImage from '../components/common/ProductImage.vue'

const locale = useLocaleStore()
const cart = useCartStore()
const pricing = usePricingStore()
const media = useCatalogMediaStore()
const removedItem = ref<CartItem | null>(null)
let undoTimer: ReturnType<typeof setTimeout> | undefined
const itemsTotalTry = computed(() => cart.lines.reduce((total, item) => total
  + customerTotalTry(item.product.price, item.product.weightKg, pricing.serviceFeePercent, pricing.shippingPerKgTry, pricing.serviceFeeFixedTry) * item.quantity, 0))
const shippingTry = computed(() => cart.lines.reduce((total, item) => total + item.product.weightKg * item.quantity * pricing.shippingPerKgTry, 0))
const totalTry = computed(() => itemsTotalTry.value + shippingTry.value)
const itemCountLabel = computed(() => {
  const unit = locale.current === 'en'
    ? locale.t(cart.itemCount === 1 ? 'cartItemSingular' : 'cartItemPlural')
    : locale.t('cartItemSingular')
  return `${formatNumber(cart.itemCount, locale.current)} ${unit}`
})

function productName(product: Product) {
  if (locale.current === 'fa') return product.nameFa
  if (locale.current === 'tr') return product.nameTr
  return product.name
}

function colorName(color: string) {
  return locale.t(color)
}

function productImage(product: Product) {
  return media.imagesFor(product)[0] ?? ''
}

function itemPrice(product: Product, quantity: number) {
  return customerTotalTry(product.price, product.weightKg, pricing.serviceFeePercent, pricing.shippingPerKgTry, pricing.serviceFeeFixedTry) * quantity
}

function removeItem(id: string) {
  const item = cart.items.find(entry => entry.id === id)
  if (!item) return

  removedItem.value = { ...item }
  cart.removeProduct(id)
  if (undoTimer) clearTimeout(undoTimer)
  undoTimer = setTimeout(() => {
    removedItem.value = null
    undoTimer = undefined
  }, 5000)
}

function undoRemove() {
  if (!removedItem.value) return

  cart.restoreItem(removedItem.value)
  removedItem.value = null
  if (undoTimer) clearTimeout(undoTimer)
  undoTimer = undefined
}

onUnmounted(() => {
  if (undoTimer) clearTimeout(undoTimer)
})
</script>

<template>
  <section class="section cart-page">
    <div class="container">
      <div class="page-heading cart-page-heading">
        <div class="cart-title">
          <h1>{{ locale.t('cart') }}</h1>
          <span class="cart-item-count">{{ itemCountLabel }}</span>
        </div>
      </div>

      <div v-if="cart.storageError" class="notice" role="alert">{{ locale.t('cartStorageError') }}</div>

      <div v-if="cart.lines.length" class="cart-layout">
        <div>
          <article v-for="item in cart.lines" :key="item.id" class="cart-item">
            <ProductImage v-if="productImage(item.product)" :src="productImage(item.product)" :alt="productName(item.product)" />
            <div v-else class="cart-image-placeholder" aria-hidden="true" />
            <div class="cart-item-details">
              <div class="cart-item-brand"><BrandMark :name="item.product.brand" :brand-slug="item.product.brandSlug" /></div>
              <strong class="cart-item-name">{{ productName(item.product) }}</strong>
              <p class="cart-item-variant">{{ item.size }} · {{ colorName(item.color) }}</p>
              <div class="quantity">
                <button type="button" :aria-label="locale.t('decreaseQuantity')" @click="cart.setQuantity(item.id, item.quantity - 1)">−</button>
                <span>{{ formatNumber(item.quantity, locale.current) }}</span>
                <button type="button" :aria-label="locale.t('increaseQuantity')" @click="cart.setQuantity(item.id, item.quantity + 1)">+</button>
              </div>
            </div>
            <div class="cart-item-price">
              <strong class="cart-item-price-value"><bdi dir="ltr">{{ formatTry(itemPrice(item.product, item.quantity), locale.current) }}</bdi></strong>
              <button class="remove-item-button" type="button" :aria-label="locale.t('remove')" @click="removeItem(item.id)">
                <Trash2 :size="17" :stroke-width="1.7" aria-hidden="true" />
              </button>
            </div>
          </article>
        </div>

        <aside class="summary-card">
          <h2>{{ locale.t('orderSummary') }}</h2>
          <div class="cart-summary-row"><span>{{ locale.t('subtotal') }}</span><strong><bdi dir="ltr">{{ formatTry(itemsTotalTry, locale.current) }}</bdi></strong></div>
          <p class="cart-fee-note">{{ locale.t('feeIncluded') }}</p>
          <div class="cart-summary-row">
            <span>{{ locale.t('shipping') }}</span>
            <strong v-if="pricing.loading || pricing.loadError">{{ locale.t('shippingAtNextStep') }}</strong>
            <strong v-else><bdi v-if="shippingTry !== 0" dir="ltr">{{ formatTry(shippingTry, locale.current) }}</bdi><template v-else>{{ locale.t('free') }}</template></strong>
          </div>
          <div class="cart-total">
            <div class="cart-summary-row"><strong>{{ locale.t('total') }}</strong><strong><bdi dir="ltr">{{ formatTry(totalTry, locale.current) }}</bdi></strong></div>
            <bdi class="cart-toman-estimate" dir="ltr">{{ formatTomanApprox(totalTry, locale.current, pricing.tryToToman) }}</bdi>
          </div>
          <RouterLink class="button button-primary cart-summary-checkout" to="/checkout">
            <span>{{ locale.t('checkout') }}</span>
            <span class="cart-checkout-price" dir="ltr">{{ formatTry(totalTry, locale.current) }}</span>
          </RouterLink>
          <p class="cart-checkout-reassurance">{{ locale.t('cartCheckoutReassurance') }}</p>
        </aside>
      </div>

      <div v-else class="notice catalog-empty" role="status">
        <p>{{ locale.t('cartEmpty') }}</p>
        <RouterLink class="button button-primary" to="/products">{{ locale.t('browseProducts') }}</RouterLink>
      </div>
      <div v-if="removedItem" class="undo-toast" role="status">
        <span>{{ locale.t('itemRemoved') }}</span>
        <button type="button" @click="undoRemove">{{ locale.t('undo') }}</button>
      </div>
      <div v-if="cart.lines.length" class="cart-checkout-dock">
        <RouterLink class="button button-primary cart-sticky-checkout" to="/checkout">
          <span>{{ locale.t('checkout') }}</span>
          <span class="cart-checkout-price" dir="ltr">{{ formatTry(totalTry, locale.current) }}</span>
        </RouterLink>
        <p>{{ locale.t('cartCheckoutReassurance') }}</p>
      </div>
    </div>
  </section>
</template>
