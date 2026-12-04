import type { ExpressionSpecification } from "maplibre-gl"
import { DataType } from "@/utils/enum"
import { PLANTABILITY_COLOR_MAP } from "@/utils/plantability"
import { VULNERABILITY_COLOR_MAP, type VulnerabilityMode } from "@/utils/vulnerability"
import { CLIMATE_ZONE_MAP_COLOR_MAP } from "@/utils/climateZone"
import { VEGESTRATE_COLOR_MAP } from "@/utils/vegetation"
import {
  BIOSPHERE_CLASSES,
  BIOSPHERE_DETAIL_CLASSES,
  BIOSPHERE_DETAIL_ZOOM,
  toColorMap
} from "@/utils/biosphere_functional_integrity"
import { generateBivariateColorExpression } from "@/utils/plantability_vulnerability"

export type VectorDataType = Exclude<DataType, DataType.PET | DataType.SHADOW>

/**
 * MapLibre `fill-color` expression of every vector data type, shared by the
 * interactive map and the static maps of the dashboard report.
 * Reference: https://docs.mapbox.com/style-spec/reference/expressions
 */
export const buildFillColorMap = (
  vulnerabilityMode: VulnerabilityMode
): Record<VectorDataType, ExpressionSpecification> =>
  ({
    [DataType.PLANTABILITY]: ["match", ["get", "indice"], ...PLANTABILITY_COLOR_MAP],
    [DataType.VULNERABILITY]: [
      "match",
      ["get", `indice_${vulnerabilityMode}`],
      ...VULNERABILITY_COLOR_MAP
    ],
    [DataType.CLIMATE_ZONE]: ["match", ["get", "indice"], ...CLIMATE_ZONE_MAP_COLOR_MAP],
    [DataType.BIOSPHERE_FUNCTIONAL_INTEGRITY]: [
      "step",
      ["zoom"],
      ["step", ["get", "indice"], ...toColorMap(BIOSPHERE_CLASSES)],
      BIOSPHERE_DETAIL_ZOOM,
      ["step", ["get", "indice"], ...toColorMap(BIOSPHERE_DETAIL_CLASSES)]
    ],
    [DataType.PLANTABILITY_VULNERABILITY]: generateBivariateColorExpression(vulnerabilityMode),
    [DataType.VEGESTRATE]: ["match", ["get", "indice"], ...VEGESTRATE_COLOR_MAP]
  }) as unknown as Record<VectorDataType, ExpressionSpecification>
