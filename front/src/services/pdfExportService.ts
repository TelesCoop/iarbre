import { getFullBaseApiUrl } from "@/api"
import type { ZonePolygon } from "@/stores/zone"

export interface ExportScope {
  scale: "metropole" | "commune" | "zone"
  cityCode: string | null
  geometry: ZonePolygon | null
}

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
  return {
    scale: (stored.scale as ExportScope["scale"]) ?? "metropole",
    cityCode: (stored.cityCode as string | undefined) ?? null,
    geometry: (stored.geometry as ZonePolygon | undefined) ?? null
  }
}

export async function exportDashboardPdf(
  scope: {
    scale: string
    cityCode?: string | null
    geometry?: unknown
  },
  signal: AbortSignal
): Promise<Blob> {
  const body: Record<string, unknown> = { scale: scope.scale }
  if (scope.cityCode) body.city_code = scope.cityCode
  if (scope.geometry) body.geometry = scope.geometry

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
