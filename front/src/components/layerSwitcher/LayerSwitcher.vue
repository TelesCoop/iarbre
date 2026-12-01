<script lang="ts" setup>
import { useMapStore } from "@/stores/map"
import { DataType, DataTypeToLabel } from "@/utils/enum"
import { isHourlyRaster } from "@/utils/hourlyRaster"
import { computed } from "vue"
import AppSelect from "@/components/shared/AppSelect.vue"

const mapStore = useMapStore()

const selectedDataType = computed({
  get: () => (isHourlyRaster(mapStore.selectedDataType) ? DataType.PET : mapStore.selectedDataType),
  set: (value: DataType) => mapStore.changeDataType(value)
})

const options = [
  {
    label: DataTypeToLabel[DataType.PLANTABILITY_2026_1M],
    value: DataType.PLANTABILITY_2026_1M
  },
  {
    label: DataTypeToLabel[DataType.PLANTABILITY_2026_5M],
    value: DataType.PLANTABILITY_2026_5M
  },
  {
    label: DataTypeToLabel[DataType.PLANTABILITY],
    value: DataType.PLANTABILITY
  },
  {
    label: DataTypeToLabel[DataType.VEGESTRATE],
    value: DataType.VEGESTRATE
  },
  {
    label: "Confort thermique et ombre",
    value: DataType.PET
  },
  {
    label: DataTypeToLabel[DataType.VULNERABILITY],
    value: DataType.VULNERABILITY
  },
  {
    label: DataTypeToLabel[DataType.PLANTABILITY_VULNERABILITY],
    value: DataType.PLANTABILITY_VULNERABILITY
  },
  {
    label: DataTypeToLabel[DataType.BIOSPHERE_FUNCTIONAL_INTEGRITY],
    value: DataType.BIOSPHERE_FUNCTIONAL_INTEGRITY
  },
  {
    label: DataTypeToLabel[DataType.CLIMATE_ZONE],
    value: DataType.CLIMATE_ZONE
  }
]
</script>

<template>
  <AppSelect
    v-model="selectedDataType"
    :options="options"
    class="w-full"
    data-cy="layer-switcher"
    option-label="label"
    option-value="value"
    placeholder="Sélection de calque"
  />
</template>
