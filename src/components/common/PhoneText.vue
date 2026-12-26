<script setup lang="ts">
import { PHONE_TEXT_ATTRIBUTES } from '../../utils/phoneText'
</script>

<template>
  <bdi v-bind="PHONE_TEXT_ATTRIBUTES" class="phone-text"><slot /></bdi>
</template>
