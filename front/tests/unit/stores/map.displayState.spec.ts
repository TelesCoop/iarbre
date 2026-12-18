import { describe, it, expect, beforeEach, vi } from "vitest"
import { setActivePinia, createPinia } from "pinia"
import type { PanoramaxPicture } from "maplibre-gl-panoramax"
import { useMapStore } from "@/stores/map"
import { getQPVData } from "@/services/qpvService"
import {
  getPublicBuildingsData,
  type PublicBuildingProperties
} from "@/services/publicBuildingService"
import {
  DataType,
  MapStyle,
  PublicBuildingCategory,
  ALL_PUBLIC_BUILDING_CATEGORIES
} from "@/utils/enum"
import { CADASTRE_DEFAULT_FILL_OPACITY } from "@/utils/mapLayers"

type LayerHandler = (e: unknown) => void
const createdMaps = vi.hoisted(
  () =>
    [] as {
      sources: Set<string>
      layers: Set<string>
      layerHandlers: Record<string, LayerHandler>
      paint: Record<string, unknown>
    }[]
)

vi.mock("maplibre-gl", () => ({
  Map: class {
    sources = new Set<string>()
    layers = new Set<string>()
    layerHandlers: Record<string, LayerHandler> = {}
    paint: Record<string, unknown> = {}

    constructor() {
      createdMaps.push(this)
    }

    isStyleLoaded = () => false
    once = () => undefined
    on = (event: string, layerId: unknown, handler?: LayerHandler) => {
      if (typeof layerId === "string") this.layerHandlers[`${event}:${layerId}`] = handler!
    }
    off = (event: string, layerId: unknown) => {
      if (typeof layerId === "string") delete this.layerHandlers[`${event}:${layerId}`]
    }
    setPaintProperty = (layerId: string, property: string, value: unknown) => {
      this.paint[`${layerId}:${property}`] = value
    }
    queryRenderedFeatures = () => []
    setFilter = () => undefined
    getCanvas = () => ({ style: {} })
    getSource = (id: string) => (this.sources.has(id) ? {} : undefined)
    addSource = (id: string) => {
      if (this.sources.has(id)) throw new Error(`Source "${id}" already exists.`)
      this.sources.add(id)
    }
    removeSource = (id: string) => this.sources.delete(id)
    getLayer = (id: string) => (this.layers.has(id) ? {} : undefined)
    addLayer = ({ id }: { id: string }) => this.layers.add(id)
    removeLayer = (id: string) => this.layers.delete(id)
  },
  NavigationControl: class {}
}))
vi.mock("@/services/qpvService", () => ({ getQPVData: vi.fn() }))
vi.mock("@/services/publicBuildingService", () => ({ getPublicBuildingsData: vi.fn() }))

const DEFAULT_DISPLAY = { filters: [], mapStyle: MapStyle.OSM, overlayLayers: [] }

describe("map store display state", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    createdMaps.length = 0
  })

  it("initMap resets the filters and selections left by a previous visit", () => {
    const store = useMapStore()
    store.toggleFilter(2)
    store.toggleCadastreLayer()
    store.selectedCadastreParcel = { parcelId: "1", section: "AB", numero: "12", surface: null }
    store.selectedPanoramaxPicture = { id: "picture" } as PanoramaxPicture
    store.selectedPublicBuilding = {
      id: 1,
      name: "École Jean Jaurès",
      category: PublicBuildingCategory.ENSEIGNEMENT,
      nature: "Enseignement primaire",
      natureDetaillee: "Ecole élémentaire",
      studentCount: 250,
      educationPriority: "REP+",
      capacity: null
    }

    store.initMap("default", DataType.PLANTABILITY, DEFAULT_DISPLAY)

    expect(store.filteredValues).toEqual([])
    expect(store.visibleOverlayLayers).toEqual([])
    expect(store.selectedCadastreParcel).toBeNull()
    expect(store.selectedPanoramaxPicture).toBeNull()
    expect(store.selectedPublicBuilding).toBeNull()
  })

  it("initMap restores the public building categories, all of them by default", () => {
    const store = useMapStore()

    store.initMap("default", DataType.PLANTABILITY, {
      ...DEFAULT_DISPLAY,
      publicBuildingCategories: [PublicBuildingCategory.SANTE]
    })
    expect(store.selectedPublicBuildingCategories).toEqual([PublicBuildingCategory.SANTE])

    store.initMap("default", DataType.PLANTABILITY, DEFAULT_DISPLAY)
    expect(store.selectedPublicBuildingCategories).toEqual(ALL_PUBLIC_BUILDING_CATEGORIES)
  })

  describe("QPV layer loading", () => {
    let resolveData: (data: GeoJSON.FeatureCollection) => void

    beforeEach(() => {
      vi.mocked(getQPVData).mockReturnValue(
        new Promise((resolve) => {
          resolveData = resolve
        })
      )
    })

    it("does not add the layer when it is toggled off while its data loads", async () => {
      const store = useMapStore()
      store.initMap("default", DataType.PLANTABILITY, DEFAULT_DISPLAY)

      const toggledOn = store.toggleQPVLayer()
      await store.toggleQPVLayer()
      resolveData({ type: "FeatureCollection", features: [] })
      await toggledOn

      expect(createdMaps[0].layers.has("qpv-border")).toBe(false)
    })

    it("adds the source once when two loads overlap", async () => {
      const store = useMapStore()
      store.initMap("default", DataType.PLANTABILITY, DEFAULT_DISPLAY)

      const firstToggledOn = store.toggleQPVLayer()
      await store.toggleQPVLayer()
      const secondToggledOn = store.toggleQPVLayer()
      resolveData({ type: "FeatureCollection", features: [] })
      await Promise.all([firstToggledOn, secondToggledOn])

      expect(createdMaps[0].layers.has("qpv-border")).toBe(true)
    })
  })

  it("shows the public buildings from the start, without listing them in the URL state", () => {
    const store = useMapStore()
    store.initMap("default", DataType.PLANTABILITY, DEFAULT_DISPLAY)

    expect(store.showPublicBuildingsLayer).toBe(true)
    expect(store.visibleOverlayLayers).toEqual([])
  })

  it("fetches the public buildings once for the map and the culture places list", async () => {
    vi.mocked(getPublicBuildingsData).mockResolvedValue({ type: "FeatureCollection", features: [] })
    const store = useMapStore()
    store.initMap("default", DataType.PLANTABILITY, DEFAULT_DISPLAY)

    await store.fetchPublicBuildings()
    await store.togglePublicBuildingsLayer()
    await store.togglePublicBuildingsLayer()

    expect(getPublicBuildingsData).toHaveBeenCalledTimes(1)
    expect(createdMaps[0].layers.has("public-buildings-fill")).toBe(true)
  })

  describe("overlay selections", () => {
    const clickParcel = (parcelId: string) =>
      createdMaps[0].layerHandlers["click:cadastre-fill"]({
        point: { x: 0, y: 0 },
        features: [{ properties: { parcel_id: parcelId, section: "AB", numero: "12" } }]
      })

    beforeEach(() => {
      vi.mocked(getPublicBuildingsData).mockResolvedValue({
        type: "FeatureCollection",
        features: []
      })
    })

    it("hiding an overlay removes its layers, source and click handlers", async () => {
      const store = useMapStore()
      store.initMap("default", DataType.PLANTABILITY, DEFAULT_DISPLAY)
      const map = createdMaps[0]

      await store.toggleCadastreLayer()
      expect(map.layers).toEqual(new Set(["cadastre-fill", "cadastre-border"]))
      expect(map.layerHandlers["click:cadastre-fill"]).toBeDefined()

      await store.toggleCadastreLayer()
      expect(map.layers.size).toBe(0)
      expect(map.sources.size).toBe(0)
      expect(map.layerHandlers).toEqual({})
    })

    it("highlights the clicked parcel and restores the default style when cleared", async () => {
      const store = useMapStore()
      store.initMap("default", DataType.PLANTABILITY, DEFAULT_DISPLAY)
      await store.toggleCadastreLayer()

      clickParcel("P1")
      expect(store.selectedCadastreParcel?.parcelId).toBe("P1")
      expect(createdMaps[0].paint["cadastre-fill:fill-opacity"]).toContain("P1")

      store.clearCadastreSelection()
      expect(store.selectedCadastreParcel).toBeNull()
      expect(createdMaps[0].paint["cadastre-fill:fill-opacity"]).toBe(CADASTRE_DEFAULT_FILL_OPACITY)
    })

    it("selecting a public building clears the parcel, and the other way round", async () => {
      const store = useMapStore()
      store.initMap("default", DataType.PLANTABILITY, DEFAULT_DISPLAY)
      await store.toggleCadastreLayer()

      clickParcel("P1")
      store.selectPublicBuilding({
        id: 7,
        properties: { category: PublicBuildingCategory.SANTE } as PublicBuildingProperties
      })
      expect(store.selectedPublicBuilding?.id).toBe(7)
      expect(store.selectedCadastreParcel).toBeNull()

      clickParcel("P2")
      expect(store.selectedCadastreParcel?.parcelId).toBe("P2")
      expect(store.selectedPublicBuilding).toBeNull()
    })
  })
})
