import { ref, watch } from "vue"
import type { ExpressionSpecification, FilterSpecification, Map } from "maplibre-gl"
import {
  getPublicBuildingsData,
  type PublicBuildingProperties
} from "@/services/publicBuildingService"
import { ALL_PUBLIC_BUILDING_CATEGORIES, PublicBuildingCategory, SelectionMode } from "@/utils/enum"
import {
  PUBLIC_BUILDING_BORDER_WIDTH,
  PUBLIC_BUILDING_CIRCLE_RADIUS,
  PUBLIC_BUILDING_CIRCLE_STROKE_COLOR,
  PUBLIC_BUILDING_CIRCLE_STROKE_WIDTH,
  PUBLIC_BUILDING_COLORS,
  PUBLIC_BUILDING_FILL_OPACITY,
  PUBLIC_BUILDING_SELECTED_BORDER_WIDTH,
  PUBLIC_BUILDING_SELECTED_CIRCLE_RADIUS
} from "@/utils/mapLayers"
import { toggleValue } from "@/utils/array"
import { defineOverlay, geojsonSource, type OverlayContext } from "./defineOverlay"

const SOURCE_ID = "public-buildings-source"
const FILL_LAYER = "public-buildings-fill"
const BORDER_LAYER = "public-buildings-border"
const POINT_LAYER = "public-buildings-point"
export const PUBLIC_BUILDINGS_CLICKABLE_LAYERS = [FILL_LAYER, POINT_LAYER]

const publicBuildingColor = [
  "match",
  ["get", "category"],
  ...Object.entries(PUBLIC_BUILDING_COLORS).flat(),
  PUBLIC_BUILDING_COLORS[PublicBuildingCategory.ADMINISTRATIF]
] as unknown as ExpressionSpecification

interface PublicBuildingsOverlayOptions extends OverlayContext {
  onBuildingSelected: () => void
}

export const usePublicBuildingsOverlay = ({
  mapInstances,
  selectionMode,
  onBuildingSelected
}: PublicBuildingsOverlayOptions) => {
  const selectedPublicBuildingCategories = ref<PublicBuildingCategory[]>(
    ALL_PUBLIC_BUILDING_CATEGORIES
  )
  const selectedPublicBuilding = ref<(PublicBuildingProperties & { id: number }) | null>(null)

  const applyPublicBuildingFilters = (map: Map) => {
    if (!map.getLayer(FILL_LAYER)) return
    const filter = (geometryTypes: string[]): FilterSpecification => [
      "all",
      ["in", ["geometry-type"], ["literal", geometryTypes]],
      ["in", ["get", "category"], ["literal", selectedPublicBuildingCategories.value]]
    ]
    map.setFilter(FILL_LAYER, filter(["Polygon", "MultiPolygon"]))
    map.setFilter(BORDER_LAYER, filter(["Polygon", "MultiPolygon"]))
    map.setFilter(POINT_LAYER, filter(["Point"]))
  }

  const highlightPublicBuilding = (map: Map, featureId: number | null) => {
    if (!map.getLayer(BORDER_LAYER)) return
    const isSelected: ExpressionSpecification = ["==", ["id"], featureId ?? -1]
    map.setPaintProperty(BORDER_LAYER, "line-width", [
      "case",
      isSelected,
      PUBLIC_BUILDING_SELECTED_BORDER_WIDTH,
      PUBLIC_BUILDING_BORDER_WIDTH
    ])
    map.setPaintProperty(POINT_LAYER, "circle-radius", [
      "case",
      isSelected,
      PUBLIC_BUILDING_SELECTED_CIRCLE_RADIUS,
      PUBLIC_BUILDING_CIRCLE_RADIUS
    ])
  }

  let publicBuildingsRequest: ReturnType<typeof getPublicBuildingsData> | null = null
  const fetchPublicBuildings = async () => {
    publicBuildingsRequest ??= getPublicBuildingsData()
    const data = await publicBuildingsRequest
    if (!data) publicBuildingsRequest = null
    return data
  }

  watch(
    () => selectedPublicBuilding.value?.id ?? null,
    (featureId) => {
      for (const map of mapInstances()) {
        highlightPublicBuilding(map, featureId)
      }
    }
  )

  const overlay = defineOverlay({
    name: "public buildings",
    sourceId: SOURCE_ID,
    source: geojsonSource(fetchPublicBuildings),
    layers: [
      {
        id: FILL_LAYER,
        type: "fill",
        source: SOURCE_ID,
        paint: {
          "fill-color": publicBuildingColor,
          "fill-opacity": PUBLIC_BUILDING_FILL_OPACITY
        }
      },
      {
        id: BORDER_LAYER,
        type: "line",
        source: SOURCE_ID,
        paint: {
          "line-color": publicBuildingColor,
          "line-width": PUBLIC_BUILDING_BORDER_WIDTH
        }
      },
      {
        id: POINT_LAYER,
        type: "circle",
        source: SOURCE_ID,
        paint: {
          "circle-color": publicBuildingColor,
          "circle-radius": PUBLIC_BUILDING_CIRCLE_RADIUS,
          "circle-stroke-color": PUBLIC_BUILDING_CIRCLE_STROKE_COLOR,
          "circle-stroke-width": PUBLIC_BUILDING_CIRCLE_STROKE_WIDTH
        }
      }
    ],
    clickableLayerIds: PUBLIC_BUILDINGS_CLICKABLE_LAYERS,
    onClick: (_map, e) => {
      if (selectionMode.value !== SelectionMode.POINT) return
      const feature = e.features?.[0]
      if (!feature) return
      onBuildingSelected()
      selectedPublicBuilding.value = {
        id: feature.id as number,
        ...(feature.properties as PublicBuildingProperties)
      }
    },
    onAdded: (map) => {
      applyPublicBuildingFilters(map)
      highlightPublicBuilding(map, selectedPublicBuilding.value?.id ?? null)
    }
  })

  const clearPublicBuildingSelection = () => {
    selectedPublicBuilding.value = null
  }

  const togglePublicBuildingCategory = (category: PublicBuildingCategory) => {
    selectedPublicBuildingCategories.value = toggleValue(
      selectedPublicBuildingCategories.value,
      category
    )

    if (
      selectedPublicBuilding.value &&
      !selectedPublicBuildingCategories.value.includes(selectedPublicBuilding.value.category)
    ) {
      clearPublicBuildingSelection()
    }

    mapInstances().forEach(applyPublicBuildingFilters)
  }

  return {
    overlay,
    selectedPublicBuildingCategories,
    selectedPublicBuilding,
    clearPublicBuildingSelection,
    togglePublicBuildingCategory
  }
}
