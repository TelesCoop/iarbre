import { computed, markRaw, ref, watch } from "vue"
import { defineStore } from "pinia"
import { Map } from "maplibre-gl"
import { useMapFilters } from "@/composables/useMapFilters"
import { useContextData } from "@/composables/useContextData"
import { MAX_ZOOM, MIN_ZOOM, DEFAULT_MAP_STYLE } from "@/utils/constants"
import { DataType, MapStyle, DataTypeToGeolevel, SelectionMode } from "@/utils/enum"
import { loadMapStyle } from "@/utils/mapStyleOptions"
import { VulnerabilityMode as VulnerabilityModeType } from "@/utils/vulnerability"
import {
  BIOSPHERE_DETAIL_ZOOM,
  toCoarseFilters,
  toDetailFilters
} from "@/utils/biosphere_functional_integrity"
import { getLayerId, getSourceId } from "@/utils/mapIds"
import { keepTerraDrawLayers } from "@/utils/mapTerraDraw"
import { createMapControls } from "@/utils/mapControls"
import type { MapDisplayState } from "@/types/map"
import { useOverlayLayers } from "./useOverlayLayers"
import { useShapeSelection } from "./useShapeSelection"
import { useDataLayer } from "./useDataLayer"

export const useMapStore = defineStore("map", () => {
  const mapInstancesByIds = ref<Record<string, Map>>({})
  const mapInstances = () => Object.values(mapInstancesByIds.value)
  const getMainMap = (): Map | undefined => mapInstancesByIds.value["default"]
  const selectedDataType = ref<DataType>(DataType.PLANTABILITY)
  const selectedMapStyle = ref<MapStyle>(DEFAULT_MAP_STYLE)
  const vulnerabilityMode = ref<VulnerabilityModeType>(VulnerabilityModeType.DAY)
  const currentZoom = ref<number>(14)
  const currentBearing = ref<number>(0)
  const contextData = useContextData(selectedDataType)
  const {
    initShapeDrawing,
    cleanupShapeDrawing,
    recalculateShapeSelection,
    retryContextData,
    selectionMode,
    ...shapeSelectionApi
  } = useShapeSelection({
    selectedDataType,
    contextData,
    getMainMap
  })

  const {
    visibleOverlayLayers,
    addVisibleOverlayLayers,
    removeOverlayLayers,
    restoreOverlays,
    zoomInAtLeastTo,
    ...overlayLayersApi
  } = useOverlayLayers(
    mapInstances,
    computed(
      () => selectionMode.value === SelectionMode.POINT || shapeSelectionApi.isPlaceZone.value
    ),
    ({ dashboardZone }) => {
      if (dashboardZone) shapeSelectionApi.drawZone(dashboardZone)
    }
  )

  const {
    clearAllFilters,
    setFilteredValues,
    applyFilters,
    hasActiveFilters,
    isFiltered,
    filteredValues,
    toggleFilter,
    activeFiltersCount
  } = useMapFilters({ mapInstances, selectedDataType, vulnerabilityMode })

  const {
    addDataLayer,
    removeDataLayer,
    resetDataSelection,
    clickCoordinates,
    use3D,
    toggle3D,
    showVegestrateHeight,
    ...dataLayerApi
  } = useDataLayer({
    mapInstances,
    getMainMap,
    selectedDataType,
    vulnerabilityMode,
    filteredValues,
    selectionMode,
    contextData
  })

  const { setupControls, removeControls } = createMapControls(use3D, toggle3D)

  const toggleAndApplyFilter = (value: number | string) => {
    toggleFilter(value)
    applyFilters()
  }

  const resetFilters = () => {
    clearAllFilters()
    applyFilters()
  }

  watch(
    () => currentZoom.value >= BIOSPHERE_DETAIL_ZOOM,
    (isDetail) => {
      if (selectedDataType.value !== DataType.BIOSPHERE_FUNCTIONAL_INTEGRITY) return
      setFilteredValues(
        isDetail ? toDetailFilters(filteredValues.value) : toCoarseFilters(filteredValues.value)
      )
      applyFilters()
    }
  )

  const getMapInstance = (mapId: string): Map => {
    return mapInstancesByIds.value[mapId]
  }

  /** Rebuild the layers of every map, `replace` swapping the data layer or the style in between. */
  const rebuildMaps = (replace: (map: Map) => void) => {
    mapInstances().forEach((map) => {
      // Clear overlay layers before removing sources
      removeOverlayLayers(map)
      removeControls(map)
      replace(map)
      addDataLayer(map)
      addVisibleOverlayLayers(map)
      setupControls(map)
      // MapComponent is listening to moveend event
      map.fire("moveend")
    })
  }

  const changeDataType = (datatype: DataType) => {
    const previousDataType = selectedDataType.value
    if (datatype !== DataType.VEGESTRATE) showVegestrateHeight.value = false
    selectedDataType.value = datatype
    clearAllFilters()
    contextData.removeData()
    resetDataSelection()
    rebuildMaps((map) => removeDataLayer(map, previousDataType))
    recalculateShapeSelection()
  }

  const refreshDatatype = () => {
    changeDataType(selectedDataType.value)
  }

  const toggleVegestrateHeight = () => {
    showVegestrateHeight.value = !showVegestrateHeight.value
    refreshDatatype()
  }

  const changeMapStyle = (mapstyle: MapStyle) => {
    selectedMapStyle.value = mapstyle
    rebuildMaps((map) =>
      map.setStyle(loadMapStyle(mapstyle), { transformStyle: keepTerraDrawLayers })
    )
  }

  const initMap = (
    mapId: string,
    initialDatatype: DataType,
    initialDisplayState: MapDisplayState
  ) => {
    const { filters: initialFilters, mapStyle } = initialDisplayState
    selectedDataType.value = initialDatatype
    selectedMapStyle.value = mapStyle
    restoreOverlays(initialDisplayState)
    setFilteredValues(initialFilters)

    // markRaw: a reactive proxy around a maplibre Map breaks paint updates.
    // Style expressions read Color.rgb, a non-writable non-configurable property,
    // and a proxy cannot report the raw value for it (TypeError inside the render loop).
    mapInstancesByIds.value[mapId] = markRaw(
      new Map({
        container: mapId,
        style: loadMapStyle(mapStyle),
        maxZoom: MAX_ZOOM,
        minZoom: MIN_ZOOM,
        attributionControl: false
      })
    )

    const mapInstance = mapInstancesByIds.value[mapId]

    const onMapReady = async () => {
      setupControls(mapInstance)
      addDataLayer(mapInstance)
      if (initialFilters.length > 0) {
        applyFilters()
      }
      addVisibleOverlayLayers(mapInstance)
      initShapeDrawing(mapInstance)
      mapInstance.once("render", () => {
        const datatype = selectedDataType.value
        const geolevel = DataTypeToGeolevel[datatype]
        console.info(`cypress: map data ${selectedMapStyle.value} loaded`)
        console.info(
          `cypress: layer: ${getLayerId(datatype, geolevel)} and source: ${getSourceId(datatype, geolevel)} loaded.`
        )
      })
    }

    if (mapInstance.isStyleLoaded()) {
      onMapReady()
    } else {
      mapInstance.once("style.load", onMapReady)
    }

    mapInstance.on("moveend", () => {
      currentZoom.value = mapInstance.getZoom()
    })
    mapInstance.on("rotate", () => {
      currentBearing.value = mapInstance.getBearing()
    })
    mapInstance.once("load", () => {
      const center = mapInstance.getCenter()
      clickCoordinates.value = {
        lat: center.lat,
        lng: center.lng
      }
    })
  }

  const destroyMap = (mapId: string) => {
    const mapInstance = mapInstancesByIds.value[mapId]
    if (!mapInstance) return
    try {
      cleanupShapeDrawing()
    } finally {
      mapInstance.remove()
      delete mapInstancesByIds.value[mapId]
    }
  }

  return {
    mapInstancesByIds,
    initMap,
    destroyMap,
    selectedDataType,
    selectedMapStyle,
    changeMapStyle,
    changeDataType,
    refreshDatatype,
    getMapInstance,
    vulnerabilityMode,
    currentZoom,
    currentBearing,
    clickCoordinates,
    selectionMode,
    ...shapeSelectionApi,
    contextData: {
      data: contextData.data,
      error: contextData.error,
      setData: contextData.setData,
      setMultipleData: contextData.setMultipleData,
      removeData: contextData.removeData,
      retry: retryContextData,
      toggleContextData: contextData.toggleContextData
    },
    clearAllFilters,
    applyFilters,
    hasActiveFilters,
    isFiltered,
    filteredValues,
    toggleFilter,
    activeFiltersCount,
    toggleAndApplyFilter,
    resetFilters,
    visibleOverlayLayers,
    zoomInAtLeastTo,
    ...overlayLayersApi,
    use3D,
    toggle3D,
    showVegestrateHeight,
    toggleVegestrateHeight,
    ...dataLayerApi
  }
})
