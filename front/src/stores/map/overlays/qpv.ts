import { getQPVData } from "@/services/qpvService"
import {
  QPV_BORDER_COLOR,
  QPV_BORDER_OPACITY,
  QPV_BORDER_WIDTH,
  QPV_CASING_COLOR,
  QPV_CASING_OPACITY,
  QPV_CASING_WIDTH
} from "@/utils/mapLayers"
import { defineOverlay, geojsonSource } from "./defineOverlay"

const SOURCE_ID = "qpv-source"

export const useQPVOverlay = () =>
  defineOverlay({
    name: "QPV",
    sourceId: SOURCE_ID,
    source: geojsonSource(getQPVData),
    layers: [
      // White casing drawn first so the coloured line stays legible on any basemap
      {
        id: "qpv-border-casing",
        type: "line",
        source: SOURCE_ID,
        paint: {
          "line-color": QPV_CASING_COLOR,
          "line-width": QPV_CASING_WIDTH,
          "line-opacity": QPV_CASING_OPACITY
        }
      },
      {
        id: "qpv-border",
        type: "line",
        source: SOURCE_ID,
        paint: {
          "line-color": QPV_BORDER_COLOR,
          "line-width": QPV_BORDER_WIDTH,
          "line-opacity": QPV_BORDER_OPACITY
        }
      }
    ]
  })
