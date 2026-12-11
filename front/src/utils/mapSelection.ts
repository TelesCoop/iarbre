import type {
  AddLayerObject,
  DataDrivenPropertyValueSpecification,
  GeoJSONSource,
  Map
} from "maplibre-gl"
import { getTerraDrawBeforeId } from "@/utils/mapTerraDraw"
import { removeLayersAndSources } from "@/utils/mapIds"
import {
  QPV_BORDER_COLOR,
  QPV_CASING_COLOR,
  QPV_CASING_OPACITY,
  QPV_CASING_WIDTH
} from "@/utils/mapLayers"

// fill-extrusion has no stroke/outline paint property. To fake one, turn each
// edge of the polygon into a thin quad straddling that edge, then render all
// the quads as their own white fill-extrusion layer at the tile's height: a
// ring of thin vertical walls around the tile, with no flat top to read as a cap.
export const METERS_PER_DEGREE_LAT = 111320

const metersToDegrees = (meters: number, lat: number) => ({
  lat: meters / METERS_PER_DEGREE_LAT,
  lng: meters / (METERS_PER_DEGREE_LAT * Math.cos((lat * Math.PI) / 180))
})

export const buildSelectionWallPolygons = (
  geometry: { type: string; coordinates: any },
  halfWidthMeters: number
): number[][][][] => {
  const rings: number[][][] =
    geometry.type === "Polygon"
      ? geometry.coordinates
      : geometry.type === "MultiPolygon"
        ? geometry.coordinates.flat()
        : []

  const quads: number[][][][] = []

  for (const ring of rings) {
    for (let i = 0; i < ring.length - 1; i++) {
      const [lng1, lat1] = ring[i]
      const [lng2, lat2] = ring[i + 1]
      const latRef = (lat1 + lat2) / 2
      const lngPerMeter = 1 / (METERS_PER_DEGREE_LAT * Math.cos((latRef * Math.PI) / 180))
      const latPerMeter = 1 / METERS_PER_DEGREE_LAT

      const dx = (lng2 - lng1) / lngPerMeter
      const dy = (lat2 - lat1) / latPerMeter
      const length = Math.hypot(dx, dy)
      if (length === 0) continue

      const nx = (-dy / length) * halfWidthMeters
      const ny = (dx / length) * halfWidthMeters
      const offsetLng = nx * lngPerMeter
      const offsetLat = ny * latPerMeter

      const p1a = [lng1 + offsetLng, lat1 + offsetLat]
      const p2a = [lng2 + offsetLng, lat2 + offsetLat]
      const p2b = [lng2 - offsetLng, lat2 - offsetLat]
      const p1b = [lng1 - offsetLng, lat1 - offsetLat]

      quads.push([[p1a, p2a, p2b, p1b, p1a]])
    }
  }

  return quads
}

/** Replace the data of a GeoJSON source, adding the source and its layers the first time. */
const setGeoJSON = (
  map: Map,
  sourceId: string,
  data: GeoJSON.GeoJSON,
  layers: AddLayerObject[],
  beforeId?: string
) => {
  const source = map.getSource<GeoJSONSource>(sourceId)
  if (source) {
    source.setData(data)
    return
  }
  map.addSource(sourceId, { type: "geojson", data })
  layers.forEach((layer) => map.addLayer(layer, beforeId))
}

const SELECTION_SOURCE = "ifb-selection-source"
const SELECTION_WALL_LAYER = "ifb-selection-wall-layer"
const SELECTION_OUTLINE_LAYER = "ifb-selection-outline-layer"
const SELECTION_WALL_HALF_WIDTH_M = 1

export const clearSelectionHighlight = (map: Map) =>
  removeLayersAndSources(map, [SELECTION_WALL_LAYER, SELECTION_OUTLINE_LAYER], [SELECTION_SOURCE])

/**
 * White outline around the selected tile, drawn from its stored geometry: a line in 2D,
 * thin walls at the tile height in 3D (when `extrusionHeight` is given).
 */
export const highlightSelection = (
  map: Map,
  selection: { geometry: any; properties: Record<string, any> } | null,
  extrusionHeight?: DataDrivenPropertyValueSpecification<number>
) => {
  clearSelectionHighlight(map)
  if (!selection?.geometry) return

  if (!extrusionHeight) {
    setGeoJSON(
      map,
      SELECTION_SOURCE,
      { type: "Feature", geometry: selection.geometry, properties: {} },
      [
        {
          id: SELECTION_OUTLINE_LAYER,
          type: "line",
          source: SELECTION_SOURCE,
          paint: { "line-color": "#FFFFFF", "line-width": 4 }
        }
      ],
      getTerraDrawBeforeId(map)
    )
    return
  }

  const walls: GeoJSON.FeatureCollection = {
    type: "FeatureCollection",
    features: buildSelectionWallPolygons(selection.geometry, SELECTION_WALL_HALF_WIDTH_M).map(
      (coordinates) => ({
        type: "Feature",
        geometry: { type: "Polygon", coordinates },
        properties: { ...selection.properties }
      })
    )
  }
  setGeoJSON(
    map,
    SELECTION_SOURCE,
    walls,
    [
      {
        id: SELECTION_WALL_LAYER,
        type: "fill-extrusion",
        source: SELECTION_SOURCE,
        paint: {
          "fill-extrusion-color": "#FFFFFF",
          "fill-extrusion-height": extrusionHeight,
          "fill-extrusion-base": 0,
          "fill-extrusion-opacity": 1,
          "fill-extrusion-vertical-gradient": false
        }
      }
    ],
    getTerraDrawBeforeId(map)
  )
}

const CLICK_MARKER_SOURCE = "ifb-click-square-source"
const CLICK_MARKER_CASING_LAYER = "ifb-click-marker-casing-layer"
const CLICK_MARKER_LAYER = "ifb-click-square-layer"
const IFB_CLICK_CIRCLE_SOURCE = "ifb-click-circle-source"
const IFB_CLICK_CIRCLE_LAYER = "ifb-click-circle-layer"
const IFB_CIRCLE_RADIUS_M = 500
const IFB_CIRCLE_STEPS = 64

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

const markerLine = (id: string, color: string, width: number): AddLayerObject => ({
  id,
  type: "line",
  source: CLICK_MARKER_SOURCE,
  layout: { "line-cap": "round" },
  paint: { "line-color": color, "line-width": width, "line-opacity": QPV_CASING_OPACITY }
})

export const hasClickMarker = (map: Map) => Boolean(map.getLayer(CLICK_MARKER_LAYER))

export const drawClickMarker = (
  map: Map,
  lat: number,
  lng: number,
  shape: ClickMarkerShape,
  withCircle = true
) => {
  const { halfSizeM, width, casingWidth } = CLICK_MARKER_STYLES[shape]
  const offset = metersToDegrees(halfSizeM(map, lat), lat)
  const geometry: GeoJSON.Geometry =
    shape === "square"
      ? {
          type: "Polygon",
          coordinates: [
            [
              [lng - offset.lng, lat - offset.lat],
              [lng + offset.lng, lat - offset.lat],
              [lng + offset.lng, lat + offset.lat],
              [lng - offset.lng, lat + offset.lat],
              [lng - offset.lng, lat - offset.lat]
            ]
          ]
        }
      : {
          type: "MultiLineString",
          coordinates: [
            [
              [lng - offset.lng, lat],
              [lng + offset.lng, lat]
            ],
            [
              [lng, lat - offset.lat],
              [lng, lat + offset.lat]
            ]
          ]
        }
  setGeoJSON(map, CLICK_MARKER_SOURCE, { type: "Feature", geometry, properties: {} }, [
    markerLine(CLICK_MARKER_CASING_LAYER, QPV_BORDER_COLOR, casingWidth),
    markerLine(CLICK_MARKER_LAYER, QPV_CASING_COLOR, width)
  ])

  if (!withCircle) return

  const radius = metersToDegrees(IFB_CIRCLE_RADIUS_M, lat)
  const circleCoords = Array.from({ length: IFB_CIRCLE_STEPS + 1 }, (_, i) => {
    const angle = (i * 2 * Math.PI) / IFB_CIRCLE_STEPS
    return [lng + radius.lng * Math.cos(angle), lat + radius.lat * Math.sin(angle)]
  })
  setGeoJSON(
    map,
    IFB_CLICK_CIRCLE_SOURCE,
    { type: "Feature", geometry: { type: "Polygon", coordinates: [circleCoords] }, properties: {} },
    [
      {
        id: IFB_CLICK_CIRCLE_LAYER,
        type: "line",
        source: IFB_CLICK_CIRCLE_SOURCE,
        paint: { "line-color": "#FFFFFF", "line-width": 2 }
      }
    ]
  )
  console.info("cypress: IFB click square drawn")
}

export const removeClickMarker = (map: Map) => {
  if (!hasClickMarker(map)) return
  removeLayersAndSources(
    map,
    [CLICK_MARKER_CASING_LAYER, CLICK_MARKER_LAYER, IFB_CLICK_CIRCLE_LAYER],
    [CLICK_MARKER_SOURCE, IFB_CLICK_CIRCLE_SOURCE]
  )
  console.info("cypress: IFB click square removed")
}
