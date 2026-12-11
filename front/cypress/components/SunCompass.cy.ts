/// <reference types="cypress" />
import SunCompass from "@/components/map/legend/SunCompass.vue"
import { useMapStore } from "@/stores/map"

const rotationOf = (transform: string) => Number(/rotate\(([-\d.]+)/.exec(transform)![1])

const sunTransform = () => cy.get('[data-cy="sun-compass-sun"]').invoke("attr", "transform")

describe("SunCompass", () => {
  beforeEach(() => {
    cy.mount(SunCompass)
    cy.window().then(() => {
      Object.assign(useMapStore(), { rasterHour: 16, currentBearing: 0 })
    })
  })

  it("names the sun direction for the hour", () => {
    cy.getBySel("sun-compass")
      .should("contain.text", "Sud-ouest")
      .and("have.attr", "aria-label")
      .and("contain", "à 16h")

    cy.window().then(() => {
      useMapStore().rasterHour = 20
    })
    cy.getBySel("sun-compass")
      .should("contain.text", "Ouest")
      .and("have.attr", "aria-label")
      .and("contain", "à 20h")
  })

  it("turns the sun with the map", () => {
    sunTransform().then((transform) => {
      const northUp = rotationOf(transform!)
      cy.window().then(() => {
        useMapStore().currentBearing = 90
      })
      sunTransform().should((rotated) =>
        expect(rotationOf(rotated!)).to.be.closeTo(northUp - 90, 0.01)
      )
    })
  })
})
