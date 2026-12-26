<script setup lang="ts">
import { computed, ref } from 'vue'
import { Eye, EyeOff } from 'lucide-vue-next'
import { useLocaleStore } from '../../stores/locale'
import { togglePasswordVisibility } from '../../utils/passwordVisibility'

const props = defineProps<{
  id: string
  name: string
  label: string
  autocomplete: string
  minlength?: number
}>()
const password = defineModel<string>({ required: true })
const locale = useLocaleStore()
const visible = ref(false)
const inputType = computed(() => visible.value ? 'text' : 'password')
const toggleLabel = computed(() => locale.t(visible.value ? 'hidePassword' : 'showPassword'))

function toggleVisibility() {
  visible.value = togglePasswordVisibility(visible.value)
}
</script>

<template>
  <div class="field password-field-control">
    <label :for="props.id">{{ props.label }}</label>
    <div class="password-field">
      <input
        :id="props.id"
        v-model="password"
        :name="props.name"
        :type="inputType"
        :autocomplete="props.autocomplete"
        :minlength="props.minlength"
        required
      />
      <button
        class="password-visibility-toggle"
        type="button"
        :aria-label="toggleLabel"
        :aria-pressed="visible"
        @click="toggleVisibility"
      >
        <EyeOff v-if="visible" :size="20" :stroke-width="1.5" aria-hidden="true" />
        <Eye v-else :size="20" :stroke-width="1.5" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>
