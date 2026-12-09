import { defineStore } from "pinia"
import { ref, computed } from "vue"
import type { DashboardBbox, DashboardData, DashboardScale } from "@/types/dashboard"
import { fetchDashboard, fetchDashboardForZone } from "@/services/dashboardService"
import { useZoneStore } from "@/stores/zone"
import type { ZonePolygon } from "@/stores/zone"

interface CityOption {
  code: string
  name: string
}

export interface CoverSnapshot {
  bbox: DashboardBbox
  dataUrl: string
}

export const useDashboardStore = defineStore("dashboard", () => {
  const zoneStore = useZoneStore()

  const selectedScale = ref<DashboardScale>("metropole")
  const selectedCityCode = ref<string | null>(null)
  const dashboardData = ref<DashboardData | null>(null)
  const cities = ref<CityOption[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  const selectedCity = computed<CityOption | null>(() => {
    const code = selectedCityCode.value
    if (!code) return null
    const fromList = cities.value.find((c) => c.code === code)
    if (fromList) return fromList
    // The list may not be loaded yet (page opened directly on a city): the
    // dashboard payload itself names the city.
    const fromData = dashboardData.value?.city
    return fromData && fromData.code === code ? { code: fromData.code, name: fromData.name } : null
  })

  const hasZone = computed(() => zoneStore.drawnGeometry !== null)

  async function fetchScaleData() {
    const params: { cityCode?: string } = {}
    if (selectedScale.value === "commune" && selectedCityCode.value) {
      params.cityCode = selectedCityCode.value
    }
    return fetchDashboard(params)
  }

  async function fetchZoneData() {
    if (!zoneStore.drawnGeometry) {
      return { data: undefined, error: "no-zone" }
    }
    return fetchDashboardForZone(zoneStore.drawnGeometry)
  }

  async function fetchDashboardData() {
    loading.value = true
    error.value = null

    try {
      const isZone = selectedScale.value === "zone"
      const result = isZone ? await fetchZoneData() : await fetchScaleData()

      if (result.error) {
        error.value = isZone
          ? "Impossible de charger les données pour cette zone"
          : "Impossible de charger les données du dashboard"
        return
      }

      dashboardData.value = result.data ?? null

      if (result.data?.cities) {
        cities.value = result.data.cities
          .map((c) => ({ code: c.code, name: c.name }))
          .sort((a, b) => a.name.localeCompare(b.name))
      }
    } finally {
      loading.value = false
    }
  }

  function setScale(scale: DashboardScale) {
    selectedScale.value = scale
    if (scale !== "commune") {
      selectedCityCode.value = null
    }
    fetchDashboardData()
  }

  function setCity(cityCode: string | null) {
    selectedCityCode.value = cityCode
    if (cityCode) {
      selectedScale.value = "commune"
    } else {
      selectedScale.value = "metropole"
    }
    fetchDashboardData()
  }

  // Map snapshot rendered by the cover map component for the current
  // territory, reused by every map instance and handed over to the report.
  const coverSnapshot = ref<CoverSnapshot | null>(null)

  function setCoverSnapshot(snapshot: CoverSnapshot | null) {
    coverSnapshot.value = snapshot
  }

  /** The snapshot, when it matches the territory currently displayed */
  const currentCoverSnapshot = computed(() => {
    const bbox = dashboardData.value?.territoryBbox
    const snapshot = coverSnapshot.value
    if (!bbox || !snapshot) return null
    return snapshot.bbox.every((value, i) => value === bbox[i]) ? snapshot : null
  })

  const currentScope = computed(() => ({
    scale: selectedScale.value,
    cityCode: selectedCityCode.value,
    geometry: zoneStore.drawnGeometry
  }))

  async function setScopeExplicit(scope: {
    scale: DashboardScale
    cityCode?: string | null
    geometry?: ZonePolygon | null
  }) {
    selectedScale.value = scope.scale
    selectedCityCode.value = scope.cityCode ?? null
    if (scope.geometry) {
      zoneStore.setZone(scope.geometry)
    }
    await fetchDashboardData()
  }

  return {
    selectedScale,
    selectedCityCode,
    dashboardData,
    cities,
    loading,
    error,
    selectedCity,
    hasZone,
    currentScope,
    coverSnapshot,
    currentCoverSnapshot,
    setCoverSnapshot,
    fetchDashboardData,
    setScale,
    setCity,
    setScopeExplicit
  }
})
