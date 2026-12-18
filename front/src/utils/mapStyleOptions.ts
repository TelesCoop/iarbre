import type { StyleSpecification } from "maplibre-gl"
import { MapStyle } from "@/utils/enum"
import mapStyles from "@/map/map-style.json"
import { getAppApiUrl, getPublicApiUrl } from "@/api"

export interface MapStyleSource {
  provider: string
  year?: string
  url?: string
}

export interface MapStyleOption {
  value: MapStyle
  label: string
  image: string
  source: MapStyleSource
}

/**
 * Canonical list of background options exposed by `MapBackgroundSelector` and
 * used to build the maplibre-gl attribution at runtime.
 * This is the single source of truth for labels, images and credits.
 * `value` doubles as the key of the matching entry in `map-style.json`'s
 * `sources` object, keeping source metadata in a single place.
 */
export const MAP_STYLE_OPTIONS: MapStyleOption[] = [
  {
    value: MapStyle.OSM,
    label: "Plan",
    image: "/images/plan-ville.png",
    source: {
      provider: "OpenStreetMap Contributors",
      url: "https://www.openstreetmap.org/copyright"
    }
  },
  {
    value: MapStyle.ORTHOPHOTO,
    label: "Orthophoto",
    image: "/images/orthophoto.png",
    source: {
      provider: "Métropole de Lyon",
      year: "2023",
      url: "https://data.grandlyon.com/portail/fr/jeux-de-donnees/dalles-d-orthophotographie-2023-de-la-metropole-de-lyon/donnees"
    }
  },
  {
    value: MapStyle.SATELLITE,
    label: "Satellite",
    image: "/images/satellite.png",
    source: {
      provider: "Esri World Imagery",
      url: "https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9"
    }
  }
]

export const getMapStyleOption = (style: MapStyle): MapStyleOption =>
  MAP_STYLE_OPTIONS.find((opt) => opt.value === style) ?? MAP_STYLE_OPTIONS[0]

/**
 * Build an HTML attribution string for a given map style, suitable for the
 * maplibre-gl attribution widget.
 */
export const buildMapStyleAttribution = (style: MapStyle): string => {
  const option = getMapStyleOption(style)
  const { provider, year, url } = option.source
  const providerHtml = url
    ? `<a href="${url}" target="_blank" rel="noopener">${provider}</a>`
    : provider
  return year ? `${providerHtml} ${year}` : providerHtml
}

/**
 * Inject attributions from the canonical source list into a cloned maplibre
 * style JSON. Each `sources.<MapStyle>` present in the style gets its
 * `attribution` field overwritten with the generated HTML.
 */
export const applyMapStyleAttributions = <T extends { sources?: Record<string, any> }>(
  style: T
): T => {
  if (!style.sources) return style
  for (const option of MAP_STYLE_OPTIONS) {
    const source = style.sources[option.value]
    if (source) {
      source.attribution = buildMapStyleAttribution(option.value)
    }
  }
  return style
}

/**
 * Deep-clone the raw maplibre style JSON for a given MapStyle, inject the
 * backend base URL and the Carto basemap key where needed and apply
 * centralized source attributions. When no Carto key is configured, the
 * `?key=` parameter is dropped so the keyless basemaps are used.
 * Reference: https://maplibre.org/maplibre-gl-js/docs/examples/map-tiles/
 * https://www.reddit.com/r/QGIS/comments/q0su5b/comment/hfabj8f/
 */
export const loadMapStyle = (style: MapStyle): StyleSpecification => {
  const cartoApiKey = import.meta.env.VITE_CARTO_API_KEY
  const rawStyle = JSON.stringify(mapStyles[style])
    .replace(/\{API_BASE_URL\}/g, getPublicApiUrl())
    .replace(/\{APP_API_URL\}/g, getAppApiUrl())
    .replace(/\?key=\{CARTO_API_KEY\}/g, cartoApiKey ? `?key=${cartoApiKey}` : "")
  return applyMapStyleAttributions(JSON.parse(rawStyle)) as StyleSpecification
}
