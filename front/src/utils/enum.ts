export enum GeoLevel {
  TILE = "tile",
  LCZ = "lcz",
  BIOSPHERE_FUNCTIONAL_INTEGRITY = "biosphere_functional_integrity"
}

export enum DataType {
  PLANTABILITY = "plantability",
  VULNERABILITY = "vulnerability",
  CLIMATE_ZONE = "lcz",
  PLANTABILITY_VULNERABILITY = "plantability_vulnerability",
  VEGESTRATE = "vegestrate",
  BIOSPHERE_FUNCTIONAL_INTEGRITY = "biosphere_functional_integrity",
  PET = "pet",
  SHADOW = "shadow",
  PLANTABILITY_2026_5M = "plantabilite2026_5m",
  PLANTABILITY_2026_1M = "plantabilite2026_1m"
}

export enum MapStyle {
  OSM = "osm",
  ORTHOPHOTO = "orthophoto",
  SATELLITE = "satellite",
  CADASTRE = "cadastre"
}

export enum OverlayLayer {
  QPV = "qpv",
  CADASTRE = "cadastre",
  BOUNDARY = "boundary",
  PANORAMAX = "panoramax",
  PUBLIC_BUILDINGS = "public_buildings",
  NETWORKS = "networks"
}

export enum PublicBuildingCategory {
  ENSEIGNEMENT = "enseignement",
  PETITE_ENFANCE = "petite_enfance",
  SANTE = "sante",
  ADMINISTRATIF = "administratif",
  CULTURE = "culture"
}

export const ALL_PUBLIC_BUILDING_CATEGORIES = Object.values(PublicBuildingCategory)

export const PublicBuildingCategoryToLabel: Record<PublicBuildingCategory, string> = {
  [PublicBuildingCategory.ENSEIGNEMENT]: "Enseignement",
  [PublicBuildingCategory.PETITE_ENFANCE]: "Petite enfance",
  [PublicBuildingCategory.SANTE]: "Santé",
  [PublicBuildingCategory.ADMINISTRATIF]: "Administratif",
  [PublicBuildingCategory.CULTURE]: "Culture et loisirs"
}

export enum Network {
  GAZ = "gaz",
  ENEDIS_BT = "enedis_bt",
  RCU = "rcu"
}

export const ALL_NETWORKS = Object.values(Network)

export const NetworkToLabel: Record<Network, string> = {
  [Network.GAZ]: "Gaz",
  [Network.ENEDIS_BT]: "Électricité basse tension",
  [Network.RCU]: "Réseau de chaleur urbain"
}

export const NETWORKS_ACCURACY_WARNING = "Positions indicatives, ne remplace pas une DT-DICT"

export const NETWORKS_ATTRIBUTION_SOURCES: AttributionSource[] = [
  { label: "ORE", url: "https://opendata.agenceore.fr" },
  { label: "Grand Lyon", url: "https://data.grandlyon.com" }
]

export enum SelectionMode {
  POINT = "point",
  POLYGON = "polygon",
  RECTANGLE = "rectangle",
  CIRCLE = "circle",
  ANGLED_RECTANGLE = "angled-rectangle",
  SELECT = "select"
}

export const MapStyleToLabel: Record<MapStyle, string> = {
  [MapStyle.OSM]: "Plan de la ville",
  [MapStyle.ORTHOPHOTO]: "Orthophoto Lyon 2023",
  [MapStyle.SATELLITE]: "Images satellite",
  [MapStyle.CADASTRE]: "Cadastre"
}

export const DataTypeToLabel: Record<DataType, string> = {
  [DataType.PLANTABILITY]: "Score de plantabilité",
  [DataType.CLIMATE_ZONE]: "Zones climatiques locales (ZCL)",
  [DataType.VULNERABILITY]: "Vulnérabilité à la chaleur",
  [DataType.PLANTABILITY_VULNERABILITY]: "Croisement plantabilité et chaleur",
  [DataType.VEGESTRATE]: "Inventaire des strates végétales (Végéstrate)",
  [DataType.BIOSPHERE_FUNCTIONAL_INTEGRITY]: "Intégrité fonctionnelle de la biosphère",
  [DataType.PET]: "Confort thermique dans la rue",
  [DataType.SHADOW]: "Ombre dans la rue",
  [DataType.PLANTABILITY_2026_5M]: "Plantabilité 2026 - 5 m (Villeurbanne)",
  [DataType.PLANTABILITY_2026_1M]: "Plantabilité 2026 - 1 m (Villeurbanne)"
}

export const DataTypeToGeolevel: Record<DataType, GeoLevel> = {
  [DataType.PLANTABILITY]: GeoLevel.TILE,
  [DataType.CLIMATE_ZONE]: GeoLevel.LCZ,
  [DataType.VULNERABILITY]: GeoLevel.LCZ,
  [DataType.PLANTABILITY_VULNERABILITY]: GeoLevel.TILE,
  [DataType.BIOSPHERE_FUNCTIONAL_INTEGRITY]: GeoLevel.BIOSPHERE_FUNCTIONAL_INTEGRITY,
  [DataType.VEGESTRATE]: GeoLevel.TILE,
  [DataType.PET]: GeoLevel.TILE,
  [DataType.SHADOW]: GeoLevel.TILE,
  [DataType.PLANTABILITY_2026_5M]: GeoLevel.TILE,
  [DataType.PLANTABILITY_2026_1M]: GeoLevel.TILE
}

export const DataTypeToSourceDate: Partial<Record<DataType, string>> = {
  [DataType.CLIMATE_ZONE]: "2022-07",
  [DataType.PLANTABILITY]: "2025-03",
  [DataType.VULNERABILITY]: "2024-09"
}

export interface AttributionSource {
  label: string
  url: string
}

const SOLWEIG_SOURCE: AttributionSource = {
  label: "IArbre",
  url: "https://github.com/TelesCoop/solweig-gpu"
}

const PLANTABILITY_NOTICE_URL =
  "https://documents.exo-dev.fr/notice_utilisation_calque_plantabilite_lyon_V1.pdf"

export const DataTypeToAttributionSource: Record<DataType, AttributionSource> = {
  [DataType.CLIMATE_ZONE]: {
    label: `CEREMA (${DataTypeToSourceDate[DataType.CLIMATE_ZONE]})`,
    url: "https://www.data.gouv.fr/en/datasets/cartographie-des-zones-climatiques-locales-lcz-de-83-aires-urbaines-de-plus-de-50-000-habitants-2022/"
  },
  [DataType.PLANTABILITY]: {
    label: `IArbre (${DataTypeToSourceDate[DataType.PLANTABILITY]})`,
    url: PLANTABILITY_NOTICE_URL
  },
  [DataType.VULNERABILITY]: {
    label: `Grand Lyon (${DataTypeToSourceDate[DataType.VULNERABILITY]})`,
    url: "https://geoweb.grandlyon.com/portal/apps/storymaps/collections/7e7862ec92694601a7085074dcaf7481?item=3"
  },
  [DataType.PLANTABILITY_VULNERABILITY]: {
    label: "IArbre",
    url: PLANTABILITY_NOTICE_URL
  },
  [DataType.VEGESTRATE]: {
    label: "IArbre",
    url: "https://github.com/TelesCoop/vegestrate/releases/tag/v2.0-metropole-lyon-ir-2023"
  },
  [DataType.BIOSPHERE_FUNCTIONAL_INTEGRITY]: {
    label: "2025 Emile Balembois",
    url: "https://millenaire3.grandlyon.com/ressources/2025/changement-climatique-comment-territorialiser-la-responsabilite-de-la-metropole-de-lyon-dans-le-depassement-des-limites-planetaires"
  },
  [DataType.PET]: SOLWEIG_SOURCE,
  [DataType.SHADOW]: SOLWEIG_SOURCE,
  [DataType.PLANTABILITY_2026_5M]: { label: "IArbre", url: PLANTABILITY_NOTICE_URL },
  [DataType.PLANTABILITY_2026_1M]: { label: "IArbre", url: PLANTABILITY_NOTICE_URL }
}

const DOCUMENTATION_BASE_URL =
  "https://erasme.notion.site/Documentation-IA-rbre-33444e49a3ad80af8d9ef01b578e1192"

const PLANTABILITY_DOCUMENTATION_URL =
  "https://erasme.notion.site/Lire-le-score-de-plantabilit-33444e49a3ad8080bb66f23ad06bb6a1"

export const DataTypeToDocumentationUrl: Record<DataType, string> = {
  [DataType.PLANTABILITY]: PLANTABILITY_DOCUMENTATION_URL,
  [DataType.VULNERABILITY]:
    "https://erasme.notion.site/Comprendre-l-atlas-de-vuln-rabilit-la-chaleur-33644e49a3ad80878f83fa021241cbd1",
  [DataType.PLANTABILITY_VULNERABILITY]:
    "https://erasme.notion.site/Croisement-plantabilit-vuln-rabilit-la-chaleur-33644e49a3ad80b9a0aeeba0910920f8",
  [DataType.VEGESTRATE]:
    "https://erasme.notion.site/L-inventaire-du-v-g-tal-stratifi-expliqu-33644e49a3ad805d95e2de361988c45d",
  [DataType.CLIMATE_ZONE]: DOCUMENTATION_BASE_URL,
  [DataType.BIOSPHERE_FUNCTIONAL_INTEGRITY]:
    "https://erasme.notion.site/L-indice-fonctionnel-de-biodiversit-et-comment-il-est-construit-35244e49a3ad802992acd04add0f7c57",
  [DataType.PET]: "https://www.sciencedirect.com/science/article/abs/pii/S0360132325007188",
  [DataType.SHADOW]: SOLWEIG_SOURCE.url,
  [DataType.PLANTABILITY_2026_5M]: PLANTABILITY_DOCUMENTATION_URL,
  [DataType.PLANTABILITY_2026_1M]: PLANTABILITY_DOCUMENTATION_URL
}

export enum VulnerabilityCategory {
  EXPOSITION = "Exposition",
  CAPACITY_TO_FACE = "Difficulté à faire face",
  SENSIBILITY = "Sensibilité"
}

export const VulnerabilityCategoryToIcon: Record<VulnerabilityCategory, string> = {
  [VulnerabilityCategory.EXPOSITION]: "heat",
  [VulnerabilityCategory.CAPACITY_TO_FACE]: "capacity",
  [VulnerabilityCategory.SENSIBILITY]: "people"
}

export const VulnerabilityCategoryToDescription: Record<VulnerabilityCategory, string> = {
  [VulnerabilityCategory.EXPOSITION]: "Facteurs liés à l'exposition à la chaleur",
  [VulnerabilityCategory.CAPACITY_TO_FACE]: "Facteurs de capacité d'adaptation",
  [VulnerabilityCategory.SENSIBILITY]: "Facteurs de sensibilité de la population"
}

export const VulnerabilityCategoryOrder = [
  VulnerabilityCategory.EXPOSITION,
  VulnerabilityCategory.CAPACITY_TO_FACE,
  VulnerabilityCategory.SENSIBILITY
]
