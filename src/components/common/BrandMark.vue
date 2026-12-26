<script setup lang="ts">
import { computed } from 'vue'
import { brands } from '../../data/brands'
import { useCatalogMediaStore } from '../../stores/catalogMedia'

const props = withDefaults(defineProps<{ name: string; brandSlug?: string; iconOnly?: boolean }>(), {
  iconOnly: false,
})
const media = useCatalogMediaStore()
const brand = computed(() => brands.find(item => item.slug === props.brandSlug || item.name === props.name))
const logo = computed(() => brand.value ? media.logoFor(brand.value.slug) : null)
const logoSource = computed(() => logo.value
  ? `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(logo.value)}`
  : props.iconOnly ? brand.value?.logoPath ?? '' : '')
</script>

<template>
  <span class="brand-mark" :class="{ 'brand-mark-icon-only': iconOnly }">
    <img v-if="logoSource" :src="logoSource" :alt="`${name} logo`" />
    <span v-else class="brand-wordmark">{{ name }}</span>
  </span>
</template>
