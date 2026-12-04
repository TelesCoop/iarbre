/**
 * Minimal Web Mercator (EPSG:3857) helpers used to compose static maps:
 * a WMS image requested in EPSG:3857 and an SVG overlay sharing its frame.
 */

/** [west, south, east, north] in degrees (WGS84) or metres (Web Mercator) */
export type Bbox = [number, number, number, number]
export type Position = [number, number]

const EARTH_RADIUS_M = 6378137
const MAX_LATITUDE = 85.05112878

export function lonLatToWebMercator([lon, lat]: Position): Position {
  const clampedLat = Math.max(-MAX_LATITUDE, Math.min(MAX_LATITUDE, lat))
  const x = (lon * Math.PI * EARTH_RADIUS_M) / 180
  const y = EARTH_RADIUS_M * Math.log(Math.tan(Math.PI / 4 + (clampedLat * Math.PI) / 360))
  return [x, y]
}

export function webMercatorToLonLat([x, y]: Position): Position {
  const lon = (x / EARTH_RADIUS_M) * (180 / Math.PI)
  const lat = (2 * Math.atan(Math.exp(y / EARTH_RADIUS_M)) - Math.PI / 2) * (180 / Math.PI)
  return [lon, lat]
}

export function bboxToWebMercator(bbox: Bbox): Bbox {
  const [west, south] = lonLatToWebMercator([bbox[0], bbox[1]])
  const [east, north] = lonLatToWebMercator([bbox[2], bbox[3]])
  return [west, south, east, north]
}

/**
 * Grow a bbox so that it has the given width/height ratio, keeping its centre,
 * after adding `padding` (a fraction of the larger side) around it.
 */
export function fitBbox(bbox: Bbox, aspectRatio: number, padding = 0.1): Bbox {
  const [west, south, east, north] = bbox
  const centerX = (west + east) / 2
  const centerY = (south + north) / 2
  const pad = Math.max(east - west, north - south) * padding
  let width = east - west + 2 * pad
  let height = north - south + 2 * pad
  if (width / height > aspectRatio) {
    height = width / aspectRatio
  } else {
    width = height * aspectRatio
  }
  return [centerX - width / 2, centerY - height / 2, centerX + width / 2, centerY + height / 2]
}

/**
 * SVG path of a (Multi)Polygon, one sub-path per ring. `project` maps a
 * WGS84 position to the SVG coordinate system (y already flipped if needed).
 */
export function geometryToSvgPath(
  geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon,
  project: (position: Position) => Position
): string {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates
  return polygons
    .flat()
    .map((ring) => {
      const points = ring.map((position) => {
        const [x, y] = project(position as Position)
        return `${x.toFixed(1)} ${y.toFixed(1)}`
      })
      return `M${points.join("L")}Z`
    })
    .join("")
}
