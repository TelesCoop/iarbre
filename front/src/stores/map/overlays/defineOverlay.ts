import { ref, type Ref } from "vue"
import {
  Popup,
  type AddLayerObject,
  type Map,
  type MapGeoJSONFeature,
  type MapLayerMouseEvent,
  type SourceSpecification
} from "maplibre-gl"
import { getTerraDrawBeforeId } from "@/utils/mapTerraDraw"
import { removeLayersAndSources } from "@/utils/mapIds"
import { registerLayerInteractions, unregisterLayerInteractions } from "@/utils/mapInteractions"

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
  /** Text shown next to the cursor over a clickable layer, nothing when empty. */
  hoverLabel?: (feature: MapGeoJSONFeature) => string | null
  onAdded?: (map: Map) => void
  onRemoved?: () => void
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
  const layerIds = spec.layers.map(({ id }) => id)
  let hoverPopup: Popup | null = null

  const showHoverLabel = (map: Map, e: MapLayerMouseEvent) => {
    const label = e.features?.[0] && spec.hoverLabel?.(e.features[0])
    if (!label) {
      hoverPopup?.remove()
      return
    }
    hoverPopup ??= new Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 12,
      className: "map-hover-label"
    })
    hoverPopup.setLngLat(e.lngLat).setText(label).addTo(map)
  }

  const add = async (map: Map) => {
    if (!map.getSource(spec.sourceId)) {
      // shortcut: layers are added one tick after the source even for static sources, add a
      // synchronous path if code ever chains data type or basemap changes in one function.
      const source = await spec.source()
      if (!source || !isVisible.value) return
      if (!map.getSource(spec.sourceId)) map.addSource(spec.sourceId, source)
    }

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
        ...(spec.hoverLabel && { mousemove: (e) => showHoverLabel(map, e) }),
        mouseleave: () => {
          map.getCanvas().style.cursor = ""
          hoverPopup?.remove()
        }
      })
    }

    map.once("render", () => console.info(`cypress: ${spec.name} data loaded`))
  }

  const remove = (map: Map) => {
    clickableLayerIds.forEach((layerId) => unregisterLayerInteractions(map, layerId))
    if (clickableLayerIds.length > 0) map.getCanvas().style.cursor = ""
    hoverPopup?.remove()
    removeLayersAndSources(map, [...layerIds].reverse(), [spec.sourceId])
    spec.onRemoved?.()
    map.once("render", () => console.info(`cypress: ${spec.name} data removed`))
  }

  return { isVisible, layerId: layerIds[0], add, remove }
}
