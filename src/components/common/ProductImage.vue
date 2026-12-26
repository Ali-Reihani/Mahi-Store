<script setup lang="ts">
import { ref, watch } from 'vue'
import { Image } from 'lucide-vue-next'

const props = withDefaults(defineProps<{
  src: string
  alt: string
  loading?: 'lazy' | 'eager'
}>(), { loading: 'lazy' })
const failed = ref(!props.src)
const loaded = ref(!props.src)

watch(() => props.src, src => {
  loaded.value = !src
  failed.value = !src
})
</script>

<template>
  <span class="product-image-frame" :class="{ loaded, failed }">
    <span v-if="src && !loaded && !failed" class="image-skeleton" aria-hidden="true" />
    <img
      v-if="src && !failed"
      :src="src"
      :alt="alt"
      :loading="loading"
      decoding="async"
      @load="loaded = true"
      @error="failed = true; loaded = true"
    />
    <span v-if="failed || !src" class="product-image-fallback" aria-hidden="true">
      <slot name="fallback"><Image /></slot>
    </span>
  </span>
</template>
