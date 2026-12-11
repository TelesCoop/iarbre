import { markRaw, ref, watch } from "vue"
import { defineStore } from "pinia"
import { Map } from "maplibre-gl"
import { useMapFilters } from "@/composables/useMapFilters"
import { useContextData } from "@/composables/useContextData"
import { MAX_ZOOM, MIN_ZOOM, DEFAULT_MAP_STYLE } from "@/utils/constants"
import { DataType, MapStyle, DataTypeToGeolevel } from "@/utils/enum"
import { loadMapStyle } from "@/utils/mapStyleOptions"
import { VulnerabilityMode as VulnerabilityModeType } from "@/utils/vulnerability"
import {
  BIOSPHERE_DETAIL_ZOOM,
  toCoarseFilters,
  toDetailFilters
} from "@/utils/biosphere_functional_integrity"
import { getLayerId, getSourceId } from "@/utils/mapIds"
import { keepTerraDrawLayers } from "@/utils/mapTerraDraw"
import type { MapDisplayState } from "@/types/map"
import { useOverlayLayers } from "./useOverlayLayers"
import { useShapeSelection } from "./useShapeSelection"
import { useDataLayer } from "./useDataLayer"
import { useMapControls } from "./useMapControls"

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
  } = useOverlayLayers({
    mapInstances,
    selectionMode
  })

  const {
    clearAllFilters,
    setFilteredValues,
    applyFilters,
    hasActiveFilters,
    isFiltered,
    filteredValues,
    toggleFilter,
    activeFiltersCount
  } = useMapFilters()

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

  const { setupControls, removeControls } = useMapControls(use3D, toggle3D)

  const toggleAndApplyFilter = (value: number | string) => {
    toggleFilter(value)
    applyFilters(mapInstancesByIds, selectedDataType, vulnerabilityMode)
  }

  const resetFilters = () => {
    clearAllFilters()
    applyFilters(mapInstancesByIds, selectedDataType, vulnerabilityMode)
  }

  watch(
    () => currentZoom.value >= BIOSPHERE_DETAIL_ZOOM,
    (isDetail) => {
      if (selectedDataType.value !== DataType.BIOSPHERE_FUNCTIONAL_INTEGRITY) return
      setFilteredValues(
        isDetail ? toDetailFilters(filteredValues.value) : toCoarseFilters(filteredValues.value)
      )
      applyFilters(mapInstancesByIds, selectedDataType, vulnerabilityMode)
    }
  )

  const getMapInstance = (mapId: string): Map => {
    return mapInstancesByIds.value[mapId]
  }

  const changeDataType = (datatype: DataType) => {
    const previousDataType = selectedDataType.value
    if (datatype !== DataType.VEGESTRATE) showVegestrateHeight.value = false
    selectedDataType.value = datatype
    clearAllFilters()
    contextData.removeData()
    resetDataSelection()

    mapInstances().forEach((mapInstance) => {
      // Clear overlay layers before removing sources
      removeOverlayLayers(mapInstance)
      removeDataLayer(mapInstance, previousDataType)
      removeControls(mapInstance)
      addDataLayer(mapInstance)
      addVisibleOverlayLayers(mapInstance)
      setupControls(mapInstance)
      // MapComponent is listening to moveend event
      mapInstance.fire("moveend")
    })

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
    mapInstances().forEach((mapInstance) => {
      removeControls(mapInstance)
      // Clear overlay layers before style change
      removeOverlayLayers(mapInstance)
      mapInstance.setStyle(loadMapStyle(mapstyle), { transformStyle: keepTerraDrawLayers })
      addDataLayer(mapInstance)
      setupControls(mapInstance)
      addVisibleOverlayLayers(mapInstance)
      mapInstance.fire("moveend")
    })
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
        applyFilters(mapInstancesByIds, selectedDataType, vulnerabilityMode)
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
