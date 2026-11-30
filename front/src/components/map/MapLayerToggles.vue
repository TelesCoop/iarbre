<script lang="ts" setup>
import { useMapStore } from "@/stores/map"
import {
  ALL_NETWORKS,
  ALL_PUBLIC_BUILDING_CATEGORIES,
  NETWORKS_ACCURACY_WARNING,
  NETWORKS_ATTRIBUTION_SOURCES,
  NetworkToLabel,
  PublicBuildingCategoryToLabel
} from "@/utils/enum"
import { NETWORK_COLORS, NETWORKS_MIN_ZOOM, PUBLIC_BUILDING_COLORS } from "@/utils/mapLayers"
import { PANORAMAX_ACTIVATION_ZOOM, PANORAMAX_SEQUENCES_MIN_ZOOM } from "@/utils/panoramax"
import MapLayerFilterToggle from "@/components/map/MapLayerFilterToggle.vue"
import IconPublicBuilding from "@/components/icons/IconPublicBuilding.vue"
import IconNetwork from "@/components/icons/IconNetwork.vue"
import IconWarning from "@/components/icons/IconWarning.vue"
import IconBuilding from "@/components/icons/IconBuilding.vue"
import IconMap from "@/components/icons/IconMap.vue"
import IconBoundary from "@/components/icons/IconBoundary.vue"
import IconPanoramax from "@/components/icons/IconPanoramax.vue"

const mapStore = useMapStore()

const publicBuildingOptions = ALL_PUBLIC_BUILDING_CATEGORIES.map((category) => ({
  value: category,
  label: PublicBuildingCategoryToLabel[category],
  color: PUBLIC_BUILDING_COLORS[category]
}))

const networkOptions = ALL_NETWORKS.map((network) => ({
  value: network,
  label: NetworkToLabel[network],
  color: NETWORK_COLORS[network]
}))
</script>

<template>
  <div class="layer-toggles">
    <button
      :class="['layer-chip', { active: mapStore.showQPVLayer }]"
      data-cy="qpv-toggle"
      type="button"
      @click="mapStore.toggleQPVLayer()"
    >
      <IconBuilding class="layer-chip__icon" :size="14" />
      QPV
    </button>
    <button
      :class="['layer-chip', { active: mapStore.showCadastreLayer }]"
      data-cy="cadastre-toggle"
      type="button"
      @click="mapStore.toggleCadastreLayer()"
    >
      <IconMap class="layer-chip__icon" :size="14" />
      Cadastre
    </button>
    <button
      :class="['layer-chip', { active: mapStore.showBoundaryLayer }]"
      data-cy="boundary-toggle"
      type="button"
      @click="mapStore.toggleBoundaryLayer()"
    >
      <IconBoundary class="layer-chip__icon" :size="14" />
      Communes
    </button>
    <MapLayerFilterToggle
      :active="mapStore.showPanoramaxLayer"
      :hint-target-zoom="PANORAMAX_ACTIVATION_ZOOM"
      :min-zoom="PANORAMAX_SEQUENCES_MIN_ZOOM"
      :zoom-hint="`Panoramax s'affiche à partir du zoom ${PANORAMAX_SEQUENCES_MIN_ZOOM}`"
      label="Panoramax"
      name="panoramax"
      @toggle="mapStore.togglePanoramaxLayer()"
    >
      <template #icon>
        <IconPanoramax class="layer-chip__icon" :size="14" />
      </template>
    </MapLayerFilterToggle>
    <MapLayerFilterToggle
      :active="mapStore.showPublicBuildingsLayer"
      :options="publicBuildingOptions"
      :selected="mapStore.selectedPublicBuildingCategories"
      label="Bâtiments publics"
      name="public-buildings"
      options-label="catégories de bâtiments publics"
      @toggle="mapStore.togglePublicBuildingsLayer()"
      @toggle-option="mapStore.togglePublicBuildingCategory"
    >
      <template #icon>
        <IconPublicBuilding class="layer-chip__icon" :size="14" />
      </template>
    </MapLayerFilterToggle>
    <MapLayerFilterToggle
      :active="mapStore.showNetworksLayer"
      :options="networkOptions"
      :selected="mapStore.selectedNetworks"
      label="Réseaux"
      :min-zoom="NETWORKS_MIN_ZOOM"
      :zoom-hint="`Les réseaux s'affichent à partir du zoom ${NETWORKS_MIN_ZOOM}`"
      name="networks"
      unfold-on-toggle
      options-label="réseaux affichés"
      @toggle="mapStore.toggleNetworksLayer()"
      @toggle-option="mapStore.toggleNetwork"
    >
      <template #icon>
        <IconNetwork class="layer-chip__icon" :size="14" />
      </template>
      <template #footer>
        <p
          class="flex items-start gap-1.5 mt-2 pt-2 border-t border-gray-200 text-xs text-gray-600"
        >
          <IconWarning class="shrink-0 mt-0.5" :size="12" aria-hidden="true" />
          {{ NETWORKS_ACCURACY_WARNING }}
        </p>
        <p class="mt-1 text-xs text-gray-500" data-cy="networks-sources">
          Source :
          <template v-for="(source, index) in NETWORKS_ATTRIBUTION_SOURCES" :key="source.url">
            <template v-if="index > 0">, </template>
            <a
              :href="source.url"
              class="text-primary-500"
              rel="noopener noreferrer"
              target="_blank"
              >{{ source.label }}</a
            >
          </template>
        </p>
      </template>
    </MapLayerFilterToggle>
  </div>
</template>

<style scoped>
@reference "@/styles/main.css";

.layer-toggles {
  @apply flex flex-wrap items-center justify-center gap-1.5 px-2.5 py-1.5;
  @apply bg-white border border-gray-200 rounded-lg;
}
</style>
