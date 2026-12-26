<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { Check, Search, ShoppingBag } from 'lucide-vue-next'
import { useLocaleStore } from '../../stores/locale'
import { useCartStore } from '../../stores/cart'
import { formatNumber } from '../../utils/currency'
import SiteLogo from './SiteLogo.vue'

const locale = useLocaleStore()
const cart = useCartStore()
const languageMenu = ref<HTMLElement | null>(null)
const languageMenuOpen = ref(false)
const scrolled = ref(false)
const languageOptions = ['fa', 'en', 'tr'] as const

function chooseLanguage(language: typeof languageOptions[number]) {
  locale.setLocale(language)
  languageMenuOpen.value = false
}

function closeOnOutsideClick(event: PointerEvent) {
  if (!languageMenu.value?.contains(event.target as Node)) languageMenuOpen.value = false
}

function closeOnEscape(event: KeyboardEvent) {
  if (event.key === 'Escape') languageMenuOpen.value = false
}

function updateScrollState() {
  scrolled.value = window.scrollY > 8
}

onMounted(() => {
  document.addEventListener('pointerdown', closeOnOutsideClick)
  document.addEventListener('keydown', closeOnEscape)
  window.addEventListener('scroll', updateScrollState, { passive: true })
  updateScrollState()
})

onUnmounted(() => {
  document.removeEventListener('pointerdown', closeOnOutsideClick)
  document.removeEventListener('keydown', closeOnEscape)
  window.removeEventListener('scroll', updateScrollState)
})
</script>

<template>
  <header class="site-header glass-header" :class="{ scrolled }">
    <div class="container header-inner">
      <RouterLink class="brand site-logo-link" to="/"><SiteLogo /></RouterLink>

      <nav class="main-nav">
        <RouterLink to="/">{{ locale.t('home') }}</RouterLink>
        <RouterLink to="/products">{{ locale.t('discover') }}</RouterLink>
        <RouterLink to="/products">{{ locale.t('categories') }}</RouterLink>
      </nav>

      <div class="header-actions">
        <div ref="languageMenu" class="language-switcher">
          <button
            class="language-toggle"
            type="button"
            translate="no"
            :aria-label="locale.t('language')"
            aria-haspopup="menu"
            :aria-expanded="languageMenuOpen"
            @click="languageMenuOpen = !languageMenuOpen"
          >
            <span :class="{ current: locale.current === 'fa' }">FA</span>
            <span aria-hidden="true">|</span>
            <span :class="{ current: locale.current === 'en' }">EN</span>
            <span aria-hidden="true">|</span>
            <span :class="{ current: locale.current === 'tr' }">TR</span>
          </button>
          <div v-if="languageMenuOpen" class="language-popover" role="menu" :aria-label="locale.t('language')">
            <button
              v-for="language in languageOptions"
              :key="language"
              type="button"
              role="menuitemradio"
              :aria-checked="locale.current === language"
              translate="no"
              @click="chooseLanguage(language)"
            >
              <span>{{ language.toUpperCase() }}</span>
              <Check v-if="locale.current === language" aria-hidden="true" />
            </button>
          </div>
        </div>
        <RouterLink class="glass-icon-button header-search-link" to="/search" :aria-label="locale.t('search')">
          <Search />
        </RouterLink>
        <RouterLink
          class="glass-icon-button header-cart-link desktop-header-cart"
          to="/cart"
          :aria-label="`${locale.t('bag')}, ${formatNumber(cart.itemCount, locale.current)} ${locale.t(cart.itemCount === 1 ? 'cartItemSingular' : 'cartItemPlural')}`"
        >
          <ShoppingBag :size="20" :stroke-width="1.5" aria-hidden="true" />
          <span v-if="cart.itemCount > 0" class="cart-count-badge" aria-hidden="true">
            {{ formatNumber(Math.min(cart.itemCount, 99), locale.current) }}{{ cart.itemCount > 99 ? '+' : '' }}
          </span>
        </RouterLink>
      </div>
    </div>
  </header>
</template>
