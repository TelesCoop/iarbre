import { ref } from "vue"
import type { DataDrivenPropertyValueSpecification, Map, MapLayerMouseEvent } from "maplibre-gl"
import { getFullBaseApiUrl } from "@/api"
import { MAX_ZOOM, MIN_ZOOM } from "@/utils/constants"
import {
  CADASTRE_BORDER_OPACITY,
  CADASTRE_BORDER_WIDTH,
  CADASTRE_COLOR,
  CADASTRE_DEFAULT_FILL_OPACITY,
  CADASTRE_SELECTED_BORDER_OPACITY,
  CADASTRE_SELECTED_BORDER_WIDTH,
  CADASTRE_SELECTED_FILL_OPACITY
} from "@/utils/mapLayers"
import { hasRenderedFeatureAt } from "@/utils/mapInteractions"
import { defineOverlay } from "./defineOverlay"

const SOURCE_ID = "cadastre-source"
const SOURCE_LAYER = "cadastre--cadastre"
const FILL_LAYER = "cadastre-fill"
const BORDER_LAYER = "cadastre-border"

export interface CadastreParcel {
  parcelId: string
  section: string
  numero: string
  surface: number | null
}

/** Highlight a parcel, or reset every parcel to the default style when `parcelId` is null. */
const highlightParcel = (map: Map, parcelId: string | null) => {
  if (!map.getLayer(FILL_LAYER)) return
  const selectedOr = (
    selected: number,
    fallback: number
  ): DataDrivenPropertyValueSpecification<number> =>
    parcelId === null ? fallback : ["match", ["get", "parcel_id"], parcelId, selected, fallback]
  map.setPaintProperty(
    FILL_LAYER,
    "fill-opacity",
    selectedOr(CADASTRE_SELECTED_FILL_OPACITY, CADASTRE_DEFAULT_FILL_OPACITY)
  )
  map.setPaintProperty(
    BORDER_LAYER,
    "line-width",
    selectedOr(CADASTRE_SELECTED_BORDER_WIDTH, CADASTRE_BORDER_WIDTH)
  )
  map.setPaintProperty(
    BORDER_LAYER,
    "line-opacity",
    selectedOr(CADASTRE_SELECTED_BORDER_OPACITY, CADASTRE_BORDER_OPACITY)
  )
}

interface CadastreOverlayOptions {
  mapInstances: () => Map[]
  /** Layers drawn above the parcels whose clicks take precedence. */
  priorityLayerIds: string[]
  onParcelSelected: () => void
}

export const useCadastreOverlay = ({
  mapInstances,
  priorityLayerIds,
  onParcelSelected
}: CadastreOverlayOptions) => {
  const selectedCadastreParcel = ref<CadastreParcel | null>(null)

  const onClick = (map: Map, e: MapLayerMouseEvent) => {
    if (!e.features || e.features.length === 0) return
    if (hasRenderedFeatureAt(map, e.point, priorityLayerIds)) return
    onParcelSelected()

    const featureProps = e.features[0].properties
    selectedCadastreParcel.value = {
      parcelId: featureProps.parcel_id ?? "",
      section: featureProps.section ?? "",
      numero: featureProps.numero ?? "",
      surface: featureProps.surface ?? null
    }
    highlightParcel(map, featureProps.parcel_id ?? null)
  }

  const overlay = defineOverlay({
    name: "cadastre",
    sourceId: SOURCE_ID,
    source: () => ({
      type: "vector",
      tiles: [`${getFullBaseApiUrl()}/tiles/cadastre/cadastre/{z}/{x}/{y}.mvt`],
      minzoom: MIN_ZOOM,
      maxzoom: MAX_ZOOM - 1
    }),
    layers: [
      {
        id: FILL_LAYER,
        type: "fill",
        source: SOURCE_ID,
        "source-layer": SOURCE_LAYER,
        paint: {
          "fill-color": CADASTRE_COLOR,
          "fill-opacity": 0.0
        }
      },
      {
        id: BORDER_LAYER,
        type: "line",
        source: SOURCE_ID,
        "source-layer": SOURCE_LAYER,
        paint: {
          "line-color": CADASTRE_COLOR,
          "line-width": CADASTRE_BORDER_WIDTH,
          "line-opacity": CADASTRE_BORDER_OPACITY
        }
      }
    ],
    clickableLayerIds: [FILL_LAYER],
    onClick,
    onRemoved: () => {
      selectedCadastreParcel.value = null
    }
  })

  const clearCadastreSelection = () => {
    if (!selectedCadastreParcel.value) return
    selectedCadastreParcel.value = null
    mapInstances().forEach((map) => highlightParcel(map, null))
  }

  return { overlay, selectedCadastreParcel, clearCadastreSelection }
}
