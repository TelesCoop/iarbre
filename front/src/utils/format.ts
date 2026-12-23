export const capitalize = (str: string) => str.charAt(0).toUpperCase() + str.slice(1)

export const formatNumber = (value: number, digits = 1) =>
  value.toLocaleString("fr-FR", { minimumFractionDigits: digits, maximumFractionDigits: digits })

export const formatSurface = (m2: number) =>
  m2 >= 1_000_000
    ? `${(m2 / 1_000_000).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} km²`
    : `${Math.round(m2).toLocaleString("fr-FR")} m²`

const stripAccents = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "")

/** Case-insensitive regex test, accents ignored; an invalid regex is searched as plain text. */
export const textMatcher = (query: string) => {
  let pattern: RegExp
  try {
    pattern = new RegExp(query, "i")
  } catch {
    pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i")
  }
  return (text: string) => pattern.test(text) || pattern.test(stripAccents(text))
}
