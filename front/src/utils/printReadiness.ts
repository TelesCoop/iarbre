/**
 * Lets components loading assets asynchronously (images...) delay the moment
 * the print page declares itself ready for the PDF capture.
 */

const pending = new Set<Promise<unknown>>()

export function registerPrintAsset(asset: Promise<unknown>): void {
  pending.add(asset)
  asset.finally(() => pending.delete(asset)).catch(() => undefined)
}

/**
 * Resolves once every registered asset has settled, or after `timeoutMs`: a
 * missing map must not block the export of the rest of the report.
 */
export async function waitForPrintAssets(timeoutMs = 10_000): Promise<void> {
  const deadline = new Promise<void>((resolve) => setTimeout(resolve, timeoutMs))
  const settled = (async () => {
    while (pending.size > 0) {
      await Promise.allSettled([...pending])
    }
  })()
  await Promise.race([settled, deadline])
}
