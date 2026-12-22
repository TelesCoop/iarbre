/// <reference types="cypress" />
import HourlyRasterToggle from "@/components/contextTools/HourlyRasterToggle.vue"
import { useMapStore } from "@/stores/map"
import { DataType } from "@/utils/enum"

describe("HourlyRasterToggle", () => {
  beforeEach(() => {
    cy.mount(HourlyRasterToggle)
    cy.window().then(() => {
      useMapStore().selectedDataType = DataType.PET
    })
  })

  it("switches between comfort and shadow", () => {
    cy.get('[role="switch"]').should("have.attr", "aria-checked", "false").click()
    cy.get('[role="switch"]').should("have.attr", "aria-checked", "true")
    cy.window().should(() => expect(useMapStore().selectedDataType).to.eq(DataType.SHADOW))

    cy.get('[role="switch"]').click()
    cy.get('[role="switch"]').should("have.attr", "aria-checked", "false")
    cy.window().should(() => expect(useMapStore().selectedDataType).to.eq(DataType.PET))
  })

  it("selects a layer from its label and ignores the active one", () => {
    cy.window().then(() => cy.spy(useMapStore(), "changeDataType").as("changeDataType"))

    cy.get(`#hourly-raster-toggle-${DataType.PET}`).click()
    cy.get("@changeDataType").should("not.have.been.called")

    cy.get(`#hourly-raster-toggle-${DataType.SHADOW}`).click()
    cy.get("@changeDataType").should("have.been.calledOnceWith", DataType.SHADOW)
  })
})
