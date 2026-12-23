/// <reference types="cypress" />
import PlantabilityLegend from "@/components/map/legend/PlantabilityLegend.vue"
import VulnerabilityLegend from "@/components/map/legend/VulnerabilityLegend.vue"
import ClimateZoneLegend from "@/components/map/legend/ClimateZoneLegend.vue"
import MapLegend from "@/components/map/legend/MapLegend.vue"
import { useMapStore } from "@/stores/map"
import { DataType } from "@/utils/enum"

describe("Map legends", () => {
  it("renders correctly plantability legend", () => {
    cy.mount(PlantabilityLegend)
    cy.contains("Plantable")
    cy.contains("Non plantable")
    cy.window().then(() => {
      useMapStore().selectedDataType = DataType.PLANTABILITY
    })
    cy.get('[data-score="0"]').should("have.class", "bg-scale-0")
    cy.window().then(() => {
      useMapStore().selectedDataType = DataType.PLANTABILITY_2026_1M
    })
    cy.get('[data-score="0"]').should("have.class", "bg-scale-0-2026")
    cy.get('[data-score="2"]').should("have.class", "bg-scale-2")
  })

  it("renders correctly vulnerability legend", () => {
    cy.mount(VulnerabilityLegend)
  })

  it("renders correctly lcz legend", () => {
    cy.mount(ClimateZoneLegend)

    cy.get('[data-cy="climate-zones-legend"]').should("be.visible")

    // Test zone indicators are present
    cy.get('[data-zone="1"]').should("be.visible")
    cy.get('[data-zone="A"]').should("be.visible")
    cy.get('[data-zone="G"]').should("be.visible")

    // Test expand/collapse functionality
    cy.contains("Afficher les détails").should("be.visible")
    cy.contains("Afficher les détails").click()
    cy.contains("Masquer les détails").should("be.visible")

    // Test that detailed view shows zone descriptions
    cy.contains("LCZ 1 :").should("be.visible")
    cy.contains("LCZ A :").should("be.visible")

    // Test zone clicking for filter toggle
    cy.get('[data-zone="1"]').first().click()
    cy.get('[data-zone="1"]').first().should("have.class", "border-2")
  })

  it("renders the source link", () => {
    cy.mount(MapLegend)
    cy.window().then(() => {
      useMapStore().selectedDataType = DataType.PLANTABILITY
    })
    cy.get(".legend-attribution a")
      .should("contain.text", "IArbre")
      .and("have.attr", "href")
      .and("include", "notice_utilisation_calque_plantabilite")
  })

  it("renders the PET legend with year and hour", () => {
    cy.mount(MapLegend)
    cy.window().then(() => {
      useMapStore().selectedDataType = DataType.PET
    })
    cy.contains("Confort thermique dans la rue - 2090 - 16h")
    cy.get('[data-cy="hourly-raster-legend"] [role="listitem"]').should("have.length", 6)
    cy.get('[data-cy="hourly-raster-legend"] [role="listitem"]')
      .first()
      .should(
        "have.attr",
        "title",
        "13 - 18 °C - Légèrement frais : Léger stress dû au froid - Cliquez pour activer le filtre"
      )
      .click()
    cy.get('[data-cy="hourly-raster-legend"] [role="listitem"]')
      .first()
      .should(
        "have.attr",
        "title",
        "13 - 18 °C - Légèrement frais : Léger stress dû au froid - Cliquez pour désactiver le filtre"
      )
  })
})
