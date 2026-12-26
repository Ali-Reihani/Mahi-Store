<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ChevronDown } from 'lucide-vue-next'

const props = defineProps<{
  id: string
  name: string
  label: string
  modelValue: string
  options: string[]
  placeholder: string
  emptyMessage: string
  disabled?: boolean
  error?: string
}>()
const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const query = ref(props.modelValue)
const isOpen = ref(false)
const isEditing = ref(false)
const activeIndex = ref(-1)
const listId = computed(() => `${props.id}-options`)
const errorId = computed(() => `${props.id}-error`)
const normalizeSearch = (value: string) => value.replace(/[\s\u200c\u200f]/g, '')
const filteredOptions = computed(() => {
  const search = normalizeSearch(query.value.trim())
  return search
    ? props.options.filter(option => normalizeSearch(option).includes(search))
    : props.options
})

watch(() => props.modelValue, value => {
  if (!isEditing.value && value !== query.value) query.value = value
})

function updateQuery(event: Event) {
  isEditing.value = true
  query.value = (event.target as HTMLInputElement).value
  activeIndex.value = -1
  isOpen.value = true
  if (query.value !== props.modelValue) emit('update:modelValue', '')
}

function selectOption(option: string) {
  isEditing.value = false
  query.value = option
  activeIndex.value = -1
  isOpen.value = false
  emit('update:modelValue', option)
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    isOpen.value = true
    if (filteredOptions.value.length) {
      activeIndex.value = Math.min(activeIndex.value + 1, filteredOptions.value.length - 1)
    }
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    isOpen.value = true
    if (filteredOptions.value.length) activeIndex.value = Math.max(activeIndex.value - 1, 0)
  } else if (event.key === 'Enter' && isOpen.value && activeIndex.value >= 0) {
    const option = filteredOptions.value[activeIndex.value]
    if (option) {
      event.preventDefault()
      selectOption(option)
    }
  } else if (event.key === 'Escape') {
    isOpen.value = false
    isEditing.value = false
    query.value = props.modelValue
  }
}

function closeOptions() {
  isOpen.value = false
  isEditing.value = false
}
</script>

<template>
  <div class="field searchable-select">
    <label :for="id">{{ label }}</label>
    <div class="searchable-select-control">
      <input
        :id="id"
        :name="name"
        role="combobox"
        type="text"
        autocomplete="off"
        aria-autocomplete="list"
        :aria-expanded="isOpen"
        :aria-controls="listId"
        :aria-activedescendant="activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined"
        aria-required="true"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="error ? errorId : undefined"
        :value="query"
        :placeholder="placeholder"
        :disabled="disabled"
        @input="updateQuery"
        @focus="isOpen = true"
        @blur="closeOptions"
        @keydown="handleKeydown"
      />
      <ChevronDown :size="18" aria-hidden="true" />
      <ul v-show="isOpen && !disabled" :id="listId" class="searchable-select-options" role="listbox">
        <li
          v-for="(option, index) in filteredOptions"
          :id="`${listId}-${index}`"
          :key="option"
          role="option"
          :aria-selected="option === modelValue"
          :class="{ active: index === activeIndex }"
          @pointerdown.prevent="selectOption(option)"
          @mouseenter="activeIndex = index"
        >
          {{ option }}
        </li>
        <li v-if="!filteredOptions.length" class="searchable-select-empty" role="presentation">
          {{ emptyMessage }}
        </li>
      </ul>
    </div>
    <small v-if="error" :id="errorId" class="field-error">{{ error }}</small>
  </div>
</template>
