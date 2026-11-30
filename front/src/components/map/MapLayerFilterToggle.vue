<script lang="ts" setup generic="T extends string">
import { ref } from "vue"
import { useTapOutside } from "@/composables/useTapOutside"
import IconChevron from "@/components/icons/IconChevron.vue"

const props = defineProps<{
  /** Prefix of the data-cy attributes and of the popover id. */
  name: string
  label: string
  /** Accessible name of the popover listing the options. */
  optionsLabel: string
  active: boolean
  options: { value: T; label: string; color: string }[]
  selected: T[]
  /** Unfold the options when the layer is turned on, fold them when it is turned off. */
  unfoldOnToggle?: boolean
}>()

const emit = defineEmits<{
  toggle: []
  toggleOption: [value: T]
}>()

const isExpanded = ref(false)
const wrapperRef = ref<HTMLElement | null>(null)

const handleKeydown = (event: KeyboardEvent) => {
  if (event.key === "Escape") isExpanded.value = false
}

const handleToggle = () => {
  if (props.unfoldOnToggle) isExpanded.value = !props.active
  emit("toggle")
}

useTapOutside(wrapperRef, () => {
  isExpanded.value = false
})
</script>

<template>
  <div ref="wrapperRef" class="relative flex items-center" @keydown="handleKeydown">
    <div :class="['layer-chip !p-0 overflow-hidden', { active }]">
      <button
        class="flex items-center gap-1.5 py-1.5 pl-3 pr-2 cursor-pointer"
        :data-cy="`${name}-toggle`"
        type="button"
        @click="handleToggle"
      >
        <slot name="icon" />
        {{ label }}
      </button>
      <button
        :aria-expanded="isExpanded"
        :aria-controls="`${name}-categories`"
        :aria-label="`Filtrer les ${optionsLabel}`"
        class="flex items-center self-stretch pl-1.5 pr-2.5 border-l border-current/20 cursor-pointer"
        :data-cy="`${name}-categories-toggle`"
        type="button"
        @click="isExpanded = !isExpanded"
      >
        <IconChevron :direction="isExpanded ? 'down' : 'up'" :size="12" />
      </button>
    </div>

    <div
      v-if="isExpanded"
      :id="`${name}-categories`"
      class="map-popover flex flex-col min-w-48"
      :data-cy="`${name}-categories`"
      role="group"
      :aria-label="optionsLabel"
    >
      <label
        v-for="option in options"
        :key="option.value"
        :data-cy="`${name}-category-${option.value}`"
        class="flex items-center gap-2 py-1 cursor-pointer text-xs font-sans text-gray-700"
      >
        <input
          :checked="selected.includes(option.value)"
          class="accent-primary-500 cursor-pointer"
          type="checkbox"
          @change="emit('toggleOption', option.value)"
        />
        <span
          :style="{ backgroundColor: option.color }"
          class="w-2.5 h-2.5 rounded-full shrink-0"
          aria-hidden="true"
        />
        {{ option.label }}
      </label>
      <slot name="footer" />
    </div>
  </div>
</template>
