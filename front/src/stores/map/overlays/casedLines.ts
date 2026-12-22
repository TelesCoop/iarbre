import type { LineLayerSpecification } from "maplibre-gl"
import { getQPVData } from "@/services/qpvService"
import { getCityBoundaries } from "@/services/boundaryService"
import {
  CITY_BORDER_COLOR,
  CITY_BORDER_OPACITY,
  CITY_BORDER_WIDTH,
  CITY_CASING_COLOR,
  CITY_CASING_OPACITY,
  CITY_CASING_WIDTH,
  QPV_BORDER_COLOR,
  QPV_BORDER_OPACITY,
  QPV_BORDER_WIDTH,
  QPV_CASING_COLOR,
  QPV_CASING_OPACITY,
  QPV_CASING_WIDTH
} from "@/utils/mapLayers"
import { defineOverlay, geojsonSource } from "./defineOverlay"

type LinePaint = Pick<
  NonNullable<LineLayerSpecification["paint"]>,
  "line-color" | "line-width" | "line-opacity"
>

interface CasedLineOverlaySpec {
  name: string
  sourceId: string
  casingId: string
  lineId: string
  fetchData: () => Promise<GeoJSON.GeoJSON | null>
  casing: LinePaint
  line: LinePaint
}

/** GeoJSON outlines drawn over a white casing, so the coloured line stays legible on any basemap. */
const casedLineOverlay = ({
  sourceId,
  casingId,
  lineId,
  casing,
  line,
  ...spec
}: CasedLineOverlaySpec) =>
  defineOverlay({
    name: spec.name,
    sourceId,
    source: geojsonSource(spec.fetchData),
    layers: [
      { id: casingId, type: "line", source: sourceId, paint: casing },
      { id: lineId, type: "line", source: sourceId, paint: line }
    ]
  })

export const useQPVOverlay = () =>
  casedLineOverlay({
    name: "QPV",
    sourceId: "qpv-source",
    casingId: "qpv-border-casing",
    lineId: "qpv-border",
    fetchData: getQPVData,
    casing: {
      "line-color": QPV_CASING_COLOR,
      "line-width": QPV_CASING_WIDTH,
      "line-opacity": QPV_CASING_OPACITY
    },
    line: {
      "line-color": QPV_BORDER_COLOR,
      "line-width": QPV_BORDER_WIDTH,
      "line-opacity": QPV_BORDER_OPACITY
    }
  })

export const useBoundaryOverlay = () =>
  casedLineOverlay({
    name: "city boundary",
    sourceId: "city-boundary-source",
    casingId: "city-boundary-border-casing",
    lineId: "city-boundary",
    fetchData: getCityBoundaries,
    casing: {
      "line-color": CITY_CASING_COLOR,
      "line-width": CITY_CASING_WIDTH,
      "line-opacity": CITY_CASING_OPACITY
    },
    line: {
      "line-color": CITY_BORDER_COLOR,
      "line-width": CITY_BORDER_WIDTH,
      "line-opacity": CITY_BORDER_OPACITY
    }
  })
