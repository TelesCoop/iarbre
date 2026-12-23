import { ref, computed, type Ref } from "vue"
import { DataType, DataTypeToGeolevel } from "@/utils/enum"
import type { FilterSpecification, Map } from "maplibre-gl"
import { getLayerId } from "@/utils/mapIds"
import { calculateMixedIndice } from "@/utils/plantability_vulnerability"
import { BIOSPHERE_INTEGRITY_ALL_RANGES } from "@/utils/biosphere_functional_integrity"
import { buildColorRamp } from "@/utils/hourlyRaster"
import { rasterClasses } from "@/utils/plantability2026"
import { toggleValue } from "@/utils/array"

interface MapFiltersContext {
  mapInstances: () => Map[]
  selectedDataType: Ref<DataType>
  vulnerabilityMode: Ref<string>
}

export function useMapFilters({
  mapInstances,
  selectedDataType,
  vulnerabilityMode
}: MapFiltersContext) {
  const filteredValues = ref<(number | string)[]>([])

  const hasActiveFilters = computed(() => filteredValues.value.length > 0)
  const activeFiltersCount = computed(() => filteredValues.value.length)

  const toggleFilter = (value: number | string) => {
    filteredValues.value = toggleValue(filteredValues.value, value)
  }

  const isFiltered = (value: number | string) => filteredValues.value.includes(value)

  const clearAllFilters = () => {
    filteredValues.value = []
  }

  const setFilteredValues = (values: (number | string)[]) => {
    filteredValues.value = values
  }

  const buildFilter = (dataType: DataType) => {
    let filter = null
    if (dataType === DataType.PLANTABILITY) {
      filter = ["in", ["floor", ["get", "indice"]], ["literal", filteredValues.value]]
    } else if (dataType === DataType.CLIMATE_ZONE || dataType === DataType.VEGESTRATE) {
      filter = ["in", ["get", "indice"], ["literal", filteredValues.value]]
    } else if (dataType === DataType.VULNERABILITY) {
      filter = [
        "in",
        ["get", `indice_${vulnerabilityMode.value}`],
        ["literal", filteredValues.value]
      ]
    } else if (dataType === DataType.PLANTABILITY_VULNERABILITY) {
      // Transform "X-Y" format into mixed_indice values
      const mixedIndices: number[] = filteredValues.value.map((value) => {
        const [plantabilityCoord, vulnerabilityCoord] = (value as string).split("-").map(Number)
        return calculateMixedIndice(plantabilityCoord, vulnerabilityCoord)
      })

      filter = ["in", ["get", `mixed_indice_${vulnerabilityMode.value}`], ["literal", mixedIndices]]
    } else if (dataType === DataType.BIOSPHERE_FUNCTIONAL_INTEGRITY) {
      const conditions = filteredValues.value.map((category) => {
        const [min, max] = BIOSPHERE_INTEGRITY_ALL_RANGES[category as string]
        if (max === 100) {
          return [">=", ["get", "indice"], min]
        }
        return ["all", [">=", ["get", "indice"], min], ["<", ["get", "indice"], max]]
      })
      filter = conditions.length === 1 ? conditions[0] : ["any", ...conditions]
    }

    return filter as FilterSpecification | null
  }

  const applyFilters = () => {
    const dataType = selectedDataType.value
    const layerId = getLayerId(dataType, DataTypeToGeolevel[dataType])
    const classes = rasterClasses(dataType)
    if (classes) {
      const ramp = buildColorRamp(classes, filteredValues.value as number[])
      mapInstances().forEach((map) => map.setPaintProperty(layerId, "color-relief-color", ramp))
      return
    }
    const filter = filteredValues.value.length > 0 ? buildFilter(dataType) : null
    mapInstances().forEach((map) => map.setFilter(layerId, filter))
  }

  return {
    filteredValues,
    toggleFilter,
    clearAllFilters,
    setFilteredValues,
    applyFilters,
    hasActiveFilters,
    activeFiltersCount,
    isFiltered
  }
}
