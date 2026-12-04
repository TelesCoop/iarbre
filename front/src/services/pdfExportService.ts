import { getFullBaseApiUrl } from "@/api"
import type { ZonePolygon } from "@/stores/zone"
import type { CoverSnapshot } from "@/stores/dashboard"
import type { DashboardBbox } from "@/types/dashboard"

export interface ExportScope {
  scale: "metropole" | "commune" | "zone"
  cityCode: string | null
  geometry: ZonePolygon | null
  /** Cover map already rendered by the page, so the print page need not render it */
  cover: CoverSnapshot | null
}

// Above this size the snapshot is not sent: the print page renders the map.
const COVER_IMAGE_MAX_LENGTH = 2_000_000

/**
 * Scope stored by the export endpoint for the print page. The API renders
 * keys in camelCase, so the `city_code` sent at export time comes back as
 * `cityCode`.
 */
export async function fetchExportScope(token: string): Promise<ExportScope | null> {
  const res = await fetch(`${getFullBaseApiUrl()}/dashboard/export-scope/${token}/`, {
    credentials: "include"
  })
  if (!res.ok) return null
  const stored = (await res.json()) as Record<string, unknown>
  const coverImage = stored.coverImage as string | undefined
  const coverBbox = stored.coverBbox as DashboardBbox | undefined
  return {
    scale: (stored.scale as ExportScope["scale"]) ?? "metropole",
    cityCode: (stored.cityCode as string | undefined) ?? null,
    geometry: (stored.geometry as ZonePolygon | undefined) ?? null,
    cover: coverImage && coverBbox ? { bbox: coverBbox, dataUrl: coverImage } : null
  }
}

export async function exportDashboardPdf(
  scope: {
    scale: string
    cityCode?: string | null
    geometry?: unknown
  },
  signal: AbortSignal,
  cover: CoverSnapshot | null = null
): Promise<Blob> {
  const body: Record<string, unknown> = { scale: scope.scale }
  if (scope.cityCode) body.city_code = scope.cityCode
  if (scope.geometry) body.geometry = scope.geometry
  if (cover && cover.dataUrl.length <= COVER_IMAGE_MAX_LENGTH) {
    body.cover_image = cover.dataUrl
    body.cover_bbox = cover.bbox
  }

  const res = await fetch(`${getFullBaseApiUrl()}/dashboard/export-pdf/`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal
  })
  if (!res.ok) throw new Error(`export failed: ${res.status}`)
  return res.blob()
}
