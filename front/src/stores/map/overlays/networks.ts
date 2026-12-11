import { ref } from "vue"
import type { ExpressionSpecification, Map } from "maplibre-gl"
import { getFullBaseApiUrl } from "@/api"
import { MAX_ZOOM } from "@/utils/constants"
import { ALL_NETWORKS, Network } from "@/utils/enum"
import { NETWORK_COLORS, NETWORK_FILL_OPACITY, NETWORKS_MIN_ZOOM } from "@/utils/mapLayers"
import { toggleValue } from "@/utils/array"
import { defineOverlay, type OverlayContext } from "./defineOverlay"

const SOURCE_ID = "networks-source"
const FILL_LAYER = "networks-fill"

export const useNetworksOverlay = ({ mapInstances }: OverlayContext) => {
  const selectedNetworks = ref<Network[]>(ALL_NETWORKS)

  const applyNetworkFilter = (map: Map) => {
    if (!map.getLayer(FILL_LAYER)) return
    map.setFilter(FILL_LAYER, ["in", ["get", "network"], ["literal", selectedNetworks.value]])
  }

  const overlay = defineOverlay({
    name: "networks",
    sourceId: SOURCE_ID,
    source: () => ({
      type: "vector",
      tiles: [`${getFullBaseApiUrl()}/tiles/networks/{z}/{x}/{y}.mvt`],
      minzoom: NETWORKS_MIN_ZOOM,
      maxzoom: MAX_ZOOM - 1
    }),
    layers: [
      {
        id: FILL_LAYER,
        type: "fill",
        source: SOURCE_ID,
        "source-layer": "networks--networks",
        minzoom: NETWORKS_MIN_ZOOM,
        paint: {
          "fill-color": [
            "match",
            ["get", "network"],
            ...Object.entries(NETWORK_COLORS).flat(),
            NETWORK_COLORS[Network.GAZ]
          ] as unknown as ExpressionSpecification,
          "fill-opacity": NETWORK_FILL_OPACITY
        }
      }
    ],
    onAdded: applyNetworkFilter
  })

  const toggleNetwork = (network: Network) => {
    selectedNetworks.value = toggleValue(selectedNetworks.value, network)
    mapInstances().forEach(applyNetworkFilter)
  }

  return { overlay, selectedNetworks, toggleNetwork }
}
