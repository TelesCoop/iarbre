import { ref, watch, type Ref } from "vue"
import type { ExpressionSpecification, FilterSpecification, Map } from "maplibre-gl"
import {
  getPublicBuildingsData,
  type PublicBuildingProperties
} from "@/services/publicBuildingService"
import { ALL_PUBLIC_BUILDING_CATEGORIES, PublicBuildingCategory } from "@/utils/enum"
import {
  PUBLIC_BUILDING_BORDER_COLOR,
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
import { PUBLIC_BUILDINGS_FILL_LAYER, PUBLIC_BUILDINGS_POINT_LAYER } from "@/utils/mapIds"
import { defineOverlay, geojsonSource } from "./defineOverlay"

const SOURCE_ID = "public-buildings-source"
const FILL_LAYER = PUBLIC_BUILDINGS_FILL_LAYER
const BORDER_LAYER = "public-buildings-border"
const POINT_LAYER = PUBLIC_BUILDINGS_POINT_LAYER

const publicBuildingColor = [
  "match",
  ["get", "category"],
  ...Object.entries(PUBLIC_BUILDING_COLORS).flat(),
  PUBLIC_BUILDING_COLORS[PublicBuildingCategory.ADMINISTRATIF]
] as unknown as ExpressionSpecification

interface PublicBuildingsOverlayOptions {
  mapInstances: () => Map[]
  /** Clicks select a building in point mode, and over a place zone to switch place. */
  canSelect: Ref<boolean>
  onBuildingSelected: (building: PublicBuildingProperties) => void
}

export const usePublicBuildingsOverlay = ({
  mapInstances,
  canSelect,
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

  /** Select by id, reading the fetched feature: the map stringifies nested properties. */
  const selectPublicBuilding = async (id: number) => {
    const feature = (await fetchPublicBuildings())?.features.find((f) => f.id === id)
    if (!feature) return
    selectedPublicBuilding.value = { id, ...feature.properties }
    onBuildingSelected(feature.properties)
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
          "line-color": PUBLIC_BUILDING_BORDER_COLOR,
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
    clickableLayerIds: [FILL_LAYER, POINT_LAYER],
    onClick: (_map, e) => {
      if (!canSelect.value) return
      const feature = e.features?.[0]
      if (feature) selectPublicBuilding(feature.id as number)
    },
    hoverLabel: ({ properties }) => properties.name,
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
    selectPublicBuilding,
    fetchPublicBuildings,
    clearPublicBuildingSelection,
    togglePublicBuildingCategory
  }
}
