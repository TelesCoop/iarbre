import { computed, markRaw, ref, watch } from "vue"
import { defineStore } from "pinia"
import { useDebounceFn } from "@vueuse/core"
import { useMapFilters } from "@/composables/useMapFilters"
import { Map, NavigationControl, type RasterDEMTileSource } from "maplibre-gl"
import {
  MAP_CONTROL_POSITION,
  MAX_ZOOM,
  MIN_ZOOM,
  DEFAULT_MAP_CENTER,
  DEFAULT_MAP_STYLE,
  MAX_SHAPE_AREA_M2
} from "@/utils/constants"
import { GeoLevel, DataType, MapStyle, SelectionMode, DataTypeToGeolevel } from "@/utils/enum"
import { loadMapStyle } from "@/utils/mapStyleOptions"
import { getFullBaseApiUrl } from "@/api"
import { getVegetationHeightAtPoint } from "@/services/vegetationService"
import { VulnerabilityMode as VulnerabilityModeType } from "@/utils/vulnerability"
import { PLANTABILITY_DETAIL_ZOOM, getScoreDistribution } from "@/utils/plantability"
import {
  BIOSPHERE_DETAIL_ZOOM,
  toCoarseFilters,
  toDetailFilters
} from "@/utils/biosphere_functional_integrity"
import {
  buildElevationColorRamp,
  normalizeHeightRanges,
  type HeightRange
} from "@/utils/vegetation"
import {
  DEFAULT_HOUR,
  HOURLY_RASTERS,
  buildTileUrl,
  type Hour,
  type HourlyRaster
} from "@/utils/hourlyRaster"
import { DEFAULT_PET_YEAR } from "@/utils/pet"
import { LocalStorageHandler } from "@/utils/LocalStorageHandler"
import {
  extractFeatureProperty,
  extractFeatureProperties,
  getLayerId,
  getSourceId
} from "@/utils/mapIds"
import {
  showSelectionWall3D,
  clearSelectionWall3D,
  showSelectionOutline2D,
  clearSelectionOutline2D,
  drawClickMarker,
  hasClickMarker,
  removeClickMarker
} from "@/utils/mapSelection"
import { getTerraDrawBeforeId, keepTerraDrawLayers } from "@/utils/mapTerraDraw"
import {
  buildDataLayer,
  buildDataSource,
  getExtrusionHeightExpression,
  type DataLayerOptions
} from "@/utils/mapDataLayer"
import { PANORAMAX_PICTURES_LAYER } from "@/utils/panoramax"
import { useContextData } from "@/composables/useContextData"
import { getBivariateCoordinates } from "@/utils/plantability_vulnerability"
import { addCenterControl, add3DControl } from "@/utils/mapControls"
import { useShapeDrawing } from "@/composables/useTerraDraw"
import { computePolygonAreaM2 } from "@/utils/geo"
import type { ZonePolygon } from "@/stores/zone"
import type { MapDisplayState } from "@/types/map"
import { hasRenderedFeatureAt } from "@/utils/mapInteractions"
import { useOverlayLayers } from "./useOverlayLayers"
import { PUBLIC_BUILDINGS_CLICKABLE_LAYERS } from "./overlays/publicBuildings"

const isHeightRange = (range: unknown): range is HeightRange => {
  if (typeof range !== "object" || range === null) return false
  const { min, max } = range as HeightRange
  return typeof min === "number" && (max === null || typeof max === "number")
}

const loadStoredHeightRanges = (): HeightRange[] => {
  const stored = LocalStorageHandler.getItem("vegestrateHeightRanges")
  return Array.isArray(stored) ? normalizeHeightRanges(stored.filter(isHeightRange)) : []
}

export const useMapStore = defineStore("map", () => {
  const mapInstancesByIds = ref<Record<string, Map>>({})
  const mapEventsListener = ref<Record<string, (e: any) => void>>({})
  const selectedDataType = ref<DataType>(DataType.PLANTABILITY)
  const selectedMapStyle = ref<MapStyle>(DEFAULT_MAP_STYLE)
  const vulnerabilityMode = ref<VulnerabilityModeType>(VulnerabilityModeType.DAY)
  const currentZoom = ref<number>(14)
  const currentBearing = ref<number>(0)
  const contextData = useContextData(selectedDataType)
  const selectionMode = ref<SelectionMode>(SelectionMode.POINT)
  const shapeEditing = ref<boolean>(false)
  const liveArea = ref<number | null>(null)
  const shapeDrawing = useShapeDrawing()
  const clickCoordinates = ref<{ lat: number; lng: number }>({
    lat: DEFAULT_MAP_CENTER.lat,
    lng: DEFAULT_MAP_CENTER.lng
  })
  const isCalculating = ref<boolean>(false)
  const controlsAdded = ref<Record<string, boolean>>({})

  const selectedLegendCell = ref<{ plantability: number; vulnerability: number } | null>(null)
  const use3D = ref<boolean>(false)
  const selectedFeatureInfo = ref<{
    datatype: DataType
    geometry: any
    properties: Record<string, any>
  } | null>(null)
  const showVegestrateHeight = ref<boolean>(false)
  const vegestrateHeightRanges = ref<HeightRange[]>(loadStoredHeightRanges())
  const vegetationHeightAtPoint = ref<number | null | undefined>(undefined)
  const rasterYear = ref<number>(DEFAULT_PET_YEAR)
  const rasterHour = ref<Hour>(DEFAULT_HOUR)
  const heightMapClickHandler = ref<((e: any) => void) | null>(null)
  const heightMapZoomHandler = ref<(() => void) | null>(null)

  const {
    visibleOverlayLayers,
    addVisibleOverlayLayers,
    removeOverlayLayers,
    restoreOverlays,
    zoomInAtLeastTo,
    ...overlayLayersApi
  } = useOverlayLayers({
    mapInstances: () => Object.values(mapInstancesByIds.value),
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

  const getGeoLevelFromDataType = () => {
    return DataTypeToGeolevel[selectedDataType.value!]
  }

  const navControl = ref(
    new NavigationControl({
      visualizePitch: true,
      visualizeRoll: false,
      showZoom: true,
      showCompass: true
    })
  )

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

  const centerControl = ref({
    onAdd: (map: Map) => addCenterControl(map),
    onRemove: () => {
      const controlElement = document.getElementsByClassName("maplibregl-ctrl-center-container")[0]
      if (controlElement) {
        controlElement.remove()
      }
    }
  })

  const control3D = ref({
    onAdd: () => add3DControl(use3D, toggle3D),
    onRemove: () => {
      const controlElement = document.getElementsByClassName("maplibregl-ctrl-3d-container")[0]
      if (controlElement) {
        controlElement.remove()
      }
    }
  })

  const getMapInstance = (mapId: string): Map => {
    return mapInstancesByIds.value[mapId]
  }

  const dataLayerOptions = (): DataLayerOptions => ({
    use3D: use3D.value,
    showVegestrateHeight: showVegestrateHeight.value,
    vegestrateHeightRanges: vegestrateHeightRanges.value,
    filteredValues: filteredValues.value,
    vulnerabilityMode: vulnerabilityMode.value,
    rasterHour: rasterHour.value,
    rasterYear: rasterYear.value
  })

  const applySelectionHighlight = (map: Map) => {
    clearSelectionWall3D(map)
    clearSelectionOutline2D(map)
    const selection = selectedFeatureInfo.value
    if (!selection) return
    if (use3D.value) {
      const heightExpression = getExtrusionHeightExpression(
        selection.datatype,
        vulnerabilityMode.value
      )
      showSelectionWall3D(map, selection.geometry, selection.properties, heightExpression)
    } else {
      showSelectionOutline2D(map, selection.geometry)
    }
  }

  const applyTileSelection = (
    map: Map,
    datatype: DataType,
    geolevel: GeoLevel,
    features: any[],
    lngLat: { lng: number; lat: number }
  ) => {
    const featureId = extractFeatureProperty(features, datatype, geolevel, "id")
    const score = extractFeatureProperty(features, datatype, geolevel, "indice")
    const sourceValues =
      getScoreDistribution(extractFeatureProperties(features, datatype, geolevel)) ??
      extractFeatureProperty(features, datatype, geolevel, "source_values")
    const vulnScoreDay =
      geolevel === GeoLevel.TILE && datatype === DataType.PLANTABILITY_VULNERABILITY
        ? extractFeatureProperty(features, datatype, geolevel, "vulnerability_indice_day")
        : undefined
    const vulnScoreNight =
      geolevel === GeoLevel.TILE && datatype === DataType.PLANTABILITY_VULNERABILITY
        ? extractFeatureProperty(features, datatype, geolevel, "vulnerability_indice_night")
        : undefined
    if (datatype === DataType.BIOSPHERE_FUNCTIONAL_INTEGRITY) {
      drawClickMarker(map, lngLat.lat, lngLat.lng, "square")
      selectedFeatureInfo.value = null
      applySelectionHighlight(map)
    } else {
      selectedFeatureInfo.value = {
        datatype,
        geometry: features[0].geometry,
        properties: features[0].properties ?? {}
      }
      applySelectionHighlight(map)
    }
    // Highlight cell in the legend that correspond to clicked tile
    if (geolevel === GeoLevel.TILE && datatype === DataType.PLANTABILITY_VULNERABILITY) {
      const properties = features[0].properties
      if (
        properties &&
        properties.indice !== undefined &&
        properties.vulnerability_indice_day !== undefined
      ) {
        selectedLegendCell.value = getBivariateCoordinates(
          properties.indice,
          properties.vulnerability_indice_day
        )
      }
    } else {
      selectedLegendCell.value = null
    }

    clickCoordinates.value = { lat: lngLat.lat, lng: lngLat.lng }

    // Conditionally load context data based on geolevel, datatype, and zoom
    if (
      geolevel === GeoLevel.TILE &&
      datatype === DataType.PLANTABILITY &&
      map.getZoom() < PLANTABILITY_DETAIL_ZOOM
    ) {
      contextData.setData(featureId, score, sourceValues)
    } else if (geolevel === GeoLevel.TILE && datatype === DataType.PLANTABILITY_VULNERABILITY) {
      contextData.setData(featureId, score, sourceValues, vulnScoreDay, vulnScoreNight)
    } else if (datatype === DataType.BIOSPHERE_FUNCTIONAL_INTEGRITY) {
      contextData.setData(featureId, score, undefined, undefined, undefined, lngLat.lat, lngLat.lng)
    } else {
      contextData.setData(featureId)
    }
  }

  const setupClickEventOnTile = (map: Map, datatype: DataType, geolevel: GeoLevel) => {
    if (heightMapClickHandler.value) {
      map.off("click", heightMapClickHandler.value)
      heightMapClickHandler.value = null
    }
    if (heightMapZoomHandler.value) {
      map.off("zoom", heightMapZoomHandler.value)
      heightMapZoomHandler.value = null
    }
    if (datatype === DataType.VEGESTRATE && showVegestrateHeight.value) {
      const handler = async (e: any) => {
        if (selectionMode.value !== SelectionMode.POINT) return
        clickCoordinates.value = { lat: e.lngLat.lat, lng: e.lngLat.lng }
        drawClickMarker(map, e.lngLat.lat, e.lngLat.lng, "cross", false)
        vegetationHeightAtPoint.value = await getVegetationHeightAtPoint(e.lngLat.lat, e.lngLat.lng)
      }
      map.on("click", handler)
      heightMapClickHandler.value = handler

      const zoomHandler = () => {
        if (!hasClickMarker(map)) return
        const { lat, lng } = clickCoordinates.value
        drawClickMarker(map, lat, lng, "cross", false)
      }
      map.on("zoom", zoomHandler)
      heightMapZoomHandler.value = zoomHandler
      return
    }
    const layerId = getLayerId(datatype, geolevel)
    if (mapEventsListener.value[layerId]) {
      map.off("click", layerId, mapEventsListener.value[layerId])
    }
    const clickHandler = (e: any) => {
      // If we are in POINT mode (simple click), handle click normally
      // Other modes are handled automatically by Terra Draw
      if (selectionMode.value !== SelectionMode.POINT) {
        return
      }
      if (
        hasRenderedFeatureAt(map, e.point, [
          PANORAMAX_PICTURES_LAYER,
          ...PUBLIC_BUILDINGS_CLICKABLE_LAYERS
        ])
      ) {
        return
      }
      applyTileSelection(map, datatype, geolevel, e.features!, {
        lng: e.lngLat.lng,
        lat: e.lngLat.lat
      })
    }
    map.on("click", layerId, clickHandler)
    mapEventsListener.value[layerId] = clickHandler
  }

  /**
   * Re-query the tile under the currently selected coordinates and recompute the
   * context data for the current zoom (land-use detail when zoomed in, score
   * distribution when zoomed out). Called after a programmatic zoom.
   */
  const recalculateAtSelection = () => {
    const map = mapInstancesByIds.value["default"]
    if (!map || !contextData.data.value) return
    const datatype = selectedDataType.value
    if (!datatype) return
    const geolevel = getGeoLevelFromDataType()
    const layerId = getLayerId(datatype, geolevel)
    if (!map.getLayer(layerId)) return
    const { lng, lat } = clickCoordinates.value
    const features = map.queryRenderedFeatures(map.project([lng, lat]), { layers: [layerId] })
    if (features.length) {
      applyTileSelection(map, datatype, geolevel, features, { lng, lat })
    }
  }

  const setupTile = (
    map: Map,
    datatype: DataType,
    geolevel: GeoLevel,
    beforeId: string | undefined
  ) => {
    const layerId = getLayerId(datatype, geolevel)
    if (!map.getLayer(layerId)) {
      map.addLayer(
        buildDataLayer(
          datatype,
          geolevel,
          layerId,
          getSourceId(datatype, geolevel),
          dataLayerOptions()
        ),
        beforeId
      )
    }

    setupClickEventOnTile(map, datatype, geolevel)
  }

  const setupSource = (map: Map, datatype: DataType, geolevel: GeoLevel) => {
    map.addSource(
      getSourceId(datatype, geolevel),
      buildDataSource(datatype, geolevel, dataLayerOptions())
    )
  }

  const getMapId = (map: Map): string => {
    return Object.keys(mapInstancesByIds.value).find((key) => mapInstancesByIds.value[key] === map)!
  }

  const removeControls = (map: Map) => {
    const mapId = getMapId(map)
    if (!controlsAdded.value[mapId]) return

    try {
      map.removeControl(navControl.value)
      map.removeControl(centerControl.value)
      map.removeControl(control3D.value)
      controlsAdded.value[mapId] = false
    } catch {
      // Control may not be added yet
    }
  }

  const setupControls = (map: Map) => {
    const mapId = getMapId(map)
    if (!controlsAdded.value[mapId]) {
      map.addControl(control3D.value, MAP_CONTROL_POSITION)
      map.addControl(navControl.value, MAP_CONTROL_POSITION)
      map.addControl(centerControl.value, MAP_CONTROL_POSITION)
      controlsAdded.value[mapId] = true
    }
  }

  const changeDataType = (datatype: DataType) => {
    const previousDataType = selectedDataType.value!
    const previousGeoLevel = getGeoLevelFromDataType()
    if (datatype !== DataType.VEGESTRATE) showVegestrateHeight.value = false
    selectedDataType.value = datatype
    clearAllFilters()
    contextData.removeData()
    vegetationHeightAtPoint.value = undefined
    selectedLegendCell.value = null
    selectedFeatureInfo.value = null

    // Update all map instances with the new layer
    Object.keys(mapInstancesByIds.value).forEach((mapId) => {
      const mapInstance = mapInstancesByIds.value[mapId]
      // Clear overlay layers before removing sources
      removeOverlayLayers(mapInstance)
      removeClickMarker(mapInstance)
      clearSelectionWall3D(mapInstance)
      clearSelectionOutline2D(mapInstance)
      // remove existing layers and sources
      if (previousDataType !== null) {
        const layerId = getLayerId(previousDataType, previousGeoLevel)
        if (mapInstance.getLayer(layerId)) {
          mapInstance.removeLayer(layerId)
        }
        const sourceId = getSourceId(previousDataType, previousGeoLevel)
        if (mapInstance.getSource(sourceId)) {
          mapInstance.removeSource(sourceId)
        }
      }
      removeControls(mapInstance)
      initTiles(mapInstance)
      addVisibleOverlayLayers(mapInstance)
      setupControls(mapInstance)
      // MapComponent is listening to moveend event
      mapInstance.fire("moveend")
    })

    // If a geometry is drawn, automatically recalculate with the new data type
    const features = shapeDrawing.getSelectedFeatures()
    if (features.length > 0 && selectionMode.value !== SelectionMode.POINT) {
      finishShapeSelection()
    }
  }

  const refreshDatatype = () => {
    changeDataType(selectedDataType.value)
  }

  const toggleVegestrateHeight = () => {
    showVegestrateHeight.value = !showVegestrateHeight.value
    refreshDatatype()
  }

  const hourlyRasterTileUrl = (hourlyRaster: HourlyRaster) =>
    buildTileUrl(getFullBaseApiUrl(), hourlyRaster, rasterHour.value, rasterYear.value)

  const applyHourlyRasterTilesOnceLoaded = (mapInstance: Map) => {
    const datatype = selectedDataType.value
    const hourlyRaster = HOURLY_RASTERS[datatype]
    if (!hourlyRaster) return
    const sourceId = getSourceId(datatype, DataTypeToGeolevel[datatype])
    const source = mapInstance.getSource<RasterDEMTileSource>(sourceId)
    const tileUrl = hourlyRasterTileUrl(hourlyRaster)
    if (!source || source.tiles[0] === tileUrl) return
    if (!mapInstance.isSourceLoaded(sourceId)) {
      mapInstance.once("idle", () => applyHourlyRasterTilesOnceLoaded(mapInstance))
      return
    }
    source.setTiles([tileUrl])
  }
  const refreshHourlyRasterTiles = () => {
    Object.values(mapInstancesByIds.value).forEach(applyHourlyRasterTilesOnceLoaded)
  }

  const setRasterYear = (year: number) => {
    rasterYear.value = year
    refreshHourlyRasterTiles()
  }

  const setRasterHour = (hour: Hour) => {
    rasterHour.value = hour
    refreshHourlyRasterTiles()
  }

  const setVegestrateHeightRanges = (ranges: HeightRange[]) => {
    if (!showVegestrateHeight.value) return
    const normalized = normalizeHeightRanges(ranges)
    vegestrateHeightRanges.value = normalized
    LocalStorageHandler.setItem("vegestrateHeightRanges", normalized)
    const ramp = buildElevationColorRamp(normalized)
    const layerId = getLayerId(DataType.VEGESTRATE, getGeoLevelFromDataType())
    Object.values(mapInstancesByIds.value).forEach((mapInstance) => {
      if (mapInstance.getLayer(layerId)) {
        mapInstance.setPaintProperty(layerId, "color-relief-color", ramp)
      }
    })
  }

  const refreshLayers = () => {
    const currentDataType = selectedDataType.value
    const currentGeoLevel = getGeoLevelFromDataType()
    Object.keys(mapInstancesByIds.value).forEach((mapId) => {
      const mapInstance = mapInstancesByIds.value[mapId]
      const layerId = getLayerId(currentDataType, currentGeoLevel)
      const layersOrder = mapInstance.getLayersOrder()
      const layerIndex = layersOrder.indexOf(layerId)
      // Not added yet: the pending map initialisation creates it in the current mode.
      if (layerIndex === -1) return

      // Re-add the layer at the same depth so overlays (QPV, cadastre…) stay above it
      mapInstance.removeLayer(layerId)
      setupTile(mapInstance, currentDataType, currentGeoLevel, layersOrder[layerIndex + 1])
    })
  }

  const changeMapStyle = (mapstyle: MapStyle) => {
    selectedMapStyle.value = mapstyle
    Object.keys(mapInstancesByIds.value).forEach((mapId) => {
      const mapInstance = mapInstancesByIds.value[mapId]
      removeControls(mapInstance)
      // Clear overlay layers before style change
      removeOverlayLayers(mapInstance)
      const newStyle = loadMapStyle(mapstyle)

      if (newStyle) {
        const onStyleReady = () => {
          initTiles(mapInstance)
          setupControls(mapInstance)
          addVisibleOverlayLayers(mapInstance)
          mapInstance.fire("moveend")
        }

        mapInstance.setStyle(newStyle, { transformStyle: keepTerraDrawLayers })
        onStyleReady()
      }
    })
  }

  const initTiles = (mapInstance: Map) => {
    const currentGeoLevel = getGeoLevelFromDataType()
    setupSource(mapInstance, selectedDataType.value!, currentGeoLevel)
    setupTile(
      mapInstance,
      selectedDataType.value!,
      currentGeoLevel,
      getTerraDrawBeforeId(mapInstance)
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
    controlsAdded.value[mapId] = false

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
      initTiles(mapInstance)
      if (initialFilters.length > 0) {
        applyFilters(mapInstancesByIds, selectedDataType, vulnerabilityMode)
      }
      addVisibleOverlayLayers(mapInstance)
      shapeDrawing.initDraw(mapInstance)
      shapeDrawing.onShapeFinished(() => {
        markShapeFinished()
        recomputeLiveArea()
        requestScoreIfWithinLimit()
      })
      shapeDrawing.onShapeChanged(() => {
        recomputeLiveArea()
        if (shapeEditing.value) {
          requestScoreIfWithinLimit()
        }
      })
      // Idempotent registration (mirrors setupClickEventOnTile): remove any prior
      // listener before re-adding so re-initialisation never stacks handlers.
      mapInstance.off("click", handleEditingMapClick)
      mapInstance.on("click", handleEditingMapClick)
      mapInstance.once("render", () => {
        console.info(`cypress: map data ${selectedMapStyle.value!} loaded`)
        console.info(
          `cypress: layer: ${getLayerId(selectedDataType.value!, getGeoLevelFromDataType())} and source: ${getSourceId(selectedDataType.value!, getGeoLevelFromDataType())} loaded.`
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
      shapeDrawing.cleanup()
    } finally {
      mapInstance.remove()
      delete mapInstancesByIds.value[mapId]
      delete controlsAdded.value[mapId]
    }
  }

  const changeSelectionMode = (mode: SelectionMode) => {
    selectionMode.value = mode

    contextData.removeData()

    shapeDrawing.setMode(mode)

    if (mode === SelectionMode.POINT) {
      shapeDrawing.stopDrawing()
    }
  }

  const MIN_LOADING_DURATION_MS = 500

  const performCalculation = async () => {
    isCalculating.value = true
    contextData.error.value = false
    const loadingStartTime = Date.now()

    try {
      const scores = await shapeDrawing.getScoresInShape(selectedDataType.value!)

      if (scores) {
        contextData.data.value = scores
      }
    } catch (e) {
      console.error("Error retrieving scores in shape:", e)
      contextData.data.value = null
      contextData.error.value = true
    } finally {
      const loadingDuration = Date.now() - loadingStartTime
      if (loadingDuration < MIN_LOADING_DURATION_MS) {
        await new Promise((resolve) =>
          setTimeout(resolve, MIN_LOADING_DURATION_MS - loadingDuration)
        )
      }
      isCalculating.value = false
    }
  }

  const finishShapeSelection = useDebounceFn(performCalculation, 500, { maxWait: 1000 })

  const isShapeMode = computed(() => selectionMode.value !== SelectionMode.POINT)

  const hasShapeContextData = computed(
    () =>
      isShapeMode.value &&
      !isCalculating.value &&
      !contextData.error.value &&
      contextData.data.value != null
  )

  const getDrawnPolygon = (): ZonePolygon | null => {
    const ring = shapeDrawing.getCurrentShapeCoordinates()
    if (!ring || ring.length < 3) return null
    return { type: "Polygon", coordinates: [ring as [number, number][]] }
  }

  const retryContextData = () => {
    if (isShapeMode.value) {
      performCalculation()
    } else {
      contextData.retry()
    }
  }

  const drawingState = computed<"point" | "drawing" | "editing">(() => {
    if (selectionMode.value === SelectionMode.POINT) return "point"
    return shapeEditing.value ? "editing" : "drawing"
  })

  const recomputeLiveArea = () => {
    const ring = shapeDrawing.getCurrentShapeCoordinates()
    liveArea.value = ring ? computePolygonAreaM2(ring) : null
  }

  const isAreaTooLarge = computed(
    () => liveArea.value !== null && liveArea.value > MAX_SHAPE_AREA_M2
  )

  const requestScoreIfWithinLimit = () => {
    if (isAreaTooLarge.value) {
      contextData.removeData()
    } else {
      finishShapeSelection()
    }
  }

  const resetToDrawingState = (mode: SelectionMode) => {
    shapeEditing.value = false
    liveArea.value = null
    changeSelectionMode(mode)
  }

  const enterShapeMode = (mode: SelectionMode) => resetToDrawingState(mode)

  const startNewShape = (mode: SelectionMode) => resetToDrawingState(mode)

  const markShapeFinished = () => {
    shapeEditing.value = true
  }

  const REDRAW_MARGIN_PX = 24

  const handleEditingMapClick = (e: { point: { x: number; y: number } }) => {
    if (drawingState.value !== "editing") return
    const map = mapInstancesByIds.value["default"]
    const ring = shapeDrawing.getCurrentShapeCoordinates()
    if (!map || !ring) return

    if (hasRenderedFeatureAt(map, [e.point.x, e.point.y], [PANORAMAX_PICTURES_LAYER])) return

    const screen = ring.map((coord) => map.project(coord as [number, number]))
    const xs = screen.map((p) => p.x)
    const ys = screen.map((p) => p.y)
    const outside =
      e.point.x < Math.min(...xs) - REDRAW_MARGIN_PX ||
      e.point.x > Math.max(...xs) + REDRAW_MARGIN_PX ||
      e.point.y < Math.min(...ys) - REDRAW_MARGIN_PX ||
      e.point.y > Math.max(...ys) + REDRAW_MARGIN_PX

    if (outside) startNewShape(selectionMode.value)
  }

  const exitShapeMode = () => {
    shapeEditing.value = false
    liveArea.value = null
    shapeDrawing.clearDrawing()
    changeSelectionMode(SelectionMode.POINT)
  }

  const reapplySelectionHighlight = () => {
    Object.keys(mapInstancesByIds.value).forEach((mapId) => {
      applySelectionHighlight(mapInstancesByIds.value[mapId])
    })
  }

  const toggle3D = () => {
    use3D.value = !use3D.value
    Object.keys(mapInstancesByIds.value).forEach((mapId) => {
      const mapInstance = mapInstancesByIds.value[mapId]
      if (use3D.value) {
        mapInstance.easeTo({ pitch: 45, duration: 500 })
      } else {
        mapInstance.easeTo({ pitch: 0, duration: 500 })
      }
    })
    refreshLayers()
    reapplySelectionHighlight()
  }

  const zoomTo = (targetZoom: number) => {
    const mapInstance = mapInstancesByIds.value["default"]
    if (!mapInstance) return
    mapInstance.easeTo({
      center: [clickCoordinates.value.lng, clickCoordinates.value.lat],
      zoom: targetZoom,
      duration: 600
    })
    mapInstance.once("idle", recalculateAtSelection)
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
    selectedLegendCell,
    selectionMode,
    isShapeMode,
    hasShapeContextData,
    getDrawnPolygon,
    shapeEditing,
    liveArea,
    isAreaTooLarge,
    drawingState,
    enterShapeMode,
    startNewShape,
    markShapeFinished,
    handleEditingMapClick,
    exitShapeMode,
    changeSelectionMode,
    finishShapeSelection,
    isCalculating,
    shapeDrawing: {
      isDrawing: shapeDrawing.isDrawing,
      drawingPoints: shapeDrawing.drawingPoints,
      currentMode: shapeDrawing.currentMode,
      setMode: shapeDrawing.setMode,
      clearDrawing: shapeDrawing.clearDrawing,
      getSelectedFeatures: shapeDrawing.getSelectedFeatures,
      onShapeFinished: shapeDrawing.onShapeFinished,
      onShapeChanged: shapeDrawing.onShapeChanged,
      getCurrentShapeCoordinates: shapeDrawing.getCurrentShapeCoordinates,
      finishCurrentPolygon: shapeDrawing.finishCurrentPolygon
    },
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
    zoomTo,
    showVegestrateHeight,
    toggleVegestrateHeight,
    vegestrateHeightRanges,
    setVegestrateHeightRanges,
    vegetationHeightAtPoint,
    rasterYear,
    rasterHour,
    setRasterYear,
    setRasterHour
  }
})
