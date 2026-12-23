/**
 * Style constants for overlay map layers (QPV, communes boundaries, cadastre, public buildings, networks).
 * These constants centralise colors and widths so that visual changes
 * only need to be made in one place.
 */

import { Network, PublicBuildingCategory } from "@/utils/enum"

function getCssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

// ---------------------------------------------------------------------------
// QPV (Quartiers Prioritaires de la Ville)
// ---------------------------------------------------------------------------

/** White halo drawn behind the QPV line so it stays legible on every basemap. */
export const QPV_CASING_COLOR = "#FFFFFF"
export const QPV_CASING_WIDTH = 6
export const QPV_CASING_OPACITY = 0.9

/** Main QPV border colour. */
export const QPV_BORDER_COLOR = getCssVar("--color-primary-900")
export const QPV_BORDER_WIDTH = 2.5
export const QPV_BORDER_OPACITY = 1

// ---------------------------------------------------------------------------
// Communes (city boundaries)
// ---------------------------------------------------------------------------
export const CITY_CASING_COLOR = "#FFFFFF"
export const CITY_CASING_WIDTH = 6
export const CITY_CASING_OPACITY = 0.9

export const CITY_BORDER_COLOR = getCssVar("--color-primary-500")
export const CITY_BORDER_WIDTH = 2.5
export const CITY_BORDER_OPACITY = 0.7

// ---------------------------------------------------------------------------
// Cadastre
// ---------------------------------------------------------------------------

export const CADASTRE_COLOR = "#8B6914"
export const CADASTRE_BORDER_WIDTH = 1
export const CADASTRE_BORDER_OPACITY = 0.5
export const CADASTRE_SELECTED_BORDER_WIDTH = 3
export const CADASTRE_SELECTED_BORDER_OPACITY = 1
export const CADASTRE_SELECTED_FILL_OPACITY = 0.3
export const CADASTRE_DEFAULT_FILL_OPACITY = 0.05

// ---------------------------------------------------------------------------
// Public buildings
// ---------------------------------------------------------------------------

export const PUBLIC_BUILDING_COLORS: Record<PublicBuildingCategory, string> = {
  [PublicBuildingCategory.ENSEIGNEMENT]: "#7048E8",
  [PublicBuildingCategory.PETITE_ENFANCE]: "#1C7ED6",
  [PublicBuildingCategory.SANTE]: "#E03131",
  [PublicBuildingCategory.ADMINISTRATIF]: "#495057",
  [PublicBuildingCategory.CULTURE]: "#C2255C"
}
export const PUBLIC_BUILDING_FILL_OPACITY = 0.25
export const PUBLIC_BUILDING_BORDER_COLOR = "#000000"
export const PUBLIC_BUILDING_BORDER_WIDTH = 3
export const PUBLIC_BUILDING_SELECTED_BORDER_WIDTH = 5
export const PUBLIC_BUILDING_CIRCLE_RADIUS = 5
export const PUBLIC_BUILDING_SELECTED_CIRCLE_RADIUS = 8
export const PUBLIC_BUILDING_CIRCLE_STROKE_COLOR = "#FFFFFF"
export const PUBLIC_BUILDING_CIRCLE_STROKE_WIDTH = 1.5

// ---------------------------------------------------------------------------
// Panoramax
// ---------------------------------------------------------------------------

export const PANORAMAX_SEQUENCE_COLOR = "#FF6F00"
export const PANORAMAX_SEQUENCE_OPACITY = 0.75

export const PANORAMAX_PICTURE_360_COLOR = "#2962FF"
export const PANORAMAX_PICTURE_FLAT_COLOR = "#FF6F00"
export const PANORAMAX_PICTURE_STROKE_COLOR = "#FFFFFF"
export const PANORAMAX_PICTURE_STROKE_WIDTH = 1.2
export const PANORAMAX_PICTURE_OPACITY = 0.9
export const PANORAMAX_SELECTED_PICTURE_COLOR = getCssVar("--color-primary-900")
export const PANORAMAX_SELECTED_PICTURE_STROKE_WIDTH = 3

// ---------------------------------------------------------------------------
// Networks
// ---------------------------------------------------------------------------

/**
 * Colour code of buried networks used on French site markings (electricity red, heating purple),
 * except gas: its yellow is lost in the plantability palette, blue is the hue that palette lacks.
 */
export const NETWORK_COLORS: Record<Network, string> = {
  [Network.GAZ]: "#3B5BDB",
  [Network.ENEDIS_BT]: "#E03131",
  [Network.RCU]: "#9C36B5"
}
export const NETWORK_FILL_OPACITY = 0.6
export const NETWORKS_MIN_ZOOM = 15
