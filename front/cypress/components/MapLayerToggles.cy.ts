/// <reference types="cypress" />
import MapLayerToggles from "@/components/map/MapLayerToggles.vue"
import { useMapStore } from "@/stores/map"

describe("MapLayerToggles", () => {
  beforeEach(() => {
    cy.mount(MapLayerToggles)
  })

  it("should render the six layer toggle buttons", () => {
    cy.get('[data-cy="qpv-toggle"]').should("be.visible").and("contain.text", "QPV")
    cy.get('[data-cy="cadastre-toggle"]').should("be.visible").and("contain.text", "Cadastre")
    cy.get('[data-cy="boundary-toggle"]').should("be.visible").and("contain.text", "Communes")
    cy.get('[data-cy="panoramax-toggle"]').should("be.visible").and("contain.text", "Panoramax")
    cy.get('[data-cy="public-buildings-toggle"]')
      .should("be.visible")
      .and("contain.text", "Bâtiments publics")
    cy.get('[data-cy="networks-toggle"]').should("be.visible").and("contain.text", "Réseaux")
  })

  it("should start with all layer toggles inactive", () => {
    cy.get('[data-cy="qpv-toggle"]').should("not.have.class", "active")
    cy.get('[data-cy="cadastre-toggle"]').should("not.have.class", "active")
    cy.get('[data-cy="boundary-toggle"]').should("not.have.class", "active")
    cy.get('[data-cy="panoramax-toggle"]').parent().should("not.have.class", "active")
    cy.get('[data-cy="public-buildings-toggle"]').parent().should("not.have.class", "active")
    cy.get('[data-cy="networks-toggle"]').parent().should("not.have.class", "active")
  })

  it("should toggle the QPV layer when the QPV button is clicked", () => {
    cy.window().then(() => {
      const store = useMapStore()
      expect(store.showQPVLayer).to.equal(false)
    })

    cy.get('[data-cy="qpv-toggle"]').click()

    cy.window().then(() => {
      const store = useMapStore()
      expect(store.showQPVLayer).to.equal(true)
    })
    cy.get('[data-cy="qpv-toggle"]').should("have.class", "active")
  })

  it("should toggle the cadastre layer when the cadastre button is clicked", () => {
    cy.get('[data-cy="cadastre-toggle"]').click()

    cy.window().then(() => {
      const store = useMapStore()
      expect(store.showCadastreLayer).to.equal(true)
    })
    cy.get('[data-cy="cadastre-toggle"]').should("have.class", "active")
  })

  it("should toggle the boundary layer when the communes button is clicked", () => {
    cy.get('[data-cy="boundary-toggle"]').click()

    cy.window().then(() => {
      const store = useMapStore()
      expect(store.showBoundaryLayer).to.equal(true)
    })
    cy.get('[data-cy="boundary-toggle"]').should("have.class", "active")
  })

  it("should toggle the panoramax layer when the panoramax button is clicked", () => {
    cy.get('[data-cy="panoramax-toggle"]').click()

    cy.window().then(() => {
      const store = useMapStore()
      expect(store.showPanoramaxLayer).to.equal(true)
    })
    cy.get('[data-cy="panoramax-toggle"]').parent().should("have.class", "active")
  })

  it("should toggle the public buildings layer when its chip is clicked", () => {
    cy.get('[data-cy="public-buildings-toggle"]').click()

    cy.window().then(() => {
      const store = useMapStore()
      expect(store.showPublicBuildingsLayer).to.equal(true)
    })
    cy.get('[data-cy="public-buildings-toggle"]').parent().should("have.class", "active")
  })

  it("should filter public building categories from the caret popover", () => {
    cy.get("[data-cy-root]").invoke("css", "padding-top", "300px")
    cy.get('[data-cy="public-buildings-categories"]').should("not.exist")
    cy.get('[data-cy="public-buildings-categories-toggle"]')
      .click()
      .should("have.attr", "aria-expanded", "true")
    cy.get('[data-cy="public-buildings-categories"] input')
      .should("have.length", 5)
      .and("be.checked")

    cy.get('[data-cy="public-buildings-category-sante"] input').uncheck()

    cy.get('[data-cy="public-buildings-categories"] input:checked').should("have.length", 4)
    cy.window().then(() => {
      const store = useMapStore()
      expect(store.selectedPublicBuildingCategories).to.deep.equal([
        "enseignement",
        "petite_enfance",
        "administratif",
        "culture"
      ])
    })

    cy.get('[data-cy="public-buildings-category-sante"] input').type("{esc}")
    cy.get('[data-cy="public-buildings-categories"]').should("not.exist")
  })

  it("should toggle the networks layer and its popover when its chip is clicked", () => {
    cy.get("[data-cy-root]").invoke("css", "padding-top", "300px")
    cy.get('[data-cy="networks-toggle"]').click()

    cy.window().then(() => {
      expect(useMapStore().showNetworksLayer).to.equal(true)
    })
    cy.get('[data-cy="networks-toggle"]').parent().should("have.class", "active")
    cy.get('[data-cy="networks-categories"]').should("be.visible")

    cy.get('[data-cy="networks-toggle"]').click()

    cy.get('[data-cy="networks-toggle"]').parent().should("not.have.class", "active")
    cy.get('[data-cy="networks-categories"]').should("not.exist")
  })

  it("should filter networks and show the warning and sources in the caret popover", () => {
    cy.get("[data-cy-root]").invoke("css", "padding-top", "300px")
    cy.get('[data-cy="networks-categories-toggle"]').click()
    cy.get('[data-cy="networks-categories"] input').should("have.length", 3).and("be.checked")
    cy.get('[data-cy="networks-categories"]').should("contain.text", "ne remplace pas une DT-DICT")
    cy.get('[data-cy="networks-sources"] a')
      .should("have.length", 2)
      .and("contain.text", "ORE")
      .and("contain.text", "Grand Lyon")

    cy.get('[data-cy="networks-category-enedis_bt"] input').uncheck()

    cy.window().then(() => {
      expect(useMapStore().selectedNetworks).to.deep.equal(["gaz", "rcu"])
    })
  })

  it("should dim the networks chip and hint to zoom in below its minimum zoom", () => {
    cy.get("[data-cy-root]").invoke("css", "padding-top", "300px")
    cy.window().then(() => {
      useMapStore().currentZoom = 12
    })
    cy.get('[data-cy="networks-toggle"]').click()

    cy.get('[data-cy="networks-toggle"]').parent().should("have.class", "layer-chip--zoomed-out")
    cy.get('[data-cy="networks-categories"] [data-cy="zoom-hint"]').should(
      "contain.text",
      "à partir du zoom 15"
    )

    cy.get('[data-cy="networks-categories-toggle"]').click()
    cy.get('[data-cy="networks-zoom-hint"]').should("be.visible")

    cy.window().then(() => {
      useMapStore().currentZoom = 15
    })
    cy.get('[data-cy="networks-toggle"]')
      .parent()
      .should("not.have.class", "layer-chip--zoomed-out")
    cy.get('[data-cy="networks-zoom-hint"]').should("not.exist")
  })

  it("should hint to zoom in when panoramax is on below its minimum zoom", () => {
    cy.get("[data-cy-root]").invoke("css", "padding-top", "300px")
    cy.window().then(() => {
      useMapStore().currentZoom = 10
    })
    cy.get('[data-cy="panoramax-categories-toggle"]').should("not.exist")

    cy.get('[data-cy="panoramax-toggle"]').click()

    cy.get('[data-cy="panoramax-toggle"]').parent().should("have.class", "layer-chip--zoomed-out")
    cy.get('[data-cy="panoramax-zoom-hint"]').should("contain.text", "à partir du zoom 13")
  })
})
