import { ref } from "vue"
import type { DataDrivenPropertyValueSpecification, Map } from "maplibre-gl"
import { getPicture, type PanoramaxPicture } from "maplibre-gl-panoramax"
import {
  PANORAMAX_API,
  PANORAMAX_PICTURES_LAYER,
  PANORAMAX_PICTURES_MIN_ZOOM,
  PANORAMAX_SEQUENCES_LAYER,
  PANORAMAX_SEQUENCES_MIN_ZOOM,
  PANORAMAX_SOURCE_ID,
  PANORAMAX_SOURCE_MAX_ZOOM
} from "@/utils/panoramax"
import {
  PANORAMAX_PICTURE_360_COLOR,
  PANORAMAX_PICTURE_FLAT_COLOR,
  PANORAMAX_PICTURE_OPACITY,
  PANORAMAX_PICTURE_STROKE_COLOR,
  PANORAMAX_PICTURE_STROKE_WIDTH,
  PANORAMAX_SELECTED_PICTURE_COLOR,
  PANORAMAX_SELECTED_PICTURE_STROKE_WIDTH,
  PANORAMAX_SEQUENCE_COLOR,
  PANORAMAX_SEQUENCE_OPACITY
} from "@/utils/mapLayers"
import { defineOverlay, type OverlayContext } from "./defineOverlay"

const pictureBaseColor: DataDrivenPropertyValueSpecification<string> = [
  "case",
  ["==", ["get", "type"], "equirectangular"],
  PANORAMAX_PICTURE_360_COLOR,
  PANORAMAX_PICTURE_FLAT_COLOR
]

const highlightPanoramaxPicture = (map: Map, pictureId: string | null) => {
  if (!map.getLayer(PANORAMAX_PICTURES_LAYER)) return

  map.setPaintProperty(
    PANORAMAX_PICTURES_LAYER,
    "circle-color",
    pictureId
      ? ([
          "match",
          ["get", "id"],
          pictureId,
          PANORAMAX_SELECTED_PICTURE_COLOR,
          pictureBaseColor
        ] as DataDrivenPropertyValueSpecification<string>)
      : pictureBaseColor
  )
  map.setPaintProperty(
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

export const usePanoramaxOverlay = ({ mapInstances }: OverlayContext) => {
  const selectedPanoramaxPicture = ref<PanoramaxPicture | null>(null)
  let pendingPanoramaxPictureId: string | null = null

  const overlay = defineOverlay({
    name: "panoramax",
    sourceId: PANORAMAX_SOURCE_ID,
    source: () => ({
      type: "vector",
      tiles: [`${PANORAMAX_API}/map/{z}/{x}/{y}.mvt`],
      minzoom: PANORAMAX_SEQUENCES_MIN_ZOOM,
      maxzoom: PANORAMAX_SOURCE_MAX_ZOOM
    }),
    layers: [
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
      {
        id: PANORAMAX_PICTURES_LAYER,
        type: "circle",
        source: PANORAMAX_SOURCE_ID,
        "source-layer": "pictures",
        minzoom: PANORAMAX_PICTURES_MIN_ZOOM,
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 17, 4, 22, 8],
          "circle-color": pictureBaseColor,
          "circle-stroke-color": PANORAMAX_PICTURE_STROKE_COLOR,
          "circle-stroke-width": PANORAMAX_PICTURE_STROKE_WIDTH,
          "circle-opacity": PANORAMAX_PICTURE_OPACITY
        }
      }
    ],
    clickableLayerIds: [PANORAMAX_PICTURES_LAYER],
    onClick: async (map, e) => {
      if (!e.features || e.features.length === 0) return

      const pictureId = e.features[0].properties.id
      if (!pictureId) return

      pendingPanoramaxPictureId = pictureId
      highlightPanoramaxPicture(map, pictureId)

      try {
        const picture = await getPicture(pictureId, PANORAMAX_API)
        if (pendingPanoramaxPictureId !== pictureId) return
        selectedPanoramaxPicture.value = picture
      } catch (error) {
        if (pendingPanoramaxPictureId !== pictureId) return
        console.error("Panoramax: could not load picture", pictureId, error)
        selectedPanoramaxPicture.value = null
        highlightPanoramaxPicture(map, null)
      }
    },
    onAdded: (map) => highlightPanoramaxPicture(map, selectedPanoramaxPicture.value?.id ?? null)
  })

  const clearPanoramaxSelection = () => {
    pendingPanoramaxPictureId = null
    selectedPanoramaxPicture.value = null
    mapInstances().forEach((map) => highlightPanoramaxPicture(map, null))
  }

  return { overlay, selectedPanoramaxPicture, clearPanoramaxSelection }
}
