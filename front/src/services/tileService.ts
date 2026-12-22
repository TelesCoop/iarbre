import { useApiPost, useAppApiGet } from "@/api"
import { DataType } from "@/utils/enum"
import { PLANTABILITY_2026_PASSWORD_KEY } from "@/utils/plantability2026"
import type { PlantabilityData } from "@/types/plantability"
import type { VulnerabilityData } from "@/types/vulnerability"
import type { ClimateData } from "@/types/climate"
import type { PlantabilityVulnerabilityData } from "@/types/vulnerability_plantability"
import type {
  PlantabilityScoresResponse,
  VulnerabilityScoresResponse,
  PlantabilityVulnerabilityScoresResponse
} from "@/types/api"

export const getTileDetails = async (
  id: string,
  dataType: DataType
): Promise<
  PlantabilityData | VulnerabilityData | ClimateData | PlantabilityVulnerabilityData | null
> => {
  try {
    const req = await useAppApiGet(
      `tiles/${dataType}/${id}/`,
      `Unable to retrieve tile information with id ${id}`
    )
    return req.data as
      PlantabilityData | VulnerabilityData | ClimateData | PlantabilityVulnerabilityData
  } catch (error) {
    // Surface the failure to the caller so the UI can show an error state
    // instead of silently rendering an empty panel.
    console.error("Error retrieving tile details:", error)
    throw error
  }
}

export const getPlantability2026AtPoint = async (
  grid: number,
  lat: number,
  lng: number
): Promise<PlantabilityData | null> => {
  const password = sessionStorage.getItem(PLANTABILITY_2026_PASSWORD_KEY)
  const { data } = await useAppApiGet<PlantabilityData>(
    `tiles/plantability-2026/value/?grid=${grid}&lat=${lat}&lng=${lng}`,
    "",
    password ? { Authorization: `Bearer ${password}` } : {}
  )
  return data ?? null
}

export const getScoresInPolygon = async (
  polygonCoordinates: [number, number][],
  dataType: DataType
): Promise<PlantabilityData | VulnerabilityData | ClimateData | null> => {
  try {
    const polygon = {
      type: "Polygon",
      coordinates: [polygonCoordinates]
    }

    const req = await useApiPost<
      | PlantabilityScoresResponse
      | VulnerabilityScoresResponse
      | PlantabilityVulnerabilityScoresResponse
    >(`tiles/${dataType}/in-polygon/`, polygon, `Unable to retrieve scores in polygon`)

    if (!req.data) return null

    // Transform backend response to match expected types
    if (dataType === DataType.PLANTABILITY) {
      const data = req.data as PlantabilityScoresResponse
      return {
        id: `polygon-${data.count}`,
        plantabilityNormalizedIndice: data.plantabilityNormalizedIndice,
        plantabilityIndice: data.plantabilityIndice,
        distribution: data.distribution,
        geolevel: "tile" as any,
        datatype: dataType,
        irisCodes: data.irisCodes,
        cityCodes: data.cityCodes
      } as PlantabilityData
    } else if (dataType === DataType.VULNERABILITY) {
      const data = req.data as VulnerabilityScoresResponse
      return {
        id: data.count,
        vulnerabilityIndexDay: data.vulnerabilityIndiceDay,
        vulnerabilityIndexNight: data.vulnerabilityIndiceNight,
        capafIndexDay: 0,
        capafIndexNight: 0,
        expoIndexDay: 0,
        expoIndexNight: 0,
        sensibiltyIndexDay: 0,
        sensibiltyIndexNight: 0,
        geometry: "",
        mapGeometry: "",
        details: null,
        geolevel: "tile" as any,
        datatype: dataType
      } as VulnerabilityData
    } else if (dataType === DataType.PLANTABILITY_VULNERABILITY) {
      const data = req.data as PlantabilityVulnerabilityScoresResponse
      return {
        id: `polygon-${data.count}`,
        plantabilityNormalizedIndice: data.plantabilityNormalizedIndice,
        plantabilityIndice: data.plantabilityIndice,
        vulnerabilityIndiceDay: data.vulnerabilityIndiceDay,
        vulnerabilityIndiceNight: data.vulnerabilityIndiceNight,
        geolevel: "tile" as any,
        datatype: dataType
      } as PlantabilityVulnerabilityData
    }
    return null
  } catch (error) {
    console.error("Error retrieving scores in polygon:", error)
    return null
  }
}
