/// <reference types="cypress" />
import Plantability2026FactorTable from "@/components/contextData/Plantability2026FactorTable.vue"
import { DataType, GeoLevel } from "@/utils/enum"

const pointData = (factors: object[], rawScore: number, plantabilityIndice: number) => ({
  id: "1m-1-1",
  plantabilityIndice,
  plantabilityNormalizedIndice: 8,
  geolevel: GeoLevel.TILE,
  datatype: DataType.PLANTABILITY_2026_1M,
  details: { top5LandUse: {}, factors, rawScore }
})

describe("Plantability2026FactorTable", () => {
  it("lists each factor with weight, coverage and contribution, then raw and final scores", () => {
    cy.mount(Plantability2026FactorTable, {
      props: {
        data: pointData(
          [
            { name: "Réseau Fibre", weight: 2, coverage: 100, contribution: 2, blocking: false },
            {
              name: "Pistes cyclable",
              weight: -1,
              coverage: 5,
              contribution: -0.05,
              blocking: false
            }
          ],
          1.95,
          0.9
        )
      }
    })

    cy.get('[data-cy="factor-row"]').should("have.length", 2)
    cy.get('[data-cy="factor-row"]')
      .first()
      .should("contain", "Réseau Fibre")
      .and("contain", "+2")
      .and("contain", "100 %")
    cy.get('[data-cy="factor-row"]').last().should("contain", "-0,05")
    cy.get('[data-cy="raw-score"]').should("contain", "+1,95")
    cy.get('[data-cy="final-score"]').should("contain", "+0,9")
  })

  it("marks blocking factors and a blocked final score", () => {
    cy.mount(Plantability2026FactorTable, {
      props: {
        data: pointData(
          [{ name: "Bâtiments", weight: -5, coverage: 100, contribution: -5, blocking: true }],
          0,
          -100
        )
      }
    })

    cy.get('[data-cy="factor-row"]').should("contain", "bloquant")
    cy.get('[data-cy="final-score"]').should("contain", "non plantable")
  })

  it("renders nothing without factor details", () => {
    cy.mount(Plantability2026FactorTable, {
      props: { data: { ...pointData([], 0, 0), details: { top5LandUse: {} } } }
    })

    cy.get('[data-cy="plantability-2026-factor-table"]').should("not.exist")
  })
})
