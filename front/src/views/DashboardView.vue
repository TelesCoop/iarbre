<script lang="ts" setup>
import { onMounted, computed, nextTick, watch } from "vue"
import { useRoute, useRouter } from "vue-router"
import SidebarComponent from "@/components/sidebar/SidebarComponent.vue"
import DashboardHeader from "@/components/dashboard/DashboardHeader.vue"
import DashboardNarrative from "@/components/dashboard/DashboardNarrative.vue"
import { useDashboardStore } from "@/stores/dashboard"
import { setPrintMode } from "@/utils/printMode"
import { waitForPrintAssets } from "@/utils/printReadiness"
import { fetchExportScope } from "@/services/pdfExportService"
import { useZoneStore, type ZonePolygon } from "@/stores/zone"
import { decodeZone, encodeZone } from "@/utils/zoneUrl"

const store = useDashboardStore()
const zoneStore = useZoneStore()
const route = useRoute()
const router = useRouter()
const printMode = computed(() => route.query.print === "1")

async function initPrintScope() {
  setPrintMode(true)
  const token = route.query.export_token as string | undefined
  let scope: {
    scale: "metropole" | "commune" | "zone"
    cityCode?: string | null
    geometry?: ZonePolygon | null
  } = { scale: "metropole" }

  if (token) {
    const stored = await fetchExportScope(token)
    if (stored) {
      scope = stored
      // The map rendered on the page is reused instead of rendering it again
      store.setCoverSnapshot(stored.cover)
    }
  } else if (route.query.city_code) {
    scope = { scale: "commune", cityCode: route.query.city_code as string }
  }

  await store.setScopeExplicit(scope)
  await nextTick()
  // The cover map image is requested once the data is displayed: wait for it.
  await waitForPrintAssets()
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      ;(window as unknown as { __DASHBOARD_READY__: boolean }).__DASHBOARD_READY__ = true
    })
  )
}

async function initScopeFromUrl() {
  const zone = typeof route.query.zone === "string" ? decodeZone(route.query.zone) : null
  const cityCode = route.query.city_code as string | undefined
  if (zone) {
    await store.setScopeExplicit({ scale: "zone", geometry: zone })
  } else if (cityCode) {
    await store.setScopeExplicit({ scale: "commune", cityCode })
  } else if (store.hasZone) {
    store.setScale("zone")
  } else {
    store.fetchDashboardData()
  }
  watch(
    () => [store.selectedScale, store.selectedCityCode, zoneStore.drawnGeometry] as const,
    ([scale, cityCode, geometry]) => {
      const query: Record<string, string> = {}
      if (scale === "commune" && cityCode) query.city_code = cityCode
      if (scale === "zone" && geometry) query.zone = encodeZone(geometry)
      router.replace({ query })
    },
    { immediate: true }
  )
}

onMounted(() => {
  if (printMode.value) {
    initPrintScope()
  } else {
    initScopeFromUrl()
  }
})
</script>

<template>
  <!-- In print mode nothing may still be animating when the PDF is captured:
       entrance animations are already skipped, this covers any other transition -->
  <div
    class="flex h-screen lg:ml-18 print:ml-0 print:h-auto"
    :class="{ '[&_*]:transition-none! [&_*]:animate-none!': printMode }"
  >
    <SidebarComponent v-if="!printMode" />
    <main
      class="scrollbar flex-1 overflow-y-auto bg-gray-50 p-4 pb-20 md:p-8 md:pb-20 lg:p-12 lg:pb-20 print:overflow-visible print:bg-white print:p-0"
    >
      <DashboardHeader :print-mode="printMode" />
      <DashboardNarrative :print-mode="printMode" />
    </main>
  </div>
</template>
