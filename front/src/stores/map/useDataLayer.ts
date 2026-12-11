import { ref, type Ref } from "vue"
import type { Map, MapGeoJSONFeature, RasterDEMTileSource } from "maplibre-gl"
import { getFullBaseApiUrl } from "@/api"
import { DEFAULT_MAP_CENTER } from "@/utils/constants"
import { DataType, DataTypeToGeolevel, GeoLevel, SelectionMode } from "@/utils/enum"
import { getVegetationHeightAtPoint } from "@/services/vegetationService"
import type { VulnerabilityMode } from "@/utils/vulnerability"
import { PLANTABILITY_DETAIL_ZOOM, getScoreDistribution } from "@/utils/plantability"
import { getBivariateCoordinates } from "@/utils/plantability_vulnerability"
import {
  buildElevationColorRamp,
  normalizeHeightRanges,
  type HeightRange
} from "@/utils/vegetation"
import { DEFAULT_HOUR, HOURLY_RASTERS, buildTileUrl, type Hour } from "@/utils/hourlyRaster"
import { DEFAULT_PET_YEAR } from "@/utils/pet"
import { LocalStorageHandler } from "@/utils/LocalStorageHandler"
import {
  extractFeatureProperties,
  extractFeatureProperty,
  getLayerId,
  getSourceId
} from "@/utils/mapIds"
import {
  clearSelectionOutline2D,
  clearSelectionWall3D,
  drawClickMarker,
  hasClickMarker,
  removeClickMarker,
  showSelectionOutline2D,
  showSelectionWall3D
} from "@/utils/mapSelection"
import { getTerraDrawBeforeId } from "@/utils/mapTerraDraw"
import {
  buildDataLayer,
  buildDataSource,
  getExtrusionHeightExpression,
  type DataLayerOptions
} from "@/utils/mapDataLayer"
import { hasRenderedFeatureAt } from "@/utils/mapInteractions"
import { PANORAMAX_PICTURES_LAYER } from "@/utils/panoramax"
import type { useContextData } from "@/composables/useContextData"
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

interface DataLayerContext {
  mapInstances: () => Map[]
  getMainMap: () => Map | undefined
  selectedDataType: Ref<DataType>
  vulnerabilityMode: Ref<VulnerabilityMode>
  filteredValues: Ref<(number | string)[]>
  selectionMode: Ref<SelectionMode>
  contextData: ReturnType<typeof useContextData>
}

/**
 * The layer of the selected data type: its source and style (2D, 3D, rasters), the tile
 * clicked on it with its highlight and context data, and the vegetation height mode.
 */
export const useDataLayer = ({
  mapInstances,
  getMainMap,
  selectedDataType,
  vulnerabilityMode,
  filteredValues,
  selectionMode,
  contextData
}: DataLayerContext) => {
  const clickCoordinates = ref<{ lat: number; lng: number }>({
    lat: DEFAULT_MAP_CENTER.lat,
    lng: DEFAULT_MAP_CENTER.lng
  })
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

  const tileClickHandlers: Record<string, (e: any) => void> = {}
  let heightMapClickHandler: ((e: any) => void) | null = null
  let heightMapZoomHandler: (() => void) | null = null

  const currentGeoLevel = () => DataTypeToGeolevel[selectedDataType.value]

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
    features: MapGeoJSONFeature[],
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
    if (heightMapClickHandler) {
      map.off("click", heightMapClickHandler)
      heightMapClickHandler = null
    }
    if (heightMapZoomHandler) {
      map.off("zoom", heightMapZoomHandler)
      heightMapZoomHandler = null
    }
    if (datatype === DataType.VEGESTRATE && showVegestrateHeight.value) {
      heightMapClickHandler = async (e: any) => {
        if (selectionMode.value !== SelectionMode.POINT) return
        clickCoordinates.value = { lat: e.lngLat.lat, lng: e.lngLat.lng }
        drawClickMarker(map, e.lngLat.lat, e.lngLat.lng, "cross", false)
        vegetationHeightAtPoint.value = await getVegetationHeightAtPoint(e.lngLat.lat, e.lngLat.lng)
      }
      map.on("click", heightMapClickHandler)

      heightMapZoomHandler = () => {
        if (!hasClickMarker(map)) return
        const { lat, lng } = clickCoordinates.value
        drawClickMarker(map, lat, lng, "cross", false)
      }
      map.on("zoom", heightMapZoomHandler)
      return
    }
    const layerId = getLayerId(datatype, geolevel)
    if (tileClickHandlers[layerId]) {
      map.off("click", layerId, tileClickHandlers[layerId])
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
    tileClickHandlers[layerId] = clickHandler
  }

  /**
   * Re-query the tile under the currently selected coordinates and recompute the
   * context data for the current zoom (land-use detail when zoomed in, score
   * distribution when zoomed out). Called after a programmatic zoom.
   */
  const recalculateAtSelection = () => {
    const map = getMainMap()
    if (!map || !contextData.data.value) return
    const datatype = selectedDataType.value
    if (!datatype) return
    const geolevel = currentGeoLevel()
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

  /** Add the source and layer of the selected data type, below the Terra Draw layers. */
  const addDataLayer = (map: Map) => {
    const datatype = selectedDataType.value
    const geolevel = currentGeoLevel()
    map.addSource(
      getSourceId(datatype, geolevel),
      buildDataSource(datatype, geolevel, dataLayerOptions())
    )
    setupTile(map, datatype, geolevel, getTerraDrawBeforeId(map))
  }

  /** Remove the layer and source of a data type, with the click marker and the selection highlight. */
  const removeDataLayer = (map: Map, datatype: DataType) => {
    removeClickMarker(map)
    clearSelectionWall3D(map)
    clearSelectionOutline2D(map)
    const geolevel = DataTypeToGeolevel[datatype]
    const layerId = getLayerId(datatype, geolevel)
    if (map.getLayer(layerId)) {
      map.removeLayer(layerId)
    }
    const sourceId = getSourceId(datatype, geolevel)
    if (map.getSource(sourceId)) {
      map.removeSource(sourceId)
    }
  }

  const resetDataSelection = () => {
    vegetationHeightAtPoint.value = undefined
    selectedLegendCell.value = null
    selectedFeatureInfo.value = null
  }

  const refreshLayers = () => {
    const datatype = selectedDataType.value
    const geolevel = currentGeoLevel()
    const layerId = getLayerId(datatype, geolevel)
    mapInstances().forEach((map) => {
      const layersOrder = map.getLayersOrder()
      const layerIndex = layersOrder.indexOf(layerId)
      // Not added yet: the pending map initialisation creates it in the current mode.
      if (layerIndex === -1) return

      // Re-add the layer at the same depth so overlays (QPV, cadastre…) stay above it
      map.removeLayer(layerId)
      setupTile(map, datatype, geolevel, layersOrder[layerIndex + 1])
    })
  }

  const toggle3D = () => {
    use3D.value = !use3D.value
    mapInstances().forEach((map) => {
      map.easeTo({ pitch: use3D.value ? 45 : 0, duration: 500 })
    })
    refreshLayers()
    mapInstances().forEach(applySelectionHighlight)
  }

  const zoomTo = (targetZoom: number) => {
    const map = getMainMap()
    if (!map) return
    map.easeTo({
      center: [clickCoordinates.value.lng, clickCoordinates.value.lat],
      zoom: targetZoom,
      duration: 600
    })
    map.once("idle", recalculateAtSelection)
  }

  const applyHourlyRasterTilesOnceLoaded = (map: Map) => {
    const datatype = selectedDataType.value
    const hourlyRaster = HOURLY_RASTERS[datatype]
    if (!hourlyRaster) return
    const sourceId = getSourceId(datatype, DataTypeToGeolevel[datatype])
    const source = map.getSource<RasterDEMTileSource>(sourceId)
    const tileUrl = buildTileUrl(
      getFullBaseApiUrl(),
      hourlyRaster,
      rasterHour.value,
      rasterYear.value
    )
    if (!source || source.tiles[0] === tileUrl) return
    if (!map.isSourceLoaded(sourceId)) {
      map.once("idle", () => applyHourlyRasterTilesOnceLoaded(map))
      return
    }
    source.setTiles([tileUrl])
  }

  const refreshHourlyRasterTiles = () => {
    mapInstances().forEach(applyHourlyRasterTilesOnceLoaded)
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
    const layerId = getLayerId(DataType.VEGESTRATE, currentGeoLevel())
    mapInstances().forEach((map) => {
      if (map.getLayer(layerId)) {
        map.setPaintProperty(layerId, "color-relief-color", ramp)
      }
    })
  }

  return {
    addDataLayer,
    removeDataLayer,
    resetDataSelection,
    clickCoordinates,
    selectedLegendCell,
    use3D,
    toggle3D,
    zoomTo,
    showVegestrateHeight,
    vegestrateHeightRanges,
    setVegestrateHeightRanges,
    vegetationHeightAtPoint,
    rasterYear,
    rasterHour,
    setRasterYear,
    setRasterHour
  }
}
