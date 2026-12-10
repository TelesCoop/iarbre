import { computed, markRaw, ref, watch, type Ref } from "vue"
import { defineStore } from "pinia"
import { useDebounceFn } from "@vueuse/core"
import { useMapFilters } from "@/composables/useMapFilters"
import {
  Map,
  NavigationControl,
  type GeoJSONSource,
  type StyleSpecification,
  type AddLayerObject,
  type DataDrivenPropertyValueSpecification,
  type ExpressionSpecification,
  type FilterSpecification,
  type PointLike,
  type RasterDEMTileSource
} from "maplibre-gl"
import {
  MAP_CONTROL_POSITION,
  MAX_ZOOM,
  MIN_ZOOM,
  DEFAULT_MAP_CENTER,
  DEFAULT_MAP_STYLE,
  MAX_SHAPE_AREA_M2
} from "@/utils/constants"
import {
  GeoLevel,
  DataType,
  MapStyle,
  OverlayLayer,
  ALL_PUBLIC_BUILDING_CATEGORIES,
  PublicBuildingCategory,
  ALL_NETWORKS,
  Network,
  SelectionMode,
  DataTypeToGeolevel
} from "@/utils/enum"
import mapStyles from "@/map/map-style.json"
import { applyMapStyleAttributions } from "@/utils/mapStyleOptions"
import { getAppApiUrl, getPublicApiUrl } from "@/api"
import { getQPVData } from "@/services/qpvService"
import {
  getPublicBuildingsData,
  type PublicBuildingProperties
} from "@/services/publicBuildingService"
import { getCityBoundaries } from "@/services/boundaryService"
import { getVegetationHeightAtPoint } from "@/services/vegetationService"
import { VulnerabilityMode as VulnerabilityModeType } from "@/utils/vulnerability"

import { VULNERABILITY_COLOR_MAP } from "@/utils/vulnerability"
import {
  PLANTABILITY_COLOR_MAP,
  PLANTABILITY_DETAIL_ZOOM,
  getScoreDistribution
} from "@/utils/plantability"
import {
  BIOSPHERE_DETAIL_ZOOM,
  BIOSPHERE_CLASSES,
  BIOSPHERE_DETAIL_CLASSES,
  toColorMap,
  toCoarseFilters,
  toDetailFilters
} from "@/utils/biosphere_functional_integrity"
import { generateBivariateColorExpression } from "@/utils/plantability_vulnerability"
import { CLIMATE_ZONE_MAP_COLOR_MAP } from "@/utils/climateZone"
import {
  VEGESTRATE_COLOR_MAP,
  VEGESTRATE_HEIGHT_MAP,
  buildElevationColorRamp,
  normalizeHeightRanges,
  type HeightRange
} from "@/utils/vegetation"
import {
  DEFAULT_HOUR,
  HOURLY_RASTERS,
  HOURLY_RASTER_OPACITY,
  buildColorRamp,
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
  getSourceId,
  showSelectionWall3D,
  clearSelectionWall3D,
  showSelectionOutline2D,
  clearSelectionOutline2D,
  METERS_PER_DEGREE_LAT,
  getTerraDrawBeforeId,
  keepTerraDrawLayers
} from "@/utils/map"
import {
  QPV_CASING_COLOR,
  QPV_CASING_WIDTH,
  QPV_CASING_OPACITY,
  QPV_BORDER_COLOR,
  QPV_BORDER_WIDTH,
  QPV_BORDER_OPACITY,
  CITY_BORDER_COLOR,
  CITY_BORDER_WIDTH,
  CITY_BORDER_OPACITY,
  CADASTRE_COLOR,
  CADASTRE_BORDER_WIDTH,
  CADASTRE_BORDER_OPACITY,
  CADASTRE_SELECTED_BORDER_WIDTH,
  CADASTRE_SELECTED_BORDER_OPACITY,
  CADASTRE_SELECTED_FILL_OPACITY,
  CADASTRE_DEFAULT_FILL_OPACITY,
  CITY_CASING_COLOR,
  CITY_CASING_WIDTH,
  CITY_CASING_OPACITY,
  PANORAMAX_SEQUENCE_COLOR,
  PANORAMAX_SEQUENCE_OPACITY,
  PANORAMAX_PICTURE_360_COLOR,
  PANORAMAX_PICTURE_FLAT_COLOR,
  PANORAMAX_PICTURE_STROKE_COLOR,
  PANORAMAX_PICTURE_STROKE_WIDTH,
  PANORAMAX_PICTURE_OPACITY,
  PANORAMAX_SELECTED_PICTURE_COLOR,
  PANORAMAX_SELECTED_PICTURE_STROKE_WIDTH,
  PUBLIC_BUILDING_COLORS,
  PUBLIC_BUILDING_FILL_OPACITY,
  PUBLIC_BUILDING_BORDER_WIDTH,
  PUBLIC_BUILDING_SELECTED_BORDER_WIDTH,
  PUBLIC_BUILDING_CIRCLE_RADIUS,
  PUBLIC_BUILDING_SELECTED_CIRCLE_RADIUS,
  PUBLIC_BUILDING_CIRCLE_STROKE_COLOR,
  PUBLIC_BUILDING_CIRCLE_STROKE_WIDTH,
  NETWORK_COLORS,
  NETWORK_FILL_OPACITY,
  NETWORKS_MIN_ZOOM
} from "@/utils/mapLayers"
import { getPicture, type PanoramaxPicture } from "maplibre-gl-panoramax"
import {
  PANORAMAX_API,
  PANORAMAX_SOURCE_ID,
  PANORAMAX_SEQUENCES_LAYER,
  PANORAMAX_PICTURES_LAYER,
  PANORAMAX_SOURCE_MAX_ZOOM,
  PANORAMAX_SEQUENCES_MIN_ZOOM,
  PANORAMAX_PICTURES_MIN_ZOOM,
  PANORAMAX_ACTIVATION_ZOOM
} from "@/utils/panoramax"
import { useContextData } from "@/composables/useContextData"
import { getBivariateCoordinates } from "@/utils/plantability_vulnerability"
import { addCenterControl, add3DControl } from "@/utils/mapControls"
import { useShapeDrawing } from "@/composables/useTerraDraw"
import { computePolygonAreaM2 } from "@/utils/geo"
import type { ZonePolygon } from "@/stores/zone"
import type { MapDisplayState } from "@/types/map"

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
  const showQPVLayer = ref<boolean>(false)
  const showBoundaryLayer = ref<boolean>(false)
  const showCadastreLayer = ref<boolean>(false)
  const selectedCadastreParcel = ref<{
    parcelId: string
    section: string
    numero: string
    surface: number | null
  } | null>(null)
  const showPanoramaxLayer = ref<boolean>(false)
  const selectedPanoramaxPicture = ref<PanoramaxPicture | null>(null)
  const showPublicBuildingsLayer = ref<boolean>(false)
  const selectedPublicBuildingCategories = ref<PublicBuildingCategory[]>(
    ALL_PUBLIC_BUILDING_CATEGORIES
  )
  const selectedPublicBuilding = ref<(PublicBuildingProperties & { id: number }) | null>(null)
  const showNetworksLayer = ref<boolean>(false)
  const selectedNetworks = ref<Network[]>(ALL_NETWORKS)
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
    clearAllFilters,
    setFilteredValues,
    applyFilters,
    hasActiveFilters,
    isFiltered,
    filteredValues,
    toggleFilter,
    activeFiltersCount
  } = useMapFilters()

  // reference https://docs.mapbox.com/style-spec/reference/expressions
  const FILL_COLOR_MAP = computed(() => {
    const bivariateExpression = generateBivariateColorExpression(vulnerabilityMode.value)

    return {
      [DataType.PLANTABILITY]: ["match", ["get", "indice"], ...PLANTABILITY_COLOR_MAP],
      [DataType.VULNERABILITY]: [
        "match",
        ["get", `indice_${vulnerabilityMode.value}`],
        ...VULNERABILITY_COLOR_MAP
      ],
      [DataType.CLIMATE_ZONE]: ["match", ["get", "indice"], ...CLIMATE_ZONE_MAP_COLOR_MAP],
      [DataType.BIOSPHERE_FUNCTIONAL_INTEGRITY]: [
        "step",
        ["zoom"],
        ["step", ["get", "indice"], ...toColorMap(BIOSPHERE_CLASSES)],
        BIOSPHERE_DETAIL_ZOOM,
        ["step", ["get", "indice"], ...toColorMap(BIOSPHERE_DETAIL_CLASSES)]
      ],
      [DataType.PLANTABILITY_VULNERABILITY]: bivariateExpression,
      [DataType.VEGESTRATE]: ["match", ["get", "indice"], ...VEGESTRATE_COLOR_MAP]
    }
  })

  const HEIGHT_MULTIPLIER = 15
  const EXTRUSION_HEIGHT_MAP = computed(() => {
    return {
      [DataType.PLANTABILITY]: ["*", ["get", "indice"], HEIGHT_MULTIPLIER],
      [DataType.VULNERABILITY]: [
        "*",
        ["get", `indice_${vulnerabilityMode.value}`],
        HEIGHT_MULTIPLIER
      ],
      [DataType.CLIMATE_ZONE]: ["*", ["get", "indice"], HEIGHT_MULTIPLIER],
      [DataType.PLANTABILITY_VULNERABILITY]: ["*", ["get", "indice"], HEIGHT_MULTIPLIER],
      [DataType.VEGESTRATE]: [
        "*",
        ["match", ["get", "indice"], ...VEGESTRATE_HEIGHT_MAP],
        HEIGHT_MULTIPLIER
      ],
      [DataType.BIOSPHERE_FUNCTIONAL_INTEGRITY]: ["*", ["get", "indice"], HEIGHT_MULTIPLIER / 100]
    }
  })

  const getGeoLevelFromDataType = () => {
    return DataTypeToGeolevel[selectedDataType.value!]
  }

  /**
   * Deep-clone the raw maplibre style JSON for a given MapStyle, inject the
   * backend base URL and the Carto basemap key where needed and apply
   * centralized source attributions. When no Carto key is configured, the
   * `?key=` parameter is dropped so the keyless basemaps are used.
   * Reference: https://maplibre.org/maplibre-gl-js/docs/examples/map-tiles/
   * https://www.reddit.com/r/QGIS/comments/q0su5b/comment/hfabj8f/
   */
  const loadMapStyle = (style: MapStyle): StyleSpecification => {
    const cartoApiKey = import.meta.env.VITE_CARTO_API_KEY
    const rawStyle = JSON.stringify(mapStyles[style])
      .replace(/\{API_BASE_URL\}/g, getPublicApiUrl())
      .replace(/\{APP_API_URL\}/g, getAppApiUrl())
      .replace(/\?key=\{CARTO_API_KEY\}/g, cartoApiKey ? `?key=${cartoApiKey}` : "")
    return applyMapStyleAttributions(JSON.parse(rawStyle)) as StyleSpecification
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

  const createMapLayers = (
    datatype: DataType,
    geolevel: GeoLevel,
    sourceId: string
  ): AddLayerObject[] => {
    const layerId = getLayerId(datatype, geolevel)

    const hourlyRaster = HOURLY_RASTERS[datatype]
    if (hourlyRaster) {
      return [
        {
          id: layerId,
          type: "color-relief",
          source: sourceId,
          paint: {
            "color-relief-opacity": HOURLY_RASTER_OPACITY,
            "color-relief-color": buildColorRamp(
              hourlyRaster.classes,
              filteredValues.value as number[]
            ),
            resampling: "nearest"
          }
        }
      ]
    }

    const vectorDatatype = datatype as keyof typeof FILL_COLOR_MAP.value

    if (datatype === DataType.VEGESTRATE && showVegestrateHeight.value) {
      return [
        {
          id: layerId,
          type: "color-relief",
          source: sourceId,
          layout: {},
          paint: {
            "color-relief-opacity": 0.8,
            "color-relief-color": buildElevationColorRamp(vegestrateHeightRanges.value)
          }
        }
      ]
    }

    const sourceLayer = `${geolevel}--${datatype === DataType.PLANTABILITY_VULNERABILITY ? DataType.PLANTABILITY : datatype}`

    if (use3D.value) {
      const extrusionLayer: AddLayerObject = {
        id: layerId,
        type: "fill-extrusion",
        source: sourceId,
        "source-layer": sourceLayer,
        layout: {},
        paint: {
          "fill-extrusion-color": FILL_COLOR_MAP.value[
            vectorDatatype
          ] as DataDrivenPropertyValueSpecification<"ExpressionSpecification">,
          "fill-extrusion-height": EXTRUSION_HEIGHT_MAP.value[
            vectorDatatype
          ] as DataDrivenPropertyValueSpecification<number>,
          "fill-extrusion-base": 0,
          "fill-extrusion-opacity": 0.7
        }
      }
      return [extrusionLayer]
    }

    const fillLayer: AddLayerObject = {
      id: layerId,
      type: "fill",
      source: sourceId,
      "source-layer": sourceLayer,
      layout: {},
      paint: {
        "fill-color": FILL_COLOR_MAP.value[
          vectorDatatype
        ] as DataDrivenPropertyValueSpecification<"ExpressionSpecification">,
        "fill-opacity": 0.5,
        "fill-outline-color": "#00000000"
      }
    }

    return [fillLayer]
  }

  const CLICK_MARKER_SOURCE = "ifb-click-square-source"
  const CLICK_MARKER_CASING_LAYER = "ifb-click-marker-casing-layer"
  const CLICK_MARKER_LAYER = "ifb-click-square-layer"
  const IFB_CLICK_CIRCLE_SOURCE = "ifb-click-circle-source"
  const IFB_CLICK_CIRCLE_LAYER = "ifb-click-circle-layer"
  const IFB_CIRCLE_RADIUS_M = 500

  const CROSS_HALF_SIZE_PX = 9

  const metersPerPixel = (map: Map, lat: number) =>
    (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** map.getZoom()

  const CLICK_MARKER_STYLES = {
    square: {
      halfSizeM: () => 2,
      width: QPV_CASING_WIDTH,
      casingWidth: 0
    },
    cross: {
      halfSizeM: (map: Map, lat: number) => CROSS_HALF_SIZE_PX * metersPerPixel(map, lat),
      width: 2,
      casingWidth: 5
    }
  }
  type ClickMarkerShape = keyof typeof CLICK_MARKER_STYLES

  const drawClickMarker = (
    map: Map,
    lat: number,
    lng: number,
    shape: ClickMarkerShape,
    withCircle = true
  ) => {
    const { halfSizeM, width, casingWidth } = CLICK_MARKER_STYLES[shape]
    const sizeM = halfSizeM(map, lat)
    const latOffset = sizeM / METERS_PER_DEGREE_LAT
    const lngOffset = sizeM / (METERS_PER_DEGREE_LAT * Math.cos((lat * Math.PI) / 180))
    const marker = {
      type: "Feature" as const,
      geometry:
        shape === "square"
          ? {
              type: "Polygon" as const,
              coordinates: [
                [
                  [lng - lngOffset, lat - latOffset],
                  [lng + lngOffset, lat - latOffset],
                  [lng + lngOffset, lat + latOffset],
                  [lng - lngOffset, lat + latOffset],
                  [lng - lngOffset, lat - latOffset]
                ]
              ]
            }
          : {
              type: "MultiLineString" as const,
              coordinates: [
                [
                  [lng - lngOffset, lat],
                  [lng + lngOffset, lat]
                ],
                [
                  [lng, lat - latOffset],
                  [lng, lat + latOffset]
                ]
              ]
            },
      properties: {}
    }
    const source = map.getSource(CLICK_MARKER_SOURCE) as GeoJSONSource | undefined
    if (source) {
      source.setData(marker)
    } else {
      map.addSource(CLICK_MARKER_SOURCE, { type: "geojson", data: marker })
      map.addLayer({
        id: CLICK_MARKER_CASING_LAYER,
        type: "line",
        source: CLICK_MARKER_SOURCE,
        layout: { "line-cap": "round" },
        paint: {
          "line-color": QPV_BORDER_COLOR,
          "line-width": casingWidth,
          "line-opacity": QPV_CASING_OPACITY
        }
      })
      map.addLayer({
        id: CLICK_MARKER_LAYER,
        type: "line",
        source: CLICK_MARKER_SOURCE,
        layout: { "line-cap": "round" },
        paint: {
          "line-color": QPV_CASING_COLOR,
          "line-width": width,
          "line-opacity": QPV_CASING_OPACITY
        }
      })
    }

    if (!withCircle) return

    const latRadiusDeg = IFB_CIRCLE_RADIUS_M / METERS_PER_DEGREE_LAT
    const lngRadiusDeg =
      IFB_CIRCLE_RADIUS_M / (METERS_PER_DEGREE_LAT * Math.cos((lat * Math.PI) / 180))
    const steps = 64
    const circleCoords = Array.from({ length: steps + 1 }, (_, i) => {
      const angle = (i * 2 * Math.PI) / steps
      return [lng + lngRadiusDeg * Math.cos(angle), lat + latRadiusDeg * Math.sin(angle)]
    })
    const circle = {
      type: "Feature" as const,
      geometry: { type: "Polygon" as const, coordinates: [circleCoords] },
      properties: {}
    }
    const circleSource = map.getSource(IFB_CLICK_CIRCLE_SOURCE) as GeoJSONSource | undefined
    if (circleSource) {
      circleSource.setData(circle)
    } else {
      map.addSource(IFB_CLICK_CIRCLE_SOURCE, { type: "geojson", data: circle })
      map.addLayer({
        id: IFB_CLICK_CIRCLE_LAYER,
        type: "line",
        source: IFB_CLICK_CIRCLE_SOURCE,
        paint: { "line-color": "#FFFFFF", "line-width": 2 }
      })
    }
    console.info("cypress: IFB click square drawn")
  }

  const removeClickMarker = (map: Map) => {
    for (const layerId of [CLICK_MARKER_CASING_LAYER, CLICK_MARKER_LAYER, IFB_CLICK_CIRCLE_LAYER]) {
      if (map.getLayer(layerId)) {
        map.removeLayer(layerId)
      }
    }
    for (const sourceId of [CLICK_MARKER_SOURCE, IFB_CLICK_CIRCLE_SOURCE]) {
      if (map.getSource(sourceId)) {
        map.removeSource(sourceId)
      }
    }
    console.info("cypress: IFB click square removed")
  }

  const applySelectionHighlight = (map: Map) => {
    clearSelectionWall3D(map)
    clearSelectionOutline2D(map)
    const selection = selectedFeatureInfo.value
    if (!selection) return
    if (use3D.value) {
      const heightExpression = EXTRUSION_HEIGHT_MAP.value[
        selection.datatype as keyof typeof EXTRUSION_HEIGHT_MAP.value
      ] as DataDrivenPropertyValueSpecification<number>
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

  const hasRenderedFeatureAt = (map: Map, point: PointLike, layerIds: string[]) => {
    const layers = layerIds.filter((layerId) => map.getLayer(layerId))
    return layers.length > 0 && map.queryRenderedFeatures(point, { layers }).length > 0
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
        if (!map.getLayer(CLICK_MARKER_LAYER)) return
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
    const sourceId = getSourceId(datatype, geolevel)
    const layers = createMapLayers(datatype, geolevel, sourceId)

    layers.forEach((layer) => {
      if (!map.getLayer(layer.id)) {
        map.addLayer(layer, beforeId)
      }
    })

    setupClickEventOnTile(map, datatype, geolevel)
  }

  const setupSource = (map: Map, datatype: DataType, geolevel: GeoLevel) => {
    const fullBaseApiUrl = getPublicApiUrl()
    const sourceId = getSourceId(datatype, geolevel)

    const hourlyRaster = HOURLY_RASTERS[datatype]
    if (hourlyRaster) {
      map.addSource(sourceId, {
        type: "raster-dem",
        encoding: "terrarium",
        tiles: [hourlyRasterTileUrl(hourlyRaster)],
        tileSize: 256,
        minzoom: MIN_ZOOM
      })
      return
    }

    if (datatype === DataType.VEGESTRATE && showVegestrateHeight.value) {
      const tileUrl = `${fullBaseApiUrl}/tiles/vegetation-height/{z}/{x}/{y}.png?kind=raw`
      map.addSource(sourceId, {
        type: "raster-dem",
        encoding: "terrarium",
        tiles: [tileUrl],
        tileSize: 256,
        minzoom: MIN_ZOOM
      })
      return
    }

    // Vector source for other data types
    const tileDataType =
      datatype === DataType.PLANTABILITY_VULNERABILITY ? DataType.PLANTABILITY : datatype
    const tileUrl = `${fullBaseApiUrl}/tiles/${geolevel}/${tileDataType}/{z}/{x}/{y}.mvt`
    map.addSource(sourceId, {
      type: "vector",
      tiles: [tileUrl],
      minzoom: MIN_ZOOM
    })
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
      if (mapInstance.getLayer(CLICK_MARKER_LAYER)) {
        removeClickMarker(mapInstance)
      }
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
    buildTileUrl(getAppApiUrl(), hourlyRaster, rasterHour.value, rasterYear.value)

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

  const toggleOverlayLayer = async (layer: OverlayLayer) => {
    const { isVisible, add, remove } = overlayLayerHandlers[layer]
    isVisible.value = !isVisible.value

    for (const mapInstance of Object.values(mapInstancesByIds.value)) {
      if (isVisible.value) {
        await add(mapInstance)
      } else {
        remove(mapInstance)
      }
    }
  }

  /** Fetch and add a GeoJSON source unless it exists, giving up if the layer was hidden meanwhile. */
  const ensureGeoJSONSource = async (
    mapInstance: Map,
    sourceId: string,
    fetchData: () => Promise<GeoJSON.GeoJSON | null>,
    isVisible: Ref<boolean>
  ): Promise<boolean> => {
    if (mapInstance.getSource(sourceId)) return true
    const data = await fetchData()
    if (!data || !isVisible.value) return false
    if (!mapInstance.getSource(sourceId)) {
      mapInstance.addSource(sourceId, { type: "geojson", data })
    }
    return true
  }

  // TODO: display loading during the async execution
  const addQPVLayer = async (mapInstance: Map) => {
    if (!(await ensureGeoJSONSource(mapInstance, "qpv-source", getQPVData, showQPVLayer))) return

    if (!mapInstance.getLayer("qpv-border")) {
      const beforeId = getTerraDrawBeforeId(mapInstance)

      // White casing drawn first so the coloured line stays legible on any basemap
      mapInstance.addLayer(
        {
          id: "qpv-border-casing",
          type: "line",
          source: "qpv-source",
          paint: {
            "line-color": QPV_CASING_COLOR,
            "line-width": QPV_CASING_WIDTH,
            "line-opacity": QPV_CASING_OPACITY
          }
        },
        beforeId
      )

      // Main QPV border drawn on top of the casing
      mapInstance.addLayer(
        {
          id: "qpv-border",
          type: "line",
          source: "qpv-source",
          paint: {
            "line-color": QPV_BORDER_COLOR,
            "line-width": QPV_BORDER_WIDTH,
            "line-opacity": QPV_BORDER_OPACITY
          }
        },
        beforeId
      )
    }
    mapInstance.once("render", () => {
      console.info(`cypress: QPV data loaded`)
    })
  }

  const removeQPVLayer = (mapInstance: Map) => {
    if (mapInstance.getLayer("qpv-border")) {
      mapInstance.removeLayer("qpv-border")
    }
    if (mapInstance.getLayer("qpv-border-casing")) {
      mapInstance.removeLayer("qpv-border-casing")
      mapInstance.once("render", () => {
        console.info(`cypress: QPV data removed`)
      })
    }
    if (mapInstance.getSource("qpv-source")) {
      mapInstance.removeSource("qpv-source")
    }
  }

  const toggleQPVLayer = () => toggleOverlayLayer(OverlayLayer.QPV)

  const addBoundaryLayers = async (mapInstance: Map) => {
    const sourceId = "city-boundary-source"
    if (!(await ensureGeoJSONSource(mapInstance, sourceId, getCityBoundaries, showBoundaryLayer)))
      return

    const beforeId = getTerraDrawBeforeId(mapInstance)

    if (!mapInstance.getLayer("city-boundary")) {
      // White casing drawn first so the coloured line stays legible on any basemap
      mapInstance.addLayer(
        {
          id: "city-boundary-border-casing",
          type: "line",
          source: "city-boundary-source",
          paint: {
            "line-color": CITY_CASING_COLOR,
            "line-width": CITY_CASING_WIDTH,
            "line-opacity": CITY_CASING_OPACITY
          }
        },
        beforeId
      )
      mapInstance.addLayer(
        {
          id: "city-boundary",
          type: "line",
          source: "city-boundary-source",
          paint: {
            "line-color": CITY_BORDER_COLOR,
            "line-width": CITY_BORDER_WIDTH,
            "line-opacity": CITY_BORDER_OPACITY
          }
        },
        beforeId
      )
    }
  }

  const removeBoundaryLayers = (mapInstance: Map) => {
    if (mapInstance.getLayer("city-boundary")) {
      mapInstance.removeLayer("city-boundary")
    }
    if (mapInstance.getLayer("city-boundary-border-casing")) {
      mapInstance.removeLayer("city-boundary-border-casing")
    }
    if (mapInstance.getSource("city-boundary-source")) {
      mapInstance.removeSource("city-boundary-source")
    }
  }

  const toggleBoundaryLayer = () => toggleOverlayLayer(OverlayLayer.BOUNDARY)

  type LayerInteractions = Record<string, (e: any) => void>

  const layerInteractions = ref<Record<string, LayerInteractions>>({})

  const interactionKey = (mapInstance: Map, layerId: string) =>
    `${getMapId(mapInstance)}:${layerId}`

  const unregisterLayerInteractions = (mapInstance: Map, layerId: string) => {
    const key = interactionKey(mapInstance, layerId)
    const handlers = layerInteractions.value[key]
    if (!handlers) return

    for (const [eventType, handler] of Object.entries(handlers)) {
      mapInstance.off(eventType as any, layerId, handler)
    }
    delete layerInteractions.value[key]
  }

  const registerLayerInteractions = (
    mapInstance: Map,
    layerId: string,
    handlers: LayerInteractions
  ) => {
    unregisterLayerInteractions(mapInstance, layerId)

    for (const [eventType, handler] of Object.entries(handlers)) {
      mapInstance.on(eventType as any, layerId, handler)
    }
    layerInteractions.value[interactionKey(mapInstance, layerId)] = handlers
  }

  const addCadastreLayer = (mapInstance: Map) => {
    const fullBaseApiUrl = getPublicApiUrl()

    if (!mapInstance.getSource("cadastre-source")) {
      mapInstance.addSource("cadastre-source", {
        type: "vector",
        tiles: [`${fullBaseApiUrl}/tiles/cadastre/cadastre/{z}/{x}/{y}.mvt`],
        minzoom: MIN_ZOOM,
        maxzoom: MAX_ZOOM - 1
      })
    }

    const beforeId = getTerraDrawBeforeId(mapInstance)

    if (!mapInstance.getLayer("cadastre-fill")) {
      mapInstance.addLayer(
        {
          id: "cadastre-fill",
          type: "fill",
          source: "cadastre-source",
          "source-layer": "cadastre--cadastre",
          paint: {
            "fill-color": CADASTRE_COLOR,
            "fill-opacity": 0.0
          }
        },
        beforeId
      )
    }

    if (!mapInstance.getLayer("cadastre-border")) {
      mapInstance.addLayer(
        {
          id: "cadastre-border",
          type: "line",
          source: "cadastre-source",
          "source-layer": "cadastre--cadastre",
          paint: {
            "line-color": CADASTRE_COLOR,
            "line-width": CADASTRE_BORDER_WIDTH,
            "line-opacity": CADASTRE_BORDER_OPACITY
          }
        },
        beforeId
      )
    }

    const clickHandler = (e: any) => {
      if (!e.features || e.features.length === 0) return
      if (hasRenderedFeatureAt(mapInstance, e.point, PUBLIC_BUILDINGS_CLICKABLE_LAYERS)) return
      clearPublicBuildingSelection()

      const featureProps = e.features[0].properties
      const parcelId = featureProps.parcel_id

      selectedCadastreParcel.value = {
        parcelId: parcelId ?? "",
        section: featureProps.section ?? "",
        numero: featureProps.numero ?? "",
        surface: featureProps.surface ?? null
      }

      mapInstance.setPaintProperty("cadastre-fill", "fill-opacity", [
        "match",
        ["get", "parcel_id"],
        parcelId,
        CADASTRE_SELECTED_FILL_OPACITY,
        CADASTRE_DEFAULT_FILL_OPACITY
      ])
      mapInstance.setPaintProperty("cadastre-border", "line-width", [
        "match",
        ["get", "parcel_id"],
        parcelId,
        CADASTRE_SELECTED_BORDER_WIDTH,
        CADASTRE_BORDER_WIDTH
      ])
      mapInstance.setPaintProperty("cadastre-border", "line-opacity", [
        "match",
        ["get", "parcel_id"],
        parcelId,
        CADASTRE_SELECTED_BORDER_OPACITY,
        CADASTRE_BORDER_OPACITY
      ])
    }

    const mouseEnterHandler = () => {
      mapInstance.getCanvas().style.cursor = "pointer"
    }
    const mouseLeaveHandler = () => {
      mapInstance.getCanvas().style.cursor = ""
    }

    registerLayerInteractions(mapInstance, "cadastre-fill", {
      click: clickHandler,
      mouseenter: mouseEnterHandler,
      mouseleave: mouseLeaveHandler
    })

    mapInstance.once("render", () => {
      console.info("cypress: cadastre data loaded")
    })
  }

  const clearCadastreSelection = () => {
    if (!selectedCadastreParcel.value) return
    selectedCadastreParcel.value = null

    for (const mapId of Object.keys(mapInstancesByIds.value)) {
      const mapInstance = mapInstancesByIds.value[mapId]
      if (!mapInstance.getLayer("cadastre-fill")) continue
      mapInstance.setPaintProperty("cadastre-fill", "fill-opacity", CADASTRE_DEFAULT_FILL_OPACITY)
      mapInstance.setPaintProperty("cadastre-border", "line-width", CADASTRE_BORDER_WIDTH)
      mapInstance.setPaintProperty("cadastre-border", "line-opacity", CADASTRE_BORDER_OPACITY)
    }
  }

  const removeCadastreLayer = (mapInstance: Map) => {
    selectedCadastreParcel.value = null

    unregisterLayerInteractions(mapInstance, "cadastre-fill")

    if (mapInstance.getLayer("cadastre-fill")) {
      mapInstance.removeLayer("cadastre-fill")
    }
    if (mapInstance.getLayer("cadastre-border")) {
      mapInstance.removeLayer("cadastre-border")
    }
    if (mapInstance.getSource("cadastre-source")) {
      mapInstance.removeSource("cadastre-source")
    }

    mapInstance.once("render", () => {
      console.info("cypress: cadastre data removed")
    })
  }

  const toggleCadastreLayer = () => toggleOverlayLayer(OverlayLayer.CADASTRE)

  const PUBLIC_BUILDINGS_SOURCE = "public-buildings-source"
  const PUBLIC_BUILDINGS_FILL_LAYER = "public-buildings-fill"
  const PUBLIC_BUILDINGS_BORDER_LAYER = "public-buildings-border"
  const PUBLIC_BUILDINGS_POINT_LAYER = "public-buildings-point"
  const PUBLIC_BUILDINGS_CLICKABLE_LAYERS = [
    PUBLIC_BUILDINGS_FILL_LAYER,
    PUBLIC_BUILDINGS_POINT_LAYER
  ]

  const publicBuildingColor = [
    "match",
    ["get", "category"],
    ...Object.entries(PUBLIC_BUILDING_COLORS).flat(),
    PUBLIC_BUILDING_COLORS[PublicBuildingCategory.ADMINISTRATIF]
  ] as unknown as ExpressionSpecification

  const applyPublicBuildingFilters = (mapInstance: Map) => {
    if (!mapInstance.getLayer(PUBLIC_BUILDINGS_FILL_LAYER)) return
    const filter = (geometryTypes: string[]): FilterSpecification => [
      "all",
      ["in", ["geometry-type"], ["literal", geometryTypes]],
      ["in", ["get", "category"], ["literal", selectedPublicBuildingCategories.value]]
    ]
    mapInstance.setFilter(PUBLIC_BUILDINGS_FILL_LAYER, filter(["Polygon", "MultiPolygon"]))
    mapInstance.setFilter(PUBLIC_BUILDINGS_BORDER_LAYER, filter(["Polygon", "MultiPolygon"]))
    mapInstance.setFilter(PUBLIC_BUILDINGS_POINT_LAYER, filter(["Point"]))
  }

  const highlightPublicBuilding = (mapInstance: Map, featureId: number | null) => {
    if (!mapInstance.getLayer(PUBLIC_BUILDINGS_BORDER_LAYER)) return
    const isSelected: ExpressionSpecification = ["==", ["id"], featureId ?? -1]
    mapInstance.setPaintProperty(PUBLIC_BUILDINGS_BORDER_LAYER, "line-width", [
      "case",
      isSelected,
      PUBLIC_BUILDING_SELECTED_BORDER_WIDTH,
      PUBLIC_BUILDING_BORDER_WIDTH
    ])
    mapInstance.setPaintProperty(PUBLIC_BUILDINGS_POINT_LAYER, "circle-radius", [
      "case",
      isSelected,
      PUBLIC_BUILDING_SELECTED_CIRCLE_RADIUS,
      PUBLIC_BUILDING_CIRCLE_RADIUS
    ])
  }

  let publicBuildingsRequest: ReturnType<typeof getPublicBuildingsData> | null = null
  const fetchPublicBuildings = async () => {
    publicBuildingsRequest ??= getPublicBuildingsData()
    const data = await publicBuildingsRequest
    if (!data) publicBuildingsRequest = null
    return data
  }

  watch(
    () => selectedPublicBuilding.value?.id ?? null,
    (featureId) => {
      for (const mapInstance of Object.values(mapInstancesByIds.value)) {
        highlightPublicBuilding(mapInstance, featureId)
      }
    }
  )

  const addPublicBuildingsLayer = async (mapInstance: Map) => {
    const sourceId = PUBLIC_BUILDINGS_SOURCE
    const isVisible = showPublicBuildingsLayer
    if (!(await ensureGeoJSONSource(mapInstance, sourceId, fetchPublicBuildings, isVisible))) return

    if (!mapInstance.getLayer(PUBLIC_BUILDINGS_FILL_LAYER)) {
      const beforeId = getTerraDrawBeforeId(mapInstance)

      mapInstance.addLayer(
        {
          id: PUBLIC_BUILDINGS_FILL_LAYER,
          type: "fill",
          source: PUBLIC_BUILDINGS_SOURCE,
          paint: {
            "fill-color": publicBuildingColor,
            "fill-opacity": PUBLIC_BUILDING_FILL_OPACITY
          }
        },
        beforeId
      )
      mapInstance.addLayer(
        {
          id: PUBLIC_BUILDINGS_BORDER_LAYER,
          type: "line",
          source: PUBLIC_BUILDINGS_SOURCE,
          paint: {
            "line-color": publicBuildingColor,
            "line-width": PUBLIC_BUILDING_BORDER_WIDTH
          }
        },
        beforeId
      )
      mapInstance.addLayer(
        {
          id: PUBLIC_BUILDINGS_POINT_LAYER,
          type: "circle",
          source: PUBLIC_BUILDINGS_SOURCE,
          paint: {
            "circle-color": publicBuildingColor,
            "circle-radius": PUBLIC_BUILDING_CIRCLE_RADIUS,
            "circle-stroke-color": PUBLIC_BUILDING_CIRCLE_STROKE_COLOR,
            "circle-stroke-width": PUBLIC_BUILDING_CIRCLE_STROKE_WIDTH
          }
        },
        beforeId
      )
    }

    applyPublicBuildingFilters(mapInstance)
    highlightPublicBuilding(mapInstance, selectedPublicBuilding.value?.id ?? null)

    const clickHandler = (e: any) => {
      if (selectionMode.value !== SelectionMode.POINT) return
      const feature = e.features?.[0]
      if (!feature) return
      clearCadastreSelection()
      selectedPublicBuilding.value = { id: feature.id as number, ...feature.properties }
    }
    const mouseEnterHandler = () => {
      mapInstance.getCanvas().style.cursor = "pointer"
    }
    const mouseLeaveHandler = () => {
      mapInstance.getCanvas().style.cursor = ""
    }
    for (const layerId of PUBLIC_BUILDINGS_CLICKABLE_LAYERS) {
      registerLayerInteractions(mapInstance, layerId, {
        click: clickHandler,
        mouseenter: mouseEnterHandler,
        mouseleave: mouseLeaveHandler
      })
    }

    mapInstance.once("render", () => {
      console.info("cypress: public buildings data loaded")
    })
  }

  const clearPublicBuildingSelection = () => {
    selectedPublicBuilding.value = null
  }

  const removePublicBuildingsLayer = (mapInstance: Map) => {
    for (const layerId of [
      PUBLIC_BUILDINGS_POINT_LAYER,
      PUBLIC_BUILDINGS_BORDER_LAYER,
      PUBLIC_BUILDINGS_FILL_LAYER
    ]) {
      unregisterLayerInteractions(mapInstance, layerId)
      if (mapInstance.getLayer(layerId)) {
        mapInstance.removeLayer(layerId)
      }
    }
    if (mapInstance.getSource(PUBLIC_BUILDINGS_SOURCE)) {
      mapInstance.removeSource(PUBLIC_BUILDINGS_SOURCE)
    }

    mapInstance.once("render", () => {
      console.info("cypress: public buildings data removed")
    })
  }

  const togglePublicBuildingsLayer = () => {
    if (showPublicBuildingsLayer.value) clearPublicBuildingSelection()
    return toggleOverlayLayer(OverlayLayer.PUBLIC_BUILDINGS)
  }

  const toggleValue = <T>(values: T[], value: T): T[] =>
    values.includes(value) ? values.filter((v) => v !== value) : [...values, value]

  const togglePublicBuildingCategory = (category: PublicBuildingCategory) => {
    selectedPublicBuildingCategories.value = toggleValue(
      selectedPublicBuildingCategories.value,
      category
    )

    if (
      selectedPublicBuilding.value &&
      !selectedPublicBuildingCategories.value.includes(selectedPublicBuilding.value.category)
    ) {
      clearPublicBuildingSelection()
    }

    Object.values(mapInstancesByIds.value).forEach(applyPublicBuildingFilters)
  }

  const NETWORKS_SOURCE = "networks-source"
  const NETWORKS_FILL_LAYER = "networks-fill"

  const applyNetworkFilter = (mapInstance: Map) => {
    if (!mapInstance.getLayer(NETWORKS_FILL_LAYER)) return
    mapInstance.setFilter(NETWORKS_FILL_LAYER, [
      "in",
      ["get", "network"],
      ["literal", selectedNetworks.value]
    ])
  }

  const addNetworksLayer = (mapInstance: Map) => {
    if (!mapInstance.getSource(NETWORKS_SOURCE)) {
      mapInstance.addSource(NETWORKS_SOURCE, {
        type: "vector",
        tiles: [`${getPublicApiUrl()}/tiles/networks/{z}/{x}/{y}.mvt`],
        minzoom: NETWORKS_MIN_ZOOM,
        maxzoom: MAX_ZOOM - 1
      })
    }

    if (!mapInstance.getLayer(NETWORKS_FILL_LAYER)) {
      mapInstance.addLayer(
        {
          id: NETWORKS_FILL_LAYER,
          type: "fill",
          source: NETWORKS_SOURCE,
          "source-layer": "networks--networks",
          minzoom: NETWORKS_MIN_ZOOM,
          paint: {
            "fill-color": [
              "match",
              ["get", "network"],
              ...Object.entries(NETWORK_COLORS).flat(),
              NETWORK_COLORS[Network.GAZ]
            ] as unknown as ExpressionSpecification,
            "fill-opacity": NETWORK_FILL_OPACITY
          }
        },
        getTerraDrawBeforeId(mapInstance)
      )
    }

    applyNetworkFilter(mapInstance)

    mapInstance.once("render", () => {
      console.info("cypress: networks data loaded")
    })
  }

  const removeNetworksLayer = (mapInstance: Map) => {
    if (mapInstance.getLayer(NETWORKS_FILL_LAYER)) {
      mapInstance.removeLayer(NETWORKS_FILL_LAYER)
    }
    if (mapInstance.getSource(NETWORKS_SOURCE)) {
      mapInstance.removeSource(NETWORKS_SOURCE)
    }

    mapInstance.once("render", () => {
      console.info("cypress: networks data removed")
    })
  }

  const toggleNetworksLayer = () => {
    toggleOverlayLayer(OverlayLayer.NETWORKS)
    if (showNetworksLayer.value) zoomInAtLeastTo(NETWORKS_MIN_ZOOM)
  }

  const toggleNetwork = (network: Network) => {
    selectedNetworks.value = toggleValue(selectedNetworks.value, network)
    Object.values(mapInstancesByIds.value).forEach(applyNetworkFilter)
  }

  let pendingPanoramaxPictureId: string | null = null

  const highlightPanoramaxPicture = (mapInstance: Map, pictureId: string | null) => {
    if (!mapInstance.getLayer(PANORAMAX_PICTURES_LAYER)) return

    const baseColor: DataDrivenPropertyValueSpecification<string> = [
      "case",
      ["==", ["get", "type"], "equirectangular"],
      PANORAMAX_PICTURE_360_COLOR,
      PANORAMAX_PICTURE_FLAT_COLOR
    ]

    mapInstance.setPaintProperty(
      PANORAMAX_PICTURES_LAYER,
      "circle-color",
      pictureId
        ? ([
            "match",
            ["get", "id"],
            pictureId,
            PANORAMAX_SELECTED_PICTURE_COLOR,
            baseColor
          ] as DataDrivenPropertyValueSpecification<string>)
        : baseColor
    )
    mapInstance.setPaintProperty(
      PANORAMAX_PICTURES_LAYER,
      "circle-stroke-width",
      pictureId
        ? ([
            "match",
            ["get", "id"],
            pictureId,
            PANORAMAX_SELECTED_PICTURE_STROKE_WIDTH,
            PANORAMAX_PICTURE_STROKE_WIDTH
          ] as DataDrivenPropertyValueSpecification<number>)
        : PANORAMAX_PICTURE_STROKE_WIDTH
    )
  }

  const addPanoramaxLayer = (mapInstance: Map) => {
    if (!mapInstance.getSource(PANORAMAX_SOURCE_ID)) {
      mapInstance.addSource(PANORAMAX_SOURCE_ID, {
        type: "vector",
        tiles: [`${PANORAMAX_API}/map/{z}/{x}/{y}.mvt`],
        minzoom: PANORAMAX_SEQUENCES_MIN_ZOOM,
        maxzoom: PANORAMAX_SOURCE_MAX_ZOOM
      })
    }

    const beforeId = getTerraDrawBeforeId(mapInstance)

    if (!mapInstance.getLayer(PANORAMAX_SEQUENCES_LAYER)) {
      mapInstance.addLayer(
        {
          id: PANORAMAX_SEQUENCES_LAYER,
          type: "line",
          source: PANORAMAX_SOURCE_ID,
          "source-layer": "sequences",
          minzoom: PANORAMAX_SEQUENCES_MIN_ZOOM,
          paint: {
            "line-color": PANORAMAX_SEQUENCE_COLOR,
            "line-width": ["interpolate", ["linear"], ["zoom"], 13, 1, 16, 3],
            "line-opacity": PANORAMAX_SEQUENCE_OPACITY
          }
        },
        beforeId
      )
    }

    if (!mapInstance.getLayer(PANORAMAX_PICTURES_LAYER)) {
      mapInstance.addLayer(
        {
          id: PANORAMAX_PICTURES_LAYER,
          type: "circle",
          source: PANORAMAX_SOURCE_ID,
          "source-layer": "pictures",
          minzoom: PANORAMAX_PICTURES_MIN_ZOOM,
          paint: {
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 17, 4, 22, 8],
            "circle-color": [
              "case",
              ["==", ["get", "type"], "equirectangular"],
              PANORAMAX_PICTURE_360_COLOR,
              PANORAMAX_PICTURE_FLAT_COLOR
            ],
            "circle-stroke-color": PANORAMAX_PICTURE_STROKE_COLOR,
            "circle-stroke-width": PANORAMAX_PICTURE_STROKE_WIDTH,
            "circle-opacity": PANORAMAX_PICTURE_OPACITY
          }
        },
        beforeId
      )
    }

    highlightPanoramaxPicture(mapInstance, selectedPanoramaxPicture.value?.id ?? null)

    const clickHandler = async (e: any) => {
      if (!e.features || e.features.length === 0) return

      const pictureId = e.features[0].properties.id
      if (!pictureId) return

      pendingPanoramaxPictureId = pictureId
      highlightPanoramaxPicture(mapInstance, pictureId)

      try {
        const picture = await getPicture(pictureId, PANORAMAX_API)
        if (pendingPanoramaxPictureId !== pictureId) return
        selectedPanoramaxPicture.value = picture
      } catch (error) {
        if (pendingPanoramaxPictureId !== pictureId) return
        console.error("Panoramax: could not load picture", pictureId, error)
        selectedPanoramaxPicture.value = null
        highlightPanoramaxPicture(mapInstance, null)
      }
    }

    const mouseEnterHandler = () => {
      mapInstance.getCanvas().style.cursor = "pointer"
    }
    const mouseLeaveHandler = () => {
      mapInstance.getCanvas().style.cursor = ""
    }

    registerLayerInteractions(mapInstance, PANORAMAX_PICTURES_LAYER, {
      click: clickHandler,
      mouseenter: mouseEnterHandler,
      mouseleave: mouseLeaveHandler
    })

    mapInstance.once("render", () => {
      console.info("cypress: panoramax data loaded")
    })
  }

  const clearPanoramaxSelection = () => {
    pendingPanoramaxPictureId = null
    selectedPanoramaxPicture.value = null

    for (const mapId of Object.keys(mapInstancesByIds.value)) {
      highlightPanoramaxPicture(mapInstancesByIds.value[mapId], null)
    }
  }

  const removePanoramaxLayer = (mapInstance: Map) => {
    unregisterLayerInteractions(mapInstance, PANORAMAX_PICTURES_LAYER)

    mapInstance.getCanvas().style.cursor = ""

    if (mapInstance.getLayer(PANORAMAX_PICTURES_LAYER)) {
      mapInstance.removeLayer(PANORAMAX_PICTURES_LAYER)
    }
    if (mapInstance.getLayer(PANORAMAX_SEQUENCES_LAYER)) {
      mapInstance.removeLayer(PANORAMAX_SEQUENCES_LAYER)
    }
    if (mapInstance.getSource(PANORAMAX_SOURCE_ID)) {
      mapInstance.removeSource(PANORAMAX_SOURCE_ID)
    }

    mapInstance.once("render", () => {
      console.info("cypress: panoramax data removed")
    })
  }

  const zoomInAtLeastTo = (zoom: number) => {
    for (const mapInstance of Object.values(mapInstancesByIds.value)) {
      if (mapInstance.getZoom() < zoom) {
        mapInstance.easeTo({ zoom, duration: 600 })
      }
    }
  }

  const togglePanoramaxLayer = () => {
    if (showPanoramaxLayer.value) clearPanoramaxSelection()
    toggleOverlayLayer(OverlayLayer.PANORAMAX)
    if (showPanoramaxLayer.value) zoomInAtLeastTo(PANORAMAX_ACTIVATION_ZOOM)
  }

  interface OverlayLayerHandlers {
    isVisible: Ref<boolean>
    /** Layer whose presence on the map tells that the overlay is displayed. */
    layerId: string
    add: (mapInstance: Map) => void | Promise<void>
    remove: (mapInstance: Map) => void
  }

  const overlayLayerHandlers: Record<OverlayLayer, OverlayLayerHandlers> = {
    [OverlayLayer.QPV]: {
      isVisible: showQPVLayer,
      layerId: "qpv-border",
      add: addQPVLayer,
      remove: removeQPVLayer
    },
    [OverlayLayer.CADASTRE]: {
      isVisible: showCadastreLayer,
      layerId: "cadastre-fill",
      add: addCadastreLayer,
      remove: removeCadastreLayer
    },
    [OverlayLayer.BOUNDARY]: {
      isVisible: showBoundaryLayer,
      layerId: "city-boundary",
      add: addBoundaryLayers,
      remove: removeBoundaryLayers
    },
    [OverlayLayer.PANORAMAX]: {
      isVisible: showPanoramaxLayer,
      layerId: PANORAMAX_PICTURES_LAYER,
      add: addPanoramaxLayer,
      remove: removePanoramaxLayer
    },
    [OverlayLayer.PUBLIC_BUILDINGS]: {
      isVisible: showPublicBuildingsLayer,
      layerId: PUBLIC_BUILDINGS_FILL_LAYER,
      add: addPublicBuildingsLayer,
      remove: removePublicBuildingsLayer
    },
    [OverlayLayer.NETWORKS]: {
      isVisible: showNetworksLayer,
      layerId: NETWORKS_FILL_LAYER,
      add: addNetworksLayer,
      remove: removeNetworksLayer
    }
  }

  const visibleOverlayLayers = computed(() =>
    Object.values(OverlayLayer).filter((layer) => overlayLayerHandlers[layer].isVisible.value)
  )

  const addVisibleOverlayLayers = (mapInstance: Map) => {
    Object.values(overlayLayerHandlers).forEach(({ isVisible, add }) => {
      if (isVisible.value) {
        add(mapInstance)
      }
    })
  }

  const removeOverlayLayers = (mapInstance: Map) => {
    Object.values(overlayLayerHandlers).forEach(({ layerId, remove }) => {
      if (mapInstance.getLayer(layerId)) {
        remove(mapInstance)
      }
    })
  }

  const initMap = (
    mapId: string,
    initialDatatype: DataType,
    initialDisplayState: MapDisplayState
  ) => {
    const {
      filters: initialFilters,
      mapStyle,
      overlayLayers,
      publicBuildingCategories,
      networks
    } = initialDisplayState
    selectedDataType.value = initialDatatype
    selectedMapStyle.value = mapStyle
    Object.values(OverlayLayer).forEach((layer) => {
      overlayLayerHandlers[layer].isVisible.value = overlayLayers.includes(layer)
    })
    selectedPublicBuildingCategories.value =
      publicBuildingCategories ?? ALL_PUBLIC_BUILDING_CATEGORIES
    selectedNetworks.value = networks ?? ALL_NETWORKS
    setFilteredValues(initialFilters)
    clearCadastreSelection()
    clearPanoramaxSelection()
    clearPublicBuildingSelection()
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
      for (const key of Object.keys(layerInteractions.value)) {
        if (key.startsWith(`${mapId}:`)) delete layerInteractions.value[key]
      }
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

    if (
      map.getLayer(PANORAMAX_PICTURES_LAYER) &&
      map.queryRenderedFeatures([e.point.x, e.point.y], { layers: [PANORAMAX_PICTURES_LAYER] })
        .length > 0
    ) {
      return
    }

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
    showQPVLayer,
    toggleQPVLayer,
    showBoundaryLayer,
    toggleBoundaryLayer,
    showCadastreLayer,
    toggleCadastreLayer,
    selectedCadastreParcel,
    clearCadastreSelection,
    showPanoramaxLayer,
    togglePanoramaxLayer,
    visibleOverlayLayers,
    selectedPanoramaxPicture,
    clearPanoramaxSelection,
    showPublicBuildingsLayer,
    togglePublicBuildingsLayer,
    selectedPublicBuildingCategories,
    togglePublicBuildingCategory,
    selectedPublicBuilding,
    clearPublicBuildingSelection,
    showNetworksLayer,
    toggleNetworksLayer,
    selectedNetworks,
    zoomInAtLeastTo,
    toggleNetwork,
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
