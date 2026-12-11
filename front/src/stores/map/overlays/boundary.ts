import { getCityBoundaries } from "@/services/boundaryService"
import {
  CITY_BORDER_COLOR,
  CITY_BORDER_OPACITY,
  CITY_BORDER_WIDTH,
  CITY_CASING_COLOR,
  CITY_CASING_OPACITY,
  CITY_CASING_WIDTH
} from "@/utils/mapLayers"
import { defineOverlay, geojsonSource } from "./defineOverlay"

const SOURCE_ID = "city-boundary-source"

export const useBoundaryOverlay = () =>
  defineOverlay({
    name: "city boundary",
    sourceId: SOURCE_ID,
    source: geojsonSource(getCityBoundaries),
    layers: [
      // White casing drawn first so the coloured line stays legible on any basemap
      {
        id: "city-boundary-border-casing",
        type: "line",
        source: SOURCE_ID,
        paint: {
          "line-color": CITY_CASING_COLOR,
          "line-width": CITY_CASING_WIDTH,
          "line-opacity": CITY_CASING_OPACITY
        }
      },
      {
        id: "city-boundary",
        type: "line",
        source: SOURCE_ID,
        paint: {
          "line-color": CITY_BORDER_COLOR,
          "line-width": CITY_BORDER_WIDTH,
          "line-opacity": CITY_BORDER_OPACITY
        }
      }
    ]
  })
