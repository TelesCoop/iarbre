import { computed, ref, type Ref } from "vue"
import { useDebounceFn } from "@vueuse/core"
import type { Map } from "maplibre-gl"
import { MAX_SHAPE_AREA_M2 } from "@/utils/constants"
import { DataType, SelectionMode } from "@/utils/enum"
import { computePolygonAreaM2 } from "@/utils/geo"
import { hasRenderedFeatureAt } from "@/utils/mapInteractions"
import { PANORAMAX_PICTURES_LAYER } from "@/utils/panoramax"
import { useShapeDrawing } from "@/composables/useTerraDraw"
import type { useContextData } from "@/composables/useContextData"
import type { ZonePolygon } from "@/stores/zone"

const MIN_LOADING_DURATION_MS = 500
const REDRAW_MARGIN_PX = 24

interface ShapeSelectionOptions {
  selectedDataType: Ref<DataType>
  contextData: ReturnType<typeof useContextData>
  getMainMap: () => Map | undefined
}

/**
 * Point or shape (polygon, circle...) selection on the main map: the point -> drawing -> editing
 * state machine, the live area limit and the scores computed inside the drawn shape.
 */
export const useShapeSelection = ({
  selectedDataType,
  contextData,
  getMainMap
}: ShapeSelectionOptions) => {
  const selectionMode = ref<SelectionMode>(SelectionMode.POINT)
  const shapeEditing = ref<boolean>(false)
  const liveArea = ref<number | null>(null)
  const isCalculating = ref<boolean>(false)
  /** The shape is a culture place zone: read-only, the map stays in pointer use. */
  const isPlaceZone = ref<boolean>(false)
  const shapeDrawing = useShapeDrawing()

  const isShapeMode = computed(() => selectionMode.value !== SelectionMode.POINT)

  const drawingState = computed<"point" | "drawing" | "editing">(() => {
    if (selectionMode.value === SelectionMode.POINT) return "point"
    return shapeEditing.value ? "editing" : "drawing"
  })

  const isAreaTooLarge = computed(
    () => liveArea.value !== null && liveArea.value > MAX_SHAPE_AREA_M2
  )

  const hasShapeContextData = computed(
    () =>
      isShapeMode.value &&
      !isCalculating.value &&
      !contextData.error.value &&
      contextData.data.value != null
  )

  const changeSelectionMode = (mode: SelectionMode) => {
    selectionMode.value = mode

    contextData.removeData()

    shapeDrawing.setMode(mode)

    if (mode === SelectionMode.POINT) {
      shapeDrawing.stopDrawing()
    }
  }

  const performCalculation = async () => {
    isCalculating.value = true
    contextData.error.value = false

    const [result] = await Promise.allSettled([
      shapeDrawing.getScoresInShape(selectedDataType.value).then((scores) => {
        if (scores) contextData.data.value = scores
      }),
      new Promise((resolve) => setTimeout(resolve, MIN_LOADING_DURATION_MS))
    ])
    if (result.status === "rejected") {
      console.error("Error retrieving scores in shape:", result.reason)
      contextData.data.value = null
      contextData.error.value = true
    }
    isCalculating.value = false
  }

  const finishShapeSelection = useDebounceFn(performCalculation, 500, { maxWait: 1000 })

  const retryContextData = () => {
    if (isShapeMode.value) {
      performCalculation()
    } else {
      contextData.retry()
    }
  }

  /** Recompute the scores of the drawn shape, after the data type changed. */
  const recalculateShapeSelection = () => {
    if (shapeDrawing.getSelectedFeatures().length > 0 && isShapeMode.value) {
      finishShapeSelection()
    }
  }

  const getDrawnPolygon = (): ZonePolygon | null => {
    const ring = shapeDrawing.getCurrentShapeCoordinates()
    if (!ring || ring.length < 3) return null
    return { type: "Polygon", coordinates: [ring as [number, number][]] }
  }

  const recomputeLiveArea = () => {
    const ring = shapeDrawing.getCurrentShapeCoordinates()
    liveArea.value = ring ? computePolygonAreaM2(ring) : null
  }

  const requestScoreIfWithinLimit = () => {
    if (isAreaTooLarge.value) {
      contextData.removeData()
    } else {
      finishShapeSelection()
    }
  }

  const resetToDrawingState = (mode: SelectionMode) => {
    isPlaceZone.value = false
    shapeEditing.value = false
    liveArea.value = null
    changeSelectionMode(mode)
  }

  const enterShapeMode = (mode: SelectionMode) => resetToDrawingState(mode)

  const startNewShape = (mode: SelectionMode) => resetToDrawingState(mode)

  const markShapeFinished = () => {
    shapeEditing.value = true
  }

  /** Show a culture place zone as a finished, read-only shape and compute its scores. */
  const drawZone = (zone: ZonePolygon) => {
    resetToDrawingState(SelectionMode.POLYGON)
    shapeDrawing.showPolygon(zone)
    markShapeFinished()
    isPlaceZone.value = true
    recomputeLiveArea()
    requestScoreIfWithinLimit()
  }

  const exitShapeMode = () => {
    isPlaceZone.value = false
    shapeEditing.value = false
    liveArea.value = null
    shapeDrawing.clearDrawing()
    changeSelectionMode(SelectionMode.POINT)
  }

  const handleEditingMapClick = (e: { point: { x: number; y: number } }) => {
    if (drawingState.value !== "editing" || isPlaceZone.value) return
    const map = getMainMap()
    const ring = shapeDrawing.getCurrentShapeCoordinates()
    if (!map || !ring) return

    if (hasRenderedFeatureAt(map, [e.point.x, e.point.y], [PANORAMAX_PICTURES_LAYER])) return

    const screen = ring.map((coord) => map.project(coord as [number, number]))
    const xs = screen.map((p) => p.x)
    const ys = screen.map((p) => p.y)
    const outside =
      e.point.x < Math.min(...xs) - REDRAW_MARGIN_PX ||
      e.point.x > Math.max(...xs) + REDRAW_MARGIN_PX ||
      e.point.y < Math.min(...ys) - REDRAW_MARGIN_PX ||
      e.point.y > Math.max(...ys) + REDRAW_MARGIN_PX

    if (outside) startNewShape(selectionMode.value)
  }

  /** Attach Terra Draw and the shape listeners to a map whose style is loaded. */
  const initShapeDrawing = (map: Map) => {
    shapeDrawing.initDraw(map)
    shapeDrawing.onShapeFinished(() => {
      markShapeFinished()
      recomputeLiveArea()
      requestScoreIfWithinLimit()
    })
    shapeDrawing.onShapeChanged(() => {
      recomputeLiveArea()
      if (shapeEditing.value) {
        requestScoreIfWithinLimit()
      }
    })
    // Idempotent registration (mirrors setupClickEventOnTile): remove any prior
    // listener before re-adding so re-initialisation never stacks handlers.
    map.off("click", handleEditingMapClick)
    map.on("click", handleEditingMapClick)
  }

  return {
    initShapeDrawing,
    cleanupShapeDrawing: shapeDrawing.cleanup,
    recalculateShapeSelection,
    retryContextData,
    selectionMode,
    isShapeMode,
    hasShapeContextData,
    getDrawnPolygon,
    shapeEditing,
    liveArea,
    isAreaTooLarge,
    drawingState,
    enterShapeMode,
    startNewShape,
    markShapeFinished,
    drawZone,
    isPlaceZone,
    handleEditingMapClick,
    exitShapeMode,
    changeSelectionMode,
    finishShapeSelection,
    isCalculating,
    shapeDrawing: {
      isDrawing: shapeDrawing.isDrawing,
      drawingPoints: shapeDrawing.drawingPoints,
      currentMode: shapeDrawing.currentMode,
      setMode: shapeDrawing.setMode,
      clearDrawing: shapeDrawing.clearDrawing,
      getSelectedFeatures: shapeDrawing.getSelectedFeatures,
      onShapeFinished: shapeDrawing.onShapeFinished,
      onShapeChanged: shapeDrawing.onShapeChanged,
      getCurrentShapeCoordinates: shapeDrawing.getCurrentShapeCoordinates,
      finishCurrentPolygon: shapeDrawing.finishCurrentPolygon
    }
  }
}
