<script lang="ts" setup generic="T extends string">
import { computed, ref } from "vue"
import { useTapOutside } from "@/composables/useTapOutside"
import { useMapStore } from "@/stores/map"
import IconChevron from "@/components/icons/IconChevron.vue"
import ContextDataZoomHint from "@/components/contextData/shared/ContextDataZoomHint.vue"

const props = withDefaults(
  defineProps<{
    /** Prefix of the data-cy attributes and of the popover id. */
    name: string
    label: string
    active: boolean
    /** Accessible name of the popover listing the options. */
    optionsLabel?: string
    /** Without options the chip has no caret and no drawer. */
    options?: { value: T; label: string; color: string }[]
    selected?: T[]
    /** Unfold the options when the layer is turned on, fold them when it is turned off. */
    unfoldOnToggle?: boolean
    /** Zoom below which the layer shows nothing: the chip is dimmed and a zoom hint is shown. */
    minZoom?: number
    zoomHint?: string
    /** Zoom applied by the hint button, minZoom by default. */
    hintTargetZoom?: number
  }>(),
  {
    optionsLabel: "",
    options: () => [],
    selected: () => [],
    minZoom: undefined,
    zoomHint: "",
    hintTargetZoom: undefined
  }
)

const emit = defineEmits<{
  toggle: []
  toggleOption: [value: T]
}>()

const mapStore = useMapStore()
const isExpanded = ref(false)
const wrapperRef = ref<HTMLElement | null>(null)

const isZoomedOut = computed(
  () => props.active && props.minZoom !== undefined && mapStore.currentZoom < props.minZoom
)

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
    <div
      :class="[
        'layer-chip !p-0 overflow-hidden',
        { active, 'layer-chip--zoomed-out': isZoomedOut }
      ]"
    >
      <button
        :class="[
          'flex items-center gap-1.5 py-1.5 pl-3 cursor-pointer',
          options.length ? 'pr-2' : 'pr-3'
        ]"
        :data-cy="`${name}-toggle`"
        type="button"
        @click="handleToggle"
      >
        <slot name="icon" />
        {{ label }}
      </button>
      <button
        v-if="options.length"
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
      <ContextDataZoomHint
        v-if="isZoomedOut"
        :message="zoomHint"
        :target-zoom="hintTargetZoom ?? minZoom!"
        direction="in"
        keep-center
      />
      <slot name="footer" />
    </div>
    <div v-else-if="isZoomedOut" class="map-popover w-64" :data-cy="`${name}-zoom-hint`">
      <ContextDataZoomHint
        :message="zoomHint"
        :target-zoom="hintTargetZoom ?? minZoom!"
        class="!mt-0"
        direction="in"
        keep-center
      />
    </div>
  </div>
</template>
