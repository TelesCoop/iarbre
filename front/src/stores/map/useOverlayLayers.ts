import { computed } from "vue"
import type { Ref } from "vue"
import type { Map } from "maplibre-gl"
import { ALL_NETWORKS, ALL_PUBLIC_BUILDING_CATEGORIES, OverlayLayer } from "@/utils/enum"
import { NETWORKS_MIN_ZOOM } from "@/utils/mapLayers"
import { PANORAMAX_ACTIVATION_ZOOM } from "@/utils/panoramax"
import type { MapDisplayState } from "@/types/map"
import type { PublicBuildingProperties } from "@/services/publicBuildingService"
import { PUBLIC_BUILDINGS_FILL_LAYER, PUBLIC_BUILDINGS_POINT_LAYER } from "@/utils/mapIds"
import type { Overlay } from "./overlays/defineOverlay"
import { useBoundaryOverlay, useQPVOverlay } from "./overlays/casedLines"
import { useCadastreOverlay } from "./overlays/cadastre"
import { usePublicBuildingsOverlay } from "./overlays/publicBuildings"
import { useNetworksOverlay } from "./overlays/networks"
import { usePanoramaxOverlay } from "./overlays/panoramax"

/** Shown on every map and kept out of the URL: the culture showcase has no switch for them. */
const ALWAYS_VISIBLE_OVERLAYS = [OverlayLayer.PUBLIC_BUILDINGS]

/** Overlay layers drawn on top of the data layer, shared by every map instance. */
export const useOverlayLayers = (
  mapInstances: () => Map[],
  canSelectPublicBuilding: Ref<boolean>,
  onPublicBuildingSelected: (building: PublicBuildingProperties) => void
) => {
  const qpv = useQPVOverlay()
  const boundary = useBoundaryOverlay()
  const networks = useNetworksOverlay(mapInstances)
  const panoramax = usePanoramaxOverlay(mapInstances)
  const publicBuildings = usePublicBuildingsOverlay({
    mapInstances,
    canSelect: canSelectPublicBuilding,
    onBuildingSelected: (building) => {
      cadastre.clearCadastreSelection()
      onPublicBuildingSelected(building)
    }
  })
  const cadastre = useCadastreOverlay({
    mapInstances,
    priorityLayerIds: [PUBLIC_BUILDINGS_FILL_LAYER, PUBLIC_BUILDINGS_POINT_LAYER],
    onParcelSelected: publicBuildings.clearPublicBuildingSelection
  })

  const overlays: Record<OverlayLayer, Overlay> = {
    [OverlayLayer.QPV]: qpv,
    [OverlayLayer.CADASTRE]: cadastre.overlay,
    [OverlayLayer.BOUNDARY]: boundary,
    [OverlayLayer.PANORAMAX]: panoramax.overlay,
    [OverlayLayer.PUBLIC_BUILDINGS]: publicBuildings.overlay,
    [OverlayLayer.NETWORKS]: networks.overlay
  }

  const visibleOverlayLayers = computed(() =>
    Object.values(OverlayLayer).filter(
      (layer) => overlays[layer].isVisible.value && !ALWAYS_VISIBLE_OVERLAYS.includes(layer)
    )
  )

  const toggleOverlayLayer = async (layer: OverlayLayer) => {
    const { isVisible, add, remove } = overlays[layer]
    isVisible.value = !isVisible.value

    for (const map of mapInstances()) {
      if (isVisible.value) {
        await add(map)
      } else {
        remove(map)
      }
    }
  }

  const addVisibleOverlayLayers = (map: Map) => {
    Object.values(overlays).forEach(({ isVisible, add }) => {
      if (isVisible.value) add(map)
    })
  }

  const removeOverlayLayers = (map: Map) => {
    Object.values(overlays).forEach(({ layerId, remove }) => {
      if (map.getLayer(layerId)) remove(map)
    })
  }

  /** Show the overlays and filters of a display state, dropping the selections of a previous visit. */
  const restoreOverlays = ({
    overlayLayers,
    publicBuildingCategories,
    networks: shownNetworks
  }: MapDisplayState) => {
    Object.values(OverlayLayer).forEach((layer) => {
      overlays[layer].isVisible.value =
        overlayLayers.includes(layer) || ALWAYS_VISIBLE_OVERLAYS.includes(layer)
    })
    publicBuildings.selectedPublicBuildingCategories.value =
      publicBuildingCategories ?? ALL_PUBLIC_BUILDING_CATEGORIES
    networks.selectedNetworks.value = shownNetworks ?? ALL_NETWORKS
    cadastre.clearCadastreSelection()
    panoramax.clearPanoramaxSelection()
    publicBuildings.clearPublicBuildingSelection()
  }

  const zoomInAtLeastTo = (zoom: number) => {
    for (const map of mapInstances()) {
      if (map.getZoom() < zoom) {
        map.easeTo({ zoom, duration: 600 })
      }
    }
  }

  const togglePublicBuildingsLayer = () => {
    if (publicBuildings.overlay.isVisible.value) publicBuildings.clearPublicBuildingSelection()
    return toggleOverlayLayer(OverlayLayer.PUBLIC_BUILDINGS)
  }

  const toggleNetworksLayer = () => {
    toggleOverlayLayer(OverlayLayer.NETWORKS)
    if (networks.overlay.isVisible.value) zoomInAtLeastTo(NETWORKS_MIN_ZOOM)
  }

  const togglePanoramaxLayer = () => {
    if (panoramax.overlay.isVisible.value) panoramax.clearPanoramaxSelection()
    toggleOverlayLayer(OverlayLayer.PANORAMAX)
    if (panoramax.overlay.isVisible.value) zoomInAtLeastTo(PANORAMAX_ACTIVATION_ZOOM)
  }

  return {
    visibleOverlayLayers,
    addVisibleOverlayLayers,
    removeOverlayLayers,
    restoreOverlays,
    zoomInAtLeastTo,
    showQPVLayer: qpv.isVisible,
    toggleQPVLayer: () => toggleOverlayLayer(OverlayLayer.QPV),
    showBoundaryLayer: boundary.isVisible,
    toggleBoundaryLayer: () => toggleOverlayLayer(OverlayLayer.BOUNDARY),
    showCadastreLayer: cadastre.overlay.isVisible,
    toggleCadastreLayer: () => toggleOverlayLayer(OverlayLayer.CADASTRE),
    selectedCadastreParcel: cadastre.selectedCadastreParcel,
    clearCadastreSelection: cadastre.clearCadastreSelection,
    showPanoramaxLayer: panoramax.overlay.isVisible,
    togglePanoramaxLayer,
    selectedPanoramaxPicture: panoramax.selectedPanoramaxPicture,
    clearPanoramaxSelection: panoramax.clearPanoramaxSelection,
    showPublicBuildingsLayer: publicBuildings.overlay.isVisible,
    togglePublicBuildingsLayer,
    selectedPublicBuildingCategories: publicBuildings.selectedPublicBuildingCategories,
    togglePublicBuildingCategory: publicBuildings.togglePublicBuildingCategory,
    selectedPublicBuilding: publicBuildings.selectedPublicBuilding,
    selectPublicBuilding: publicBuildings.selectPublicBuilding,
    fetchPublicBuildings: publicBuildings.fetchPublicBuildings,
    clearPublicBuildingSelection: publicBuildings.clearPublicBuildingSelection,
    showNetworksLayer: networks.overlay.isVisible,
    toggleNetworksLayer,
    selectedNetworks: networks.selectedNetworks,
    toggleNetwork: networks.toggleNetwork
  }
}
