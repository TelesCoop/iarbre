import type {
  AddLayerObject,
  DataDrivenPropertyValueSpecification,
  SourceSpecification
} from "maplibre-gl"
import { getAppApiUrl, getPublicApiUrl } from "@/api"
import { MIN_ZOOM } from "@/utils/constants"
import { DataType, GeoLevel } from "@/utils/enum"
import { VULNERABILITY_COLOR_MAP, VulnerabilityMode } from "@/utils/vulnerability"
import { PLANTABILITY_COLOR_MAP } from "@/utils/plantability"
import {
  BIOSPHERE_CLASSES,
  BIOSPHERE_DETAIL_CLASSES,
  BIOSPHERE_DETAIL_ZOOM,
  toColorMap
} from "@/utils/biosphere_functional_integrity"
import { generateBivariateColorExpression } from "@/utils/plantability_vulnerability"
import { CLIMATE_ZONE_MAP_COLOR_MAP } from "@/utils/climateZone"
import {
  VEGESTRATE_COLOR_MAP,
  VEGESTRATE_HEIGHT_MAP,
  buildElevationColorRamp,
  type HeightRange
} from "@/utils/vegetation"
import {
  HOURLY_RASTERS,
  HOURLY_RASTER_OPACITY,
  buildColorRamp,
  buildTileUrl,
  type Hour,
  type HourlyRaster
} from "@/utils/hourlyRaster"
import {
  PLANTABILITY_2026_GRIDS,
  plantability2026TileUrl,
  rasterClasses
} from "@/utils/plantability2026"

/** Display settings the main data layer and its source depend on. */
export interface DataLayerOptions {
  use3D: boolean
  showVegestrateHeight: boolean
  vegestrateHeightRanges: HeightRange[]
  filteredValues: (number | string)[]
  vulnerabilityMode: VulnerabilityMode
  rasterHour: Hour
  rasterYear: number
}

const HEIGHT_MULTIPLIER = 15

// reference https://docs.mapbox.com/style-spec/reference/expressions
const fillColorExpressions = (vulnerabilityMode: VulnerabilityMode) => ({
  [DataType.PLANTABILITY]: ["match", ["get", "indice"], ...PLANTABILITY_COLOR_MAP],
  [DataType.VULNERABILITY]: [
    "match",
    ["get", `indice_${vulnerabilityMode}`],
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
  [DataType.PLANTABILITY_VULNERABILITY]: generateBivariateColorExpression(vulnerabilityMode),
  [DataType.VEGESTRATE]: ["match", ["get", "indice"], ...VEGESTRATE_COLOR_MAP]
})

const extrusionHeightExpressions = (vulnerabilityMode: VulnerabilityMode) => ({
  [DataType.PLANTABILITY]: ["*", ["get", "indice"], HEIGHT_MULTIPLIER],
  [DataType.VULNERABILITY]: ["*", ["get", `indice_${vulnerabilityMode}`], HEIGHT_MULTIPLIER],
  [DataType.CLIMATE_ZONE]: ["*", ["get", "indice"], HEIGHT_MULTIPLIER],
  [DataType.PLANTABILITY_VULNERABILITY]: ["*", ["get", "indice"], HEIGHT_MULTIPLIER],
  [DataType.VEGESTRATE]: [
    "*",
    ["match", ["get", "indice"], ...VEGESTRATE_HEIGHT_MAP],
    HEIGHT_MULTIPLIER
  ],
  [DataType.BIOSPHERE_FUNCTIONAL_INTEGRITY]: ["*", ["get", "indice"], HEIGHT_MULTIPLIER / 100]
})

type VectorDataType = keyof ReturnType<typeof fillColorExpressions>

export const getFillColorExpression = (datatype: DataType, vulnerabilityMode: VulnerabilityMode) =>
  fillColorExpressions(vulnerabilityMode)[
    datatype as VectorDataType
  ] as DataDrivenPropertyValueSpecification<"ExpressionSpecification">

export const getExtrusionHeightExpression = (
  datatype: DataType,
  vulnerabilityMode: VulnerabilityMode
) =>
  extrusionHeightExpressions(vulnerabilityMode)[
    datatype as VectorDataType
  ] as DataDrivenPropertyValueSpecification<number>

const isVegestrateHeight = (datatype: DataType, options: DataLayerOptions) =>
  datatype === DataType.VEGESTRATE && options.showVegestrateHeight

/** Vector tiles of the bivariate layer are the plantability ones, coloured with the vulnerability. */
const tileDataType = (datatype: DataType) =>
  datatype === DataType.PLANTABILITY_VULNERABILITY ? DataType.PLANTABILITY : datatype

export const buildDataLayer = (
  datatype: DataType,
  geolevel: GeoLevel,
  layerId: string,
  sourceId: string,
  options: DataLayerOptions
): AddLayerObject => {
  const classes = rasterClasses(datatype)
  if (classes) {
    return {
      id: layerId,
      type: "color-relief",
      source: sourceId,
      paint: {
        "color-relief-opacity": HOURLY_RASTER_OPACITY,
        "color-relief-color": buildColorRamp(classes, options.filteredValues as number[]),
        resampling: "nearest"
      }
    }
  }

  if (isVegestrateHeight(datatype, options)) {
    return {
      id: layerId,
      type: "color-relief",
      source: sourceId,
      layout: {},
      paint: {
        "color-relief-opacity": 0.8,
        "color-relief-color": buildElevationColorRamp(options.vegestrateHeightRanges)
      }
    }
  }

  const sourceLayer = `${geolevel}--${tileDataType(datatype)}`
  const fillColor = getFillColorExpression(datatype, options.vulnerabilityMode)

  if (options.use3D) {
    return {
      id: layerId,
      type: "fill-extrusion",
      source: sourceId,
      "source-layer": sourceLayer,
      layout: {},
      paint: {
        "fill-extrusion-color": fillColor,
        "fill-extrusion-height": getExtrusionHeightExpression(datatype, options.vulnerabilityMode),
        "fill-extrusion-base": 0,
        "fill-extrusion-opacity": 0.7
      }
    }
  }

  return {
    id: layerId,
    type: "fill",
    source: sourceId,
    "source-layer": sourceLayer,
    layout: {},
    paint: {
      "fill-color": fillColor,
      "fill-opacity": 0.5,
      "fill-outline-color": "#00000000"
    }
  }
}

export const hourlyRasterTileUrl = (hourlyRaster: HourlyRaster, options: DataLayerOptions) =>
  buildTileUrl(getPublicApiUrl(), hourlyRaster, options.rasterHour, options.rasterYear)

export const buildDataSource = (
  datatype: DataType,
  geolevel: GeoLevel,
  options: DataLayerOptions
): SourceSpecification => {
  const plantability2026Grid = PLANTABILITY_2026_GRIDS[datatype]
  const hourlyRaster = HOURLY_RASTERS[datatype]
  const rasterTileUrl = plantability2026Grid
    ? plantability2026TileUrl(getAppApiUrl(), plantability2026Grid)
    : hourlyRaster
      ? hourlyRasterTileUrl(hourlyRaster, options)
      : isVegestrateHeight(datatype, options)
        ? `${getPublicApiUrl()}/tiles/vegetation-height/{z}/{x}/{y}.png?kind=raw`
        : null

  if (rasterTileUrl) {
    return {
      type: "raster-dem",
      encoding: "terrarium",
      tiles: [rasterTileUrl],
      tileSize: 256,
      minzoom: MIN_ZOOM
    }
  }

  return {
    type: "vector",
    tiles: [`${getPublicApiUrl()}/tiles/${geolevel}/${tileDataType(datatype)}/{z}/{x}/{y}.mvt`],
    minzoom: MIN_ZOOM
  }
}
