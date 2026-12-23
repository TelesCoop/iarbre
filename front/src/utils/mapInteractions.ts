import type { Map, MapLayerMouseEvent, PointLike } from "maplibre-gl"

type LayerEvent = "click" | "mouseenter" | "mousemove" | "mouseleave"
export type LayerInteractions = Partial<Record<LayerEvent, (e: MapLayerMouseEvent) => void>>

const registeredInteractions = new WeakMap<Map, Record<string, LayerInteractions>>()

export const unregisterLayerInteractions = (map: Map, layerId: string) => {
  const byLayer = registeredInteractions.get(map)
  const handlers = byLayer?.[layerId]
  if (!byLayer || !handlers) return
  for (const [eventType, handler] of Object.entries(handlers)) {
    map.off(eventType as LayerEvent, layerId, handler)
  }
  delete byLayer[layerId]
}

/** Bind handlers to a layer, replacing the ones bound before so re-adding a layer never stacks them. */
export const registerLayerInteractions = (
  map: Map,
  layerId: string,
  handlers: LayerInteractions
) => {
  unregisterLayerInteractions(map, layerId)
  for (const [eventType, handler] of Object.entries(handlers)) {
    map.on(eventType as LayerEvent, layerId, handler)
  }
  if (!registeredInteractions.has(map)) registeredInteractions.set(map, {})
  registeredInteractions.get(map)![layerId] = handlers
}

export const hasRenderedFeatureAt = (map: Map, point: PointLike, layerIds: string[]) => {
  const layers = layerIds.filter((layerId) => map.getLayer(layerId))
  return layers.length > 0 && map.queryRenderedFeatures(point, { layers }).length > 0
}
