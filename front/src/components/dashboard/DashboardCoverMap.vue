<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from "vue"
import { Map as MapLibreMap } from "maplibre-gl"
import AppSpinner from "@/components/shared/AppSpinner.vue"
import { getFullBaseApiUrl } from "@/api"
import { useDashboardStore } from "@/stores/dashboard"
import type { DashboardBbox } from "@/types/dashboard"
import { MIN_ZOOM } from "@/utils/constants"
import { DataType, DataTypeToGeolevel, MapStyle } from "@/utils/enum"
import { buildFillColorMap } from "@/utils/mapFillColors"
import { loadMapStyle } from "@/utils/mapStyleOptions"
import { registerPrintAsset } from "@/utils/printReadiness"
import { VulnerabilityMode } from "@/utils/vulnerability"
import {
  bboxToWebMercator,
  fitBbox,
  geometryToSvgPath,
  lonLatToWebMercator,
  webMercatorToLonLat,
  type Position
} from "@/utils/webMercator"

/**
 * Static plantability map of the territory, cut out to its shape: the default
 * view of the map (plan basemap and plantability layer) is rendered off-screen
 * with MapLibre, snapshotted, then clipped by the outline with a soft shadow.
 *
 * The snapshot is square and depends only on the territory, so that the same
 * one serves every frame ratio and can be handed over to the report: it is
 * kept in the dashboard store and reused instead of rendering the map again.
 * The SVG scales with its container (width 100 %).
 */
const props = withDefaults(
  defineProps<{
    bbox: DashboardBbox
    outline: GeoJSON.Polygon | GeoJSON.MultiPolygon | null
    /** Width / height of the displayed frame, between 1 / MAX_ASPECT_RATIO and MAX_ASPECT_RATIO */
    aspectRatio?: number
  }>(),
  { aspectRatio: 1.3 }
)

const store = useDashboardStore()

// One clip path per instance (several maps can share a page)
const clipId = `cover-map-clip-${useId()}`

// Widest frame ratio a snapshot has to cover
const MAX_ASPECT_RATIO = 1.3
const FRAME_PADDING = 0.06
const SNAPSHOT_SIZE = 1300
const MAX_SNAPSHOT_SIZE = 4096
// MapLibre world size in CSS pixels at zoom 0, to convert metres into pixels
const WORLD_SIZE_PX = 512
const EARTH_CIRCUMFERENCE_M = 40075016.686
// Metres per pixel at the lowest zoom served by the vector tiles: a snapshot
// zoomed out further would draw no data layer at all.
const MAX_RESOLUTION = EARTH_CIRCUMFERENCE_M / (WORLD_SIZE_PX * 2 ** MIN_ZOOM)

// Same source and style as the plantability layer of the map (see stores/map.ts)
const GEOLEVEL = DataTypeToGeolevel[DataType.PLANTABILITY]
const SOURCE_ID = "cover-map-source"
const LAYER_ID = "cover-map-fill"
const FILL_OPACITY = 0.5

const mercatorBbox = computed(() => bboxToWebMercator(props.bbox))

// Displayed frame, in Web Mercator metres
const frame = computed(() => fitBbox(mercatorBbox.value, props.aspectRatio, FRAME_PADDING))

// Snapshot frame: the square enclosing the widest and the tallest frames,
// centred like them, so that every displayed frame is a window into it.
const snapshotFrame = computed<DashboardBbox>(() => {
  const [west, south, east, north] = fitBbox(mercatorBbox.value, MAX_ASPECT_RATIO, FRAME_PADDING)
  const side = Math.max(east - west, north - south)
  const centerX = (west + east) / 2
  const centerY = (south + north) / 2
  return [centerX - side / 2, centerY - side / 2, centerX + side / 2, centerY + side / 2]
})

// Wide territories get a larger snapshot so that the map stays at or above
// the zoom of the vector tiles.
const snapshotSize = computed(() => {
  const [west, , east] = snapshotFrame.value
  const minSize = Math.ceil((east - west) / MAX_RESOLUTION)
  return Math.min(MAX_SNAPSHOT_SIZE, Math.max(SNAPSHOT_SIZE, minSize))
})

// SVG user units are Mercator metres, with y negated so that north is up.
const project = (position: Position): Position => {
  const [x, y] = lonLatToWebMercator(position)
  return [x, -y]
}

const viewBox = computed(() => {
  const [west, south, east, north] = frame.value
  return `${west.toFixed(1)} ${(-north).toFixed(1)} ${(east - west).toFixed(1)} ${(north - south).toFixed(1)}`
})

const outlinePath = computed(() => (props.outline ? geometryToSvgPath(props.outline, project) : ""))

const rendererRef = ref<HTMLDivElement | null>(null)
const snapshot = ref<string | null>(null)
let map: MapLibreMap | null = null

// The PDF capture waits for the snapshot (the wait has its own timeout).
let settle: () => void = () => undefined
registerPrintAsset(
  new Promise<void>((resolve) => {
    settle = resolve
  })
)

function disposeMap() {
  map?.remove()
  map = null
}

const sameBbox = (a: DashboardBbox, b: DashboardBbox) => a.every((value, i) => value === b[i])

function renderSnapshot() {
  const container = rendererRef.value
  if (!container) return
  disposeMap()

  const [west, south, east, north] = snapshotFrame.value
  const current = new MapLibreMap({
    container,
    style: loadMapStyle(MapStyle.OSM),
    // The container is square like the frame: the view matches it exactly
    bounds: [webMercatorToLonLat([west, south]), webMercatorToLonLat([east, north])],
    fitBoundsOptions: { padding: 0 },
    interactive: false,
    attributionControl: false,
    canvasContextAttributes: { preserveDrawingBuffer: true },
    pixelRatio: 1,
    fadeDuration: 0
  })
  map = current

  current.once("load", () => {
    current.addSource(SOURCE_ID, {
      type: "vector",
      tiles: [`${getFullBaseApiUrl()}/tiles/${GEOLEVEL}/${DataType.PLANTABILITY}/{z}/{x}/{y}.mvt`],
      minzoom: MIN_ZOOM
    })
    current.addLayer({
      id: LAYER_ID,
      type: "fill",
      source: SOURCE_ID,
      "source-layer": `${GEOLEVEL}--${DataType.PLANTABILITY}`,
      paint: {
        "fill-color": buildFillColorMap(VulnerabilityMode.DAY)[DataType.PLANTABILITY],
        "fill-opacity": FILL_OPACITY,
        "fill-outline-color": "#00000000"
      }
    })
    // "idle" fires once every tile is loaded and drawn
    current.once("idle", () => {
      if (map !== current) return
      const dataUrl = current.getCanvas().toDataURL("image/png")
      disposeMap()
      store.setCoverSnapshot({ bbox: props.bbox, dataUrl })
      snapshot.value = dataUrl
      settle()
    })
  })
}

function showSnapshot() {
  const stored = store.coverSnapshot
  if (stored && sameBbox(stored.bbox, props.bbox)) {
    snapshot.value = stored.dataUrl
    settle()
    return
  }
  snapshot.value = null
  renderSnapshot()
}

onMounted(showSnapshot)
onBeforeUnmount(disposeMap)
watch(() => props.bbox, showSnapshot)
</script>

<template>
  <div class="relative">
    <svg
      class="cover-map block h-auto w-full overflow-visible"
      aria-hidden="true"
      preserveAspectRatio="none"
      :style="{ aspectRatio: String(aspectRatio) }"
      :viewBox="viewBox"
    >
      <defs>
        <clipPath v-if="outlinePath" :id="clipId" clipPathUnits="userSpaceOnUse">
          <path :d="outlinePath" />
        </clipPath>
      </defs>
      <g
        class="drop-shadow-[0_12px_28px_rgb(0_0_0_/_0.18)]"
        :clip-path="outlinePath ? `url(#${clipId})` : undefined"
      >
        <!-- The map fades in once rendered, like the rest of the page (see .reveal) -->
        <Transition
          enter-active-class="transition-opacity duration-[600ms] ease-out"
          enter-from-class="opacity-0"
        >
          <image
            v-if="snapshot"
            :height="snapshotFrame[3] - snapshotFrame[1]"
            :href="snapshot"
            preserveAspectRatio="none"
            :width="snapshotFrame[2] - snapshotFrame[0]"
            :x="snapshotFrame[0]"
            :y="-snapshotFrame[3]"
          />
        </Transition>
      </g>
    </svg>
    <!-- Small loader while the map is being rendered -->
    <Transition
      leave-active-class="transition-opacity duration-300 ease-out"
      leave-to-class="opacity-0"
    >
      <div
        v-if="!snapshot"
        class="absolute inset-0 flex flex-col items-center justify-center gap-2 text-gray-400"
      >
        <AppSpinner color="#426A45" size="sm" />
        <span class="text-xs">Chargement de la carte...</span>
      </div>
    </Transition>
    <!-- Off-screen MapLibre renderer, emptied once the snapshot is taken. MapLibre
         restyles its own container (position, overflow), hence the wrapper. -->
    <div aria-hidden="true" class="pointer-events-none absolute top-0 left-[-200vw] opacity-0">
      <div ref="rendererRef" :style="{ width: `${snapshotSize}px`, height: `${snapshotSize}px` }" />
    </div>
  </div>
</template>
