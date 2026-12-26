<script setup lang="ts">
withDefaults(defineProps<{
  variant?: 'header' | 'footer' | 'auth' | 'admin' | 'admin-header'
}>(), {
  variant: 'header',
})
</script>

<template>
  <img class="site-logo" :class="`site-logo-${variant}`" src="/images/site-logo.png" alt="Site logo" />
</template>
