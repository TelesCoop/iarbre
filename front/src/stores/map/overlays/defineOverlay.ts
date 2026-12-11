import { ref, type Ref } from "vue"
import type { AddLayerObject, Map, MapLayerMouseEvent, SourceSpecification } from "maplibre-gl"
import type { SelectionMode } from "@/utils/enum"
import { getTerraDrawBeforeId } from "@/utils/mapTerraDraw"
import { registerLayerInteractions, unregisterLayerInteractions } from "@/utils/mapInteractions"

/** What every overlay module receives from the map store. */
export interface OverlayContext {
  mapInstances: () => Map[]
  selectionMode: Ref<SelectionMode>
}

export interface OverlaySpec {
  /** Name used in the `cypress: <name> data loaded|removed` logs the e2e tests wait for. */
  name: string
  sourceId: string
  /** Source to add, or null when its data could not be fetched. */
  source: () => SourceSpecification | null | Promise<SourceSpecification | null>
  /** Drawn in this order, below the Terra Draw layers. */
  layers: AddLayerObject[]
  /** Layers reacting to clicks, with a pointer cursor on hover. */
  clickableLayerIds?: string[]
  onClick?: (map: Map, e: MapLayerMouseEvent) => void
  onAdded?: (map: Map) => void
  onRemoved?: (map: Map) => void
}

export interface Overlay {
  isVisible: Ref<boolean>
  /** Layer whose presence on the map tells that the overlay is displayed. */
  layerId: string
  add: (map: Map) => Promise<void>
  remove: (map: Map) => void
}

export const geojsonSource =
  (fetchData: () => Promise<GeoJSON.GeoJSON | null>) =>
  async (): Promise<SourceSpecification | null> => {
    const data = await fetchData()
    return data ? { type: "geojson", data } : null
  }

export const defineOverlay = (spec: OverlaySpec): Overlay => {
  const isVisible = ref(false)
  const clickableLayerIds = spec.clickableLayerIds ?? []

  const addSource = async (map: Map): Promise<boolean> => {
    if (map.getSource(spec.sourceId)) return true
    const pending = spec.source()
    const source = pending instanceof Promise ? await pending : pending
    if (!source || !isVisible.value) return false
    if (!map.getSource(spec.sourceId)) map.addSource(spec.sourceId, source)
    return true
  }

  const add = async (map: Map) => {
    if (!(await addSource(map))) return

    const beforeId = getTerraDrawBeforeId(map)
    for (const layer of spec.layers) {
      if (!map.getLayer(layer.id)) map.addLayer(layer, beforeId)
    }
    spec.onAdded?.(map)

    const { onClick } = spec
    for (const layerId of clickableLayerIds) {
      registerLayerInteractions(map, layerId, {
        ...(onClick && { click: (e) => onClick(map, e) }),
        mouseenter: () => (map.getCanvas().style.cursor = "pointer"),
        mouseleave: () => (map.getCanvas().style.cursor = "")
      })
    }

    map.once("render", () => console.info(`cypress: ${spec.name} data loaded`))
  }

  const remove = (map: Map) => {
    clickableLayerIds.forEach((layerId) => unregisterLayerInteractions(map, layerId))
    if (clickableLayerIds.length > 0) map.getCanvas().style.cursor = ""

    for (const { id } of [...spec.layers].reverse()) {
      if (map.getLayer(id)) map.removeLayer(id)
    }
    if (map.getSource(spec.sourceId)) map.removeSource(spec.sourceId)
    spec.onRemoved?.(map)

    map.once("render", () => console.info(`cypress: ${spec.name} data removed`))
  }

  return { isVisible, layerId: spec.layers[0].id, add, remove }
}
