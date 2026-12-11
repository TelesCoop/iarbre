import { computed } from "vue"
import type { Map } from "maplibre-gl"
import { ALL_NETWORKS, ALL_PUBLIC_BUILDING_CATEGORIES, OverlayLayer } from "@/utils/enum"
import { NETWORKS_MIN_ZOOM } from "@/utils/mapLayers"
import { PANORAMAX_ACTIVATION_ZOOM } from "@/utils/panoramax"
import type { MapDisplayState } from "@/types/map"
import type { Overlay, OverlayContext } from "./overlays/defineOverlay"
import { useQPVOverlay } from "./overlays/qpv"
import { useBoundaryOverlay } from "./overlays/boundary"
import { useCadastreOverlay } from "./overlays/cadastre"
import {
  PUBLIC_BUILDINGS_CLICKABLE_LAYERS,
  usePublicBuildingsOverlay
} from "./overlays/publicBuildings"
import { useNetworksOverlay } from "./overlays/networks"
import { usePanoramaxOverlay } from "./overlays/panoramax"

/** Overlay layers drawn on top of the data layer, shared by every map instance. */
export const useOverlayLayers = (context: OverlayContext) => {
  const qpv = useQPVOverlay()
  const boundary = useBoundaryOverlay()
  const networks = useNetworksOverlay(context)
  const panoramax = usePanoramaxOverlay(context)
  const publicBuildings = usePublicBuildingsOverlay({
    ...context,
    onBuildingSelected: () => cadastre.clearCadastreSelection()
  })
  const cadastre = useCadastreOverlay({
    ...context,
    priorityLayerIds: PUBLIC_BUILDINGS_CLICKABLE_LAYERS,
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
    Object.values(OverlayLayer).filter((layer) => overlays[layer].isVisible.value)
  )

  const toggleOverlayLayer = async (layer: OverlayLayer) => {
    const { isVisible, add, remove } = overlays[layer]
    isVisible.value = !isVisible.value

    for (const map of context.mapInstances()) {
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
      overlays[layer].isVisible.value = overlayLayers.includes(layer)
    })
    publicBuildings.selectedPublicBuildingCategories.value =
      publicBuildingCategories ?? ALL_PUBLIC_BUILDING_CATEGORIES
    networks.selectedNetworks.value = shownNetworks ?? ALL_NETWORKS
    cadastre.clearCadastreSelection()
    panoramax.clearPanoramaxSelection()
    publicBuildings.clearPublicBuildingSelection()
  }

  const zoomInAtLeastTo = (zoom: number) => {
    for (const map of context.mapInstances()) {
      if (map.getZoom() < zoom) {
        map.easeTo({ zoom, duration: 600 })
      }
    }
  }

  const toggleQPVLayer = () => toggleOverlayLayer(OverlayLayer.QPV)
  const toggleBoundaryLayer = () => toggleOverlayLayer(OverlayLayer.BOUNDARY)
  const toggleCadastreLayer = () => toggleOverlayLayer(OverlayLayer.CADASTRE)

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
    toggleQPVLayer,
    showBoundaryLayer: boundary.isVisible,
    toggleBoundaryLayer,
    showCadastreLayer: cadastre.overlay.isVisible,
    toggleCadastreLayer,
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
    clearPublicBuildingSelection: publicBuildings.clearPublicBuildingSelection,
    showNetworksLayer: networks.overlay.isVisible,
    toggleNetworksLayer,
    selectedNetworks: networks.selectedNetworks,
    toggleNetwork: networks.toggleNetwork
  }
}
