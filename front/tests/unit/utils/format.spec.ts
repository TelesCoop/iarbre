import { describe, it, expect } from "vitest"
import { textMatcher } from "@/utils/format"

describe("textMatcher", () => {
  it("matches a regex case-insensitively", () => {
    const matches = textMatcher("^les (grandes|subs)")
    expect(matches("Les Grandes Locos")).toBe(true)
    expect(matches("Les Subsistances")).toBe(true)
    expect(matches("Arty Farty")).toBe(false)
  })

  it("ignores accents in the name", () => {
    expect(textMatcher("theatre")("Théâtre de la Croix-Rousse")).toBe(true)
  })

  it("searches an invalid regex as plain text", () => {
    const matches = textMatcher("Hotel (71")
    expect(matches("Hotel (71) annexe")).toBe(true)
    expect(matches("Hotel 71")).toBe(false)
  })
})
