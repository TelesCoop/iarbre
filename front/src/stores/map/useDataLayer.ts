import { ref, type Ref } from "vue"
import type { Map, MapGeoJSONFeature, Marker, RasterDEMTileSource } from "maplibre-gl"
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
import { DEFAULT_HOUR, HOURLY_RASTERS, type Hour } from "@/utils/hourlyRaster"
import { DEFAULT_PET_YEAR } from "@/utils/pet"
import { LocalStorageHandler } from "@/utils/LocalStorageHandler"
import {
  PUBLIC_BUILDINGS_FILL_LAYER,
  PUBLIC_BUILDINGS_POINT_LAYER,
  extractFeatureProperty,
  getLayerId,
  getSourceId,
  removeLayersAndSources
} from "@/utils/mapIds"
import {
  clearSelectionHighlight,
  drawClickMarker,
  highlightSelection,
  removeClickMarker
} from "@/utils/mapSelection"
import { createPointPin } from "@/utils/pointPin"
import { isPlantability2026 } from "@/utils/plantability2026"
import { getTerraDrawBeforeId } from "@/utils/mapTerraDraw"
import {
  buildDataLayer,
  buildDataSource,
  getExtrusionHeightExpression,
  hourlyRasterTileUrl,
  type DataLayerOptions
} from "@/utils/mapDataLayer"
import { hasRenderedFeatureAt } from "@/utils/mapInteractions"
import { PANORAMAX_PICTURES_LAYER } from "@/utils/panoramax"
import type { useContextData } from "@/composables/useContextData"

const isHeightRange = (range: unknown): range is HeightRange => {
  if (typeof range !== "object" || range === null) return false
  const { min, max } = range as HeightRange
  return typeof min === "number" && (max === null || typeof max === "number")
}

const loadStoredHeightRanges = (): HeightRange[] => {
  const stored = LocalStorageHandler.getItem("vegestrateHeightRanges")
  return Array.isArray(stored) ? normalizeHeightRanges(stored.filter(isHeightRange)) : []
}

/** Overlay layers whose clicks take precedence over the data layer. */
const CLICK_PRIORITY_LAYERS = [
  PANORAMAX_PICTURES_LAYER,
  PUBLIC_BUILDINGS_FILL_LAYER,
  PUBLIC_BUILDINGS_POINT_LAYER
]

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
  let pointClickHandler: ((e: any) => void) | null = null
  const pointPins = new WeakMap<Map, Marker>()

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
    const selection = selectedFeatureInfo.value
    const extrusionHeight =
      use3D.value && selection
        ? getExtrusionHeightExpression(selection.datatype, vulnerabilityMode.value)
        : undefined
    highlightSelection(map, selection, extrusionHeight)
  }

  const applyTileSelection = (
    map: Map,
    datatype: DataType,
    geolevel: GeoLevel,
    features: MapGeoJSONFeature[],
    lngLat: { lng: number; lat: number }
  ) => {
    const property = (name?: string) => extractFeatureProperty(features, datatype, geolevel, name)
    const isBivariateTile =
      geolevel === GeoLevel.TILE && datatype === DataType.PLANTABILITY_VULNERABILITY
    const isBiosphere = datatype === DataType.BIOSPHERE_FUNCTIONAL_INTEGRITY
    const featureId = property("id")
    const score = property("indice")
    const sourceValues = getScoreDistribution(property()) ?? property("source_values")

    if (isBiosphere) drawClickMarker(map, lngLat.lat, lngLat.lng, "square")
    selectedFeatureInfo.value = isBiosphere
      ? null
      : { datatype, geometry: features[0].geometry, properties: features[0].properties ?? {} }
    applySelectionHighlight(map)

    // Highlight cell in the legend that correspond to clicked tile
    const properties = features[0].properties
    if (!isBivariateTile) {
      selectedLegendCell.value = null
    } else if (
      properties?.indice !== undefined &&
      properties.vulnerability_indice_day !== undefined
    ) {
      selectedLegendCell.value = getBivariateCoordinates(
        properties.indice,
        properties.vulnerability_indice_day
      )
    }

    clickCoordinates.value = { lat: lngLat.lat, lng: lngLat.lng }

    // Conditionally load context data based on geolevel, datatype, and zoom
    if (
      geolevel === GeoLevel.TILE &&
      datatype === DataType.PLANTABILITY &&
      map.getZoom() < PLANTABILITY_DETAIL_ZOOM
    ) {
      contextData.setData(featureId, score, sourceValues)
    } else if (isBivariateTile) {
      contextData.setData(
        featureId,
        score,
        sourceValues,
        property("vulnerability_indice_day"),
        property("vulnerability_indice_night")
      )
    } else if (isBiosphere) {
      contextData.setData(featureId, score, undefined, undefined, undefined, lngLat.lat, lngLat.lng)
    } else {
      contextData.setData(featureId)
    }
  }

  const drawPointPin = (map: Map, lat: number, lng: number) => {
    const pin = pointPins.get(map) ?? createPointPin()
    pointPins.set(map, pin)
    pin.setLngLat([lng, lat]).addTo(map)
  }

  /** What a click does on the layers read from a raster, which have no tile feature to select. */
  const pointClickAction = (
    datatype: DataType
  ): ((lat: number, lng: number) => Promise<void>) | undefined => {
    if (datatype === DataType.VEGESTRATE && showVegestrateHeight.value) {
      return async (lat, lng) => {
        vegetationHeightAtPoint.value = await getVegetationHeightAtPoint(lat, lng)
      }
    }
    if (isPlantability2026(datatype)) {
      return async (lat, lng) => {
        await contextData.setData(
          `${lat},${lng}`,
          undefined,
          undefined,
          undefined,
          undefined,
          lat,
          lng
        )
      }
    }
  }

  const setupClickEventOnTile = (map: Map, datatype: DataType, geolevel: GeoLevel) => {
    if (pointClickHandler) {
      map.off("click", pointClickHandler)
      pointClickHandler = null
    }
    const pointAction = pointClickAction(datatype)
    if (pointAction) {
      pointClickHandler = async (e: any) => {
        if (selectionMode.value !== SelectionMode.POINT) return
        const { lat, lng } = e.lngLat
        clickCoordinates.value = { lat, lng }
        drawPointPin(map, lat, lng)
        await pointAction(lat, lng)
      }
      map.on("click", pointClickHandler)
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
      if (hasRenderedFeatureAt(map, e.point, CLICK_PRIORITY_LAYERS)) return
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
    pointPins.get(map)?.remove()
    clearSelectionHighlight(map)
    const geolevel = DataTypeToGeolevel[datatype]
    removeLayersAndSources(map, [getLayerId(datatype, geolevel)], [getSourceId(datatype, geolevel)])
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
    const tileUrl = hourlyRasterTileUrl(hourlyRaster, dataLayerOptions())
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
