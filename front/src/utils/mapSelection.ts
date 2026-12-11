import { Map, type DataDrivenPropertyValueSpecification, type GeoJSONSource } from "maplibre-gl"
import { getTerraDrawBeforeId } from "@/utils/mapTerraDraw"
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

const SELECTION_WALL_SOURCE = "ifb-selection-wall-source"
const SELECTION_WALL_LAYER = "ifb-selection-wall-layer"
const SELECTION_WALL_HALF_WIDTH_M = 1

export const showSelectionWall3D = (
  map: Map,
  geometry: any,
  properties: Record<string, any>,
  heightExpression: DataDrivenPropertyValueSpecification<number>
) => {
  if (!geometry) return

  const wallCollection = {
    type: "FeatureCollection" as const,
    features: buildSelectionWallPolygons(geometry, SELECTION_WALL_HALF_WIDTH_M).map(
      (coordinates) => ({
        type: "Feature" as const,
        geometry: { type: "Polygon" as const, coordinates },
        properties: { ...properties }
      })
    )
  }

  map.addSource(SELECTION_WALL_SOURCE, { type: "geojson", data: wallCollection })
  map.addLayer(
    {
      id: SELECTION_WALL_LAYER,
      type: "fill-extrusion",
      source: SELECTION_WALL_SOURCE,
      paint: {
        "fill-extrusion-color": "#FFFFFF",
        "fill-extrusion-height": heightExpression,
        "fill-extrusion-base": 0,
        "fill-extrusion-opacity": 1,
        "fill-extrusion-vertical-gradient": false
      }
    },
    getTerraDrawBeforeId(map)
  )
}

export const clearSelectionWall3D = (map: Map) => {
  if (map.getLayer(SELECTION_WALL_LAYER)) {
    map.removeLayer(SELECTION_WALL_LAYER)
  }
  if (map.getSource(SELECTION_WALL_SOURCE)) {
    map.removeSource(SELECTION_WALL_SOURCE)
  }
}

const SELECTION_OUTLINE_SOURCE = "ifb-selection-outline-source"
const SELECTION_OUTLINE_LAYER = "ifb-selection-outline-layer"

// Draws the white outline around a selected 2D tile, straight from its
// stored geometry (own source + layer, same idea as the 3D wall above).
export const showSelectionOutline2D = (map: Map, geometry: any) => {
  if (!geometry) return

  const outline = { type: "Feature" as const, geometry, properties: {} }

  map.addSource(SELECTION_OUTLINE_SOURCE, { type: "geojson", data: outline })
  map.addLayer(
    {
      id: SELECTION_OUTLINE_LAYER,
      type: "line",
      source: SELECTION_OUTLINE_SOURCE,
      paint: {
        "line-color": "#FFFFFF",
        "line-width": 4
      }
    },
    getTerraDrawBeforeId(map)
  )
}

export const clearSelectionOutline2D = (map: Map) => {
  if (map.getLayer(SELECTION_OUTLINE_LAYER)) {
    map.removeLayer(SELECTION_OUTLINE_LAYER)
  }
  if (map.getSource(SELECTION_OUTLINE_SOURCE)) {
    map.removeSource(SELECTION_OUTLINE_SOURCE)
  }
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

export const hasClickMarker = (map: Map) => Boolean(map.getLayer(CLICK_MARKER_LAYER))

export const drawClickMarker = (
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

export const removeClickMarker = (map: Map) => {
  if (!hasClickMarker(map)) return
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
