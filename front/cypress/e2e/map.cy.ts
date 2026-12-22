/// <reference types="cypress" />
import { MapStyle } from "../../src/utils/enum"
import { RASTER_LAYERS } from "../../src/utils/rasterLayers"
import { GEOCODER_API_URL } from "../../src/utils/geocoder"
import { LocalStorageHandler } from "../../src/utils/LocalStorageHandler"

const MOBILE_VIEWPORT = { width: 375, height: 667 }
const DESKTOP_VIEWPORT = { width: 1440, height: 900 }

describe("Map - Desktop", () => {
  beforeEach(() => {
    cy.viewport(DESKTOP_VIEWPORT.width, DESKTOP_VIEWPORT.height)
    LocalStorageHandler.setItem("hasVisitedBefore", true)
    cy.intercept("GET", "**/api/v1/qpv/", { fixture: "qpv.json" }).as("qpvData")
    cy.visit("/pet_index/13/45.07126/5.55430")
    cy.get("@consoleInfo").should("have.been.calledWith", "cypress: map data orthophoto loaded")
    cy.get("@consoleInfo").should("have.been.calledWith", "cypress: layer pet_index loaded")
    cy.wait(150) // eslint-disable-line cypress/no-unnecessary-waiting
  })

  it("loads with the default raster layer", () => {
    cy.getBySel("raster-legend").should("exist")
    cy.getBySel("map-component").should("exist")
  })

  it("changes map style via background selector", () => {
    cy.getBySel("bg-selector-toggle").should("be.visible").click()
    cy.get(`[data-cy="bg-option-${MapStyle.SATELLITE}"]`).should("be.visible").click()
    cy.get("@consoleInfo").should("have.been.calledWith", "cypress: layer pet_index loaded")
    cy.get("@consoleInfo").should("not.have.been.calledWith", "cypress: QPV data loaded") // #344

    cy.getBySel("bg-selector-toggle").should("be.visible").click()
    cy.get(`[data-cy="bg-option-${MapStyle.OSM}"]`).should("be.visible").click()
    cy.get("@consoleInfo").should("have.been.calledWith", "cypress: layer pet_index loaded")
  })

  it("changes to orthophoto map style", () => {
    cy.getBySel("bg-selector-toggle").should("be.visible").click()
    cy.get(`[data-cy="bg-option-${MapStyle.ORTHOPHOTO}"]`).should("be.visible").click()
    cy.get("@consoleInfo").should("have.been.calledWith", "cypress: layer pet_index loaded")

    cy.getBySel("bg-selector-toggle").should("be.visible").click()
    cy.get(`[data-cy="bg-option-${MapStyle.OSM}"]`).should("be.visible").click()
    cy.get("@consoleInfo").should("have.been.calledWith", "cypress: layer pet_index loaded")
  })

  it("switches raster layer via sidebar", () => {
    // Desktop uses sidebar layer switcher (filter visible to exclude mobile hidden elements)
    cy.getBySel("layer-switcher").filter(":visible").should("be.visible").click()
    cy.get(".select-option-label").contains(RASTER_LAYERS[1].label).click()

    cy.getBySel("layer-switcher").filter(":visible").should("be.visible").click()
    cy.get(".select-option-label").contains(RASTER_LAYERS[0].label).click()
    cy.getBySel("hour-slider").filter(":visible").should("be.visible")
  })

  it("renders layer toggle buttons in the bottom-left controls", () => {
    cy.getBySel("bottom-left-controls").should("be.visible")

    // The three layer chips must live inside the bottom-left stack,
    // stacked below the background selector.
    cy.getBySel("bottom-left-controls").within(() => {
      cy.getBySel("bg-selector-toggle").should("be.visible")
      cy.getBySel("qpv-toggle").should("be.visible").and("contain.text", "QPV")
      cy.getBySel("cadastre-toggle").should("be.visible").and("contain.text", "Cadastre")
      cy.getBySel("boundary-toggle").should("be.visible").and("contain.text", "Communes")
    })

    // Positioned in the bottom-left quadrant of the viewport.
    cy.getBySel("bottom-left-controls").then(($el) => {
      const rect = $el[0].getBoundingClientRect()
      expect(rect.left).to.be.lessThan(DESKTOP_VIEWPORT.width / 2)
      expect(rect.bottom).to.be.greaterThan(DESKTOP_VIEWPORT.height / 2)
    })
  })

  it("adds QPV layer when toggled", () => {
    // Desktop QPV toggle is in the sidebar
    cy.getBySel("qpv-toggle").filter(":visible").should("be.visible").click()
    cy.mapCheckQPVLayer(true)

    cy.getBySel("qpv-toggle").filter(":visible").should("be.visible").click()
    cy.mapCheckQPVLayer(false)
  })

  it("maintains QPV layer when switching data layers", () => {
    cy.getBySel("qpv-toggle").filter(":visible").should("be.visible").click()
    cy.mapCheckQPVLayer(true)

    cy.getBySel("layer-switcher").filter(":visible").should("be.visible").click()
    cy.get(".select-option-label").contains(RASTER_LAYERS[1].label).click()
    cy.mapCheckQPVLayer(true)

    cy.getBySel("layer-switcher").filter(":visible").should("be.visible").click()
    cy.get(".select-option-label").contains(RASTER_LAYERS[0].label).click()
    cy.mapCheckQPVLayer(true)
  })

  it("maintains QPV layer when switching basemap styles", () => {
    cy.getBySel("qpv-toggle").filter(":visible").should("be.visible").click()
    cy.mapCheckQPVLayer(true)

    cy.getBySel("bg-selector-toggle").should("be.visible").click()
    cy.get(`[data-cy="bg-option-${MapStyle.SATELLITE}"]`).should("be.visible").click()
    cy.mapCheckQPVLayer(true)

    cy.getBySel("bg-selector-toggle").should("be.visible").click()
    cy.get(`[data-cy="bg-option-${MapStyle.OSM}"]`).should("be.visible").click()
    cy.mapCheckQPVLayer(true)
  })

  it("adds cadastre layer when toggled", () => {
    cy.getBySel("cadastre-toggle").filter(":visible").should("be.visible").click()
    cy.mapCheckCadastreLayer(true)

    cy.getBySel("cadastre-toggle").filter(":visible").should("be.visible").click()
    cy.mapCheckCadastreLayer(false)
  })

  it("maintains cadastre layer when switching data layers", () => {
    cy.getBySel("cadastre-toggle").filter(":visible").should("be.visible").click()
    cy.mapCheckCadastreLayer(true)

    cy.getBySel("layer-switcher").filter(":visible").should("be.visible").click()
    cy.get(".select-option-label").contains(RASTER_LAYERS[1].label).click()
    cy.mapCheckCadastreLayer(true)

    cy.getBySel("layer-switcher").filter(":visible").should("be.visible").click()
    cy.get(".select-option-label").contains(RASTER_LAYERS[0].label).click()
    cy.mapCheckCadastreLayer(true)
  })

  it("maintains cadastre layer when switching basemap styles", () => {
    cy.getBySel("cadastre-toggle").filter(":visible").should("be.visible").click()
    cy.mapCheckCadastreLayer(true)

    cy.getBySel("bg-selector-toggle").should("be.visible").click()
    cy.get(`[data-cy="bg-option-${MapStyle.SATELLITE}"]`).should("be.visible").click()
    cy.mapCheckCadastreLayer(true)

    cy.getBySel("bg-selector-toggle").should("be.visible").click()
    cy.get(`[data-cy="bg-option-${MapStyle.OSM}"]`).should("be.visible").click()
    cy.mapCheckCadastreLayer(true)
  })

  it("displays cadastre layer at max zoom level", () => {
    cy.getBySel("cadastre-toggle").filter(":visible").should("be.visible").click()
    cy.mapCheckCadastreLayer(true)

    // Zoom from 13 to 18 (max zoom)
    cy.mapZoomTo(5)
    cy.mapCheckCadastreLayer(true)
  })

  it("hides cadastre parcel info when layer is toggled off", () => {
    cy.getBySel("cadastre-toggle").filter(":visible").should("be.visible").click()
    cy.mapCheckCadastreLayer(true)
    cy.getBySel("cadastre-parcel-info").should("not.exist")

    cy.getBySel("cadastre-toggle").filter(":visible").should("be.visible").click()
    cy.mapCheckCadastreLayer(false)
    cy.getBySel("cadastre-parcel-info").should("not.exist")
  })

  it("adds panoramax layer when toggled, off by default", () => {
    cy.getBySel("panoramax-credit").should("not.exist")
    cy.getBySel("panoramax-viewer").should("not.exist")

    cy.getBySel("panoramax-toggle").filter(":visible").should("be.visible").click()
    cy.mapCheckPanoramaxLayer(true)
    cy.getBySel("panoramax-credit").should("be.visible")
    cy.getBySel("panoramax-viewer").should("not.exist")

    cy.getBySel("panoramax-toggle").filter(":visible").should("be.visible").click()
    cy.mapCheckPanoramaxLayer(false)
    cy.getBySel("panoramax-credit").should("not.exist")
  })

  it("zooms in to the picture level when panoramax is activated", () => {
    cy.url().should("include", "/13/")

    cy.getBySel("panoramax-toggle").filter(":visible").should("be.visible").click()
    cy.mapCheckPanoramaxLayer(true)

    cy.url().should("include", "/17/")
  })

  it("maintains panoramax layer when switching data layers and basemap styles", () => {
    cy.getBySel("panoramax-toggle").filter(":visible").should("be.visible").click()
    cy.mapCheckPanoramaxLayer(true)

    cy.getBySel("layer-switcher").filter(":visible").should("be.visible").click()
    cy.get(".select-option-label").contains(RASTER_LAYERS[1].label).click()
    cy.mapCheckPanoramaxLayer(true)

    cy.getBySel("bg-selector-toggle").should("be.visible").click()
    cy.get(`[data-cy="bg-option-${MapStyle.SATELLITE}"]`).should("be.visible").click()
    cy.mapCheckPanoramaxLayer(true)
  })
})

describe("Map - Mobile", () => {
  beforeEach(() => {
    cy.viewport(MOBILE_VIEWPORT.width, MOBILE_VIEWPORT.height)
    LocalStorageHandler.setItem("hasVisitedBefore", true)
    cy.intercept("GET", "**/api/v1/qpv/", { fixture: "qpv.json" }).as("qpvData")
    cy.visit("/pet_index/13/45.07126/5.55430")
    cy.get("@consoleInfo").should("have.been.calledWith", "cypress: map data orthophoto loaded")
    cy.get("@consoleInfo").should("have.been.calledWith", "cypress: layer pet_index loaded")
    cy.wait(150) // eslint-disable-line cypress/no-unnecessary-waiting
  })

  it("loads map on mobile viewport", () => {
    cy.getBySel("map-component").should("exist")
  })

  it("switches data layer on mobile via layer switcher", () => {
    cy.getBySel("mobile-layer-switcher").should("be.visible")
    cy.getBySel("layer-switcher").filter(":visible").should("be.visible").click()
    cy.get(".select-option-label").contains(RASTER_LAYERS[1].label).click()
  })

  it("toggles QPV layer on mobile", () => {
    // Open mobile panel to access toggles
    cy.getBySel("mobile-panel-handle").should("be.visible").click()

    cy.getBySel("qpv-toggle").filter(":visible").should("be.visible").click()
    cy.mapCheckQPVLayer(true)

    cy.getBySel("qpv-toggle").filter(":visible").should("be.visible").click()
    cy.mapCheckQPVLayer(false)
  })

  it("toggles cadastre layer on mobile", () => {
    cy.getBySel("mobile-panel-handle").should("be.visible").click()

    cy.getBySel("cadastre-toggle").filter(":visible").should("be.visible").click()
    cy.mapCheckCadastreLayer(true)

    cy.getBySel("cadastre-toggle").filter(":visible").should("be.visible").click()
    cy.mapCheckCadastreLayer(false)
  })

  it("changes map style on mobile via background selector", () => {
    cy.getBySel("bg-selector-toggle").should("be.visible").click()
    cy.getBySel("bg-option-satellite").should("be.visible").click()

    cy.get("@consoleInfo").should("have.been.calledWith", "cypress: layer pet_index loaded")
  })
})

describe("Geocoder", () => {
  beforeEach(() => {
    LocalStorageHandler.setItem("hasVisitedBefore", true)
    cy.visit("/pet_index/13/45.07126/5.55430")
    cy.get("@consoleInfo").should("have.been.calledWith", "cypress: map data orthophoto loaded")
    cy.wait(150) // eslint-disable-line cypress/no-unnecessary-waiting
  })

  it("search for an address in Lyon and display results", () => {
    cy.intercept("GET", `${GEOCODER_API_URL}*`).as("geocoding")
    cy.get("[data-cy='map-geocoder'] input", { timeout: 10000 }).should("be.visible").click()
    cy.get("[data-cy='map-geocoder'] input").type("Métropole de Lyon")
    cy.wait("@geocoding")
    cy.get("[data-cy='map-geocoder'] ul[role='listbox']").should("be.visible")
    cy.get("[data-cy='map-geocoder'] li[role='option']").should("have.length.at.least", 1)
  })
})

describe("Welcome message", () => {
  beforeEach(() => {
    cy.visit("/pet_index/13/45.07126/5.55430")
  })

  it("Close when clicked and don't show up again", () => {
    cy.getBySel("welcome-dialog").should("be.visible")
    cy.getBySel("welcome-click").should("be.visible").click()
    cy.getBySel("welcome-dialog").should("not.exist")
    cy.visit("/pet_index/13/45.07126/5.55430")
    cy.getBySel("welcome-dialog").should("not.exist")
  })
})
