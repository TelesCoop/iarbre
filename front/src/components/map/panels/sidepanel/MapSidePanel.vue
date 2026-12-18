<template>
  <!-- Desktop sidepanel -->
  <div
    ref="desktopPanel"
    :class="['map-sidepanel', { 'is-hidden': !isSidePanelVisible }]"
    data-cy="map-side-panel"
  >
    <MapSidePanelHeader class="flex-shrink-0" data-cy="map-side-panel-header" />
    <div
      class="px-4 w-full flex-1 min-h-0 flex flex-col overflow-hidden"
      data-cy="map-side-panel-content"
    >
      <MapCulturePlacesList
        v-if="appStore.culturePlacesListVisible"
        class="w-full flex-1"
        @select="focusPlace"
      />
      <template v-else>
        <MapLayerSwitcher class="w-full" data-cy="map-layer-switcher" />
        <MapContextData class="w-full flex-1 min-h-0 overflow-hidden" data-cy="map-context-data" />
      </template>
    </div>
    <div class="sidebar-footer" data-cy="map-side-panel-footer">
      <div class="w-full" data-cy="map-side-panel-download">
        <MapSidePanelDownload />
      </div>
    </div>
  </div>

  <!-- Mobile bottom panel -->
  <div :class="{ 'is-open': isPanelOpen }" class="mobile-panel" data-cy="mobile-panel">
    <div class="mobile-panel-header">
      <button class="mobile-panel-handle" data-cy="mobile-panel-handle" @click="togglePanel">
        <span class="handle-text">{{ isPanelOpen ? "Fermer" : "Voir les détails" }}</span>
      </button>
      <div v-if="isPanelOpen" class="mobile-panel-toggles">
        <MapLayerToggles />
        <MapContextTools />
        <MethodologyButton />
      </div>
    </div>

    <div class="mobile-panel-content">
      <div class="mobile-panel-scroll">
        <MapCulturePlacesList
          v-if="appStore.culturePlacesListVisible"
          class="w-full"
          @select="focusPlace"
        />
        <MapContextData v-else class="w-full" />
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { ref, watch, computed } from "vue"
import { useMapStore } from "@/stores/map"
import { useAppStore } from "@/stores/app"
import type { PublicBuildingProperties } from "@/services/publicBuildingService"
import { geometryBounds } from "@/utils/geo"

const PLACE_FOCUS_PADDING_PX = 80
const PLACE_FOCUS_MAX_ZOOM = 17

const mapStore = useMapStore()
const appStore = useAppStore()

const isSidePanelVisible = computed(() => appStore.sidePanelVisible)
const isPanelOpen = ref(false)
const desktopPanel = ref<HTMLElement | null>(null)

const togglePanel = () => {
  isPanelOpen.value = !isPanelOpen.value
}

/** Frame the place in the part of the map left visible by the desktop panel. */
const focusPlace = (place: GeoJSON.Feature<GeoJSON.Geometry, PublicBuildingProperties>) => {
  mapStore.selectPublicBuilding(place.id as number)
  isPanelOpen.value = false
  const map = mapStore.getMapInstance("default")
  if (!map || place.geometry.type === "GeometryCollection") return
  const panelRight = desktopPanel.value?.getBoundingClientRect().right ?? 0
  const mapLeft = map.getContainer().getBoundingClientRect().left
  map.fitBounds(geometryBounds(place.properties.dashboardZone ?? place.geometry), {
    maxZoom: PLACE_FOCUS_MAX_ZOOM,
    padding: {
      top: PLACE_FOCUS_PADDING_PX,
      bottom: PLACE_FOCUS_PADDING_PX,
      right: PLACE_FOCUS_PADDING_PX,
      left: Math.max(0, panelRight - mapLeft) + PLACE_FOCUS_PADDING_PX
    }
  })
}

watch(
  () => appStore.culturePlacesListVisible,
  (visible) => (isPanelOpen.value = visible)
)

// Open panel automatically when context data is set
watch(
  () => mapStore.contextData.data,
  (newData) => {
    if (newData) {
      isPanelOpen.value = true
    }
  }
)
</script>
<style scoped>
@reference "@/styles/main.css";

.map-sidepanel {
  @apply hidden lg:flex h-full flex-col bg-white overflow-hidden;
  @apply rounded-r-xl;
  @apply transition-transform duration-300 ease-out;
  @apply fixed top-0;
  z-index: var(--z-map-sidepanel);
  left: 4.5rem;
  width: var(--width-sidepanel);
  box-shadow: 8px 0 32px -16px rgba(16, 24, 40, 0.18);
}

.map-sidepanel.is-hidden {
  transform: translateX(-100%);
}

.sidebar-footer {
  @apply relative flex items-center;
  @apply bg-primary-500 flex-shrink-0;
  @apply w-full;
  height: 152px;
}

/* Mobile bottom panel */
.mobile-panel {
  @apply lg:hidden fixed left-0 right-0 bg-white;
  z-index: var(--z-map-sheet);
  @apply rounded-t-xl;
  @apply transition-transform duration-300 ease-out;
  bottom: var(--mobile-bar-height);
  transform: translateY(calc(100% - var(--mobile-panel-peek)));
  box-shadow: 0 -8px 32px -16px rgba(16, 24, 40, 0.18);
}

.mobile-panel.is-open {
  transform: translateY(0);
}

.mobile-panel-header {
  @apply bg-white rounded-t-xl border-b border-gray-200 flex-shrink-0;
}

.mobile-panel-handle {
  @apply w-full flex items-center justify-center py-3 cursor-pointer;
  @apply min-h-11;
}

.handle-text {
  @apply text-sm font-medium text-gray-700;
}

.mobile-panel-toggles {
  @apply flex flex-wrap items-center justify-center gap-2 px-3 pb-2;
}

.mobile-panel-content {
  @apply flex flex-col;
  max-height: 50vh;
}

.mobile-panel-scroll {
  @apply px-3 pb-3 w-full overflow-y-auto flex-1 min-h-0;
}
</style>
