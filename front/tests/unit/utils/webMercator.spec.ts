import { describe, expect, it } from "vitest"
import {
  bboxToWebMercator,
  fitBbox,
  geometryToSvgPath,
  lonLatToWebMercator,
  webMercatorToLonLat
} from "@/utils/webMercator"

describe("webMercator", () => {
  it("projects the origin and the antimeridian", () => {
    const [x0, y0] = lonLatToWebMercator([0, 0])
    expect(x0).toBeCloseTo(0, 5)
    expect(y0).toBeCloseTo(0, 5)
    const [x, y] = lonLatToWebMercator([180, 0])
    expect(x).toBeCloseTo(20037508.34, 0)
    expect(y).toBeCloseTo(0, 5)
  })

  it("projects Lyon near its known Web Mercator position", () => {
    const [x, y] = lonLatToWebMercator([4.8357, 45.764])
    expect(x).toBeCloseTo(538308, -2)
    expect(y).toBeCloseTo(5742632, -2)
  })

  it("inverts the projection", () => {
    const [lon, lat] = webMercatorToLonLat(lonLatToWebMercator([4.8357, 45.764]))
    expect(lon).toBeCloseTo(4.8357, 6)
    expect(lat).toBeCloseTo(45.764, 6)
  })

  it("projects a bbox corner by corner", () => {
    const [west, south, east, north] = bboxToWebMercator([4.68, 45.55, 5.08, 45.93])
    expect(west).toBeLessThan(east)
    expect(south).toBeLessThan(north)
    expect(west).toBeCloseTo(lonLatToWebMercator([4.68, 45.55])[0], 6)
  })

  it("fits a bbox to an aspect ratio around its centre", () => {
    const fitted = fitBbox([0, 0, 100, 100], 2, 0)
    expect(fitted).toEqual([-50, 0, 150, 100])
    const padded = fitBbox([0, 0, 100, 50], 2, 0.1)
    // padding is 10 % of the larger side on each edge, then the ratio is kept
    expect(padded[2] - padded[0]).toBeCloseTo(140)
    expect(padded[3] - padded[1]).toBeCloseTo(70)
    expect((padded[0] + padded[2]) / 2).toBeCloseTo(50)
    expect((padded[1] + padded[3]) / 2).toBeCloseTo(25)
  })

  it("builds one closed sub-path per ring", () => {
    const polygon: GeoJSON.Polygon = {
      type: "Polygon",
      coordinates: [
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 0]
        ]
      ]
    }
    const identity = ([x, y]: [number, number]): [number, number] => [x, y]
    expect(geometryToSvgPath(polygon, identity)).toBe("M0.0 0.0L1.0 0.0L1.0 1.0L0.0 0.0Z")
    const multi: GeoJSON.MultiPolygon = {
      type: "MultiPolygon",
      coordinates: [polygon.coordinates, polygon.coordinates]
    }
    expect(geometryToSvgPath(multi, identity).split("Z").filter(Boolean)).toHaveLength(2)
  })
})
