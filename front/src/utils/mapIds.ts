import type { Map } from "maplibre-gl"
import { DataType, GeoLevel } from "@/utils/enum"

export const PUBLIC_BUILDINGS_FILL_LAYER = "public-buildings-fill"
export const PUBLIC_BUILDINGS_POINT_LAYER = "public-buildings-point"

export const getSourceId = (datatype: DataType, geolevel: GeoLevel) => {
  return `${geolevel}-${datatype}-source`
}

export const getLayerId = (datatype: DataType, geolevel: GeoLevel) => {
  return `${geolevel}-${datatype}-layer`
}

export const extractFeatureProperty = (
  features: Array<any>,
  datatype: DataType,
  geolevel: GeoLevel,
  propertyName?: string
) => {
  const feature = features?.find((f: any) => f.layer.id === getLayerId(datatype, geolevel))
  if (!feature) return undefined
  return propertyName ? feature.properties[propertyName] : feature.properties
}

/** Remove the layers, then the sources, that are on the map. */
export const removeLayersAndSources = (map: Map, layerIds: string[], sourceIds: string[]) => {
  for (const id of layerIds) if (map.getLayer(id)) map.removeLayer(id)
  for (const id of sourceIds) if (map.getSource(id)) map.removeSource(id)
}
