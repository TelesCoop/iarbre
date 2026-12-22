"""Public API, mounted on ``/api/v1/``.

Stable contract for third parties (and the frontend): documented in
``docs/back/api-rest.md``. Breaking changes need a new version.

CORS: outside local dev, only nginx adds CORS headers, for the origins listed in
``cors_allowed_origins`` and on every ``/api/v1/`` route except wfs/ and wms/.
Server-side clients (QGIS, scripts) are not affected.
"""

from django.urls import path, include
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from rest_framework import routers

from api.views import (
    BiosphereLandCoverAtPointView,
    CityBoundaryView,
    CityView,
    DashboardPolygonView,
    DashboardView,
    IArbreWFSView,
    IArbreWMSView,
    IrisView,
    NetworksTileView,
    MetadataView,
    PetTileView,
    PublicBuildingListView,
    QPVListView,
    RasterDownloadView,
    ScoresInPolygonView,
    ShadowTileView,
    TileView,
    VegetationHeightAtPointView,
    VegetationHeightTileView,
)

router = routers.DefaultRouter()
router.register(r"cities", CityView, basename="city")
router.register(r"iris", IrisView, basename="iris")

# Sections follow the modules of ``api.views``.
urlpatterns = [
    path(
        "tiles/<geolevel>/<datatype>/<zoom>/<x>/<y>.mvt",
        TileView.as_view(),
        name="retrieve-tile",
    ),
    path(
        "tiles/networks/<int:z>/<int:x>/<int:y>.mvt",
        NetworksTileView.as_view(),
        name="networks-tile",
    ),
    path(
        "tiles/vegetation-height/<int:z>/<int:x>/<int:y>.png",
        VegetationHeightTileView.as_view(),
        name="vegetation-height-tile",
    ),
    path(
        "tiles/pet/<int:z>/<int:x>/<int:y>.png",
        PetTileView.as_view(),
        name="pet-tile",
    ),
    path(
        "tiles/shadow/<int:z>/<int:x>/<int:y>.png",
        ShadowTileView.as_view(),
        name="shadow-tile",
    ),
    path(
        "tiles/vegetation-height/value/",
        VegetationHeightAtPointView.as_view(),
        name="vegetation-height-at-point",
    ),
    path(
        "tiles/<datatype>/in-polygon/",
        ScoresInPolygonView.as_view(),
        name="scores-in-polygon",
    ),
    path(
        "biosphere/land-cover-at-point/",
        BiosphereLandCoverAtPointView.as_view(),
        name="biosphere-land-cover-at-point",
    ),
    path("dashboard/", DashboardView.as_view(), name="dashboard"),
    path(
        "dashboard/in-polygon/",
        DashboardPolygonView.as_view(),
        name="dashboard-in-polygon",
    ),
    path("", include(router.urls)),
    path("boundaries/cities/", CityBoundaryView.as_view(), name="city-boundaries"),
    path("qpv/", QPVListView.as_view(), name="qpv-list"),
    path(
        "public-buildings/",
        PublicBuildingListView.as_view(),
        name="public-buildings-list",
    ),
    path("wfs/", IArbreWFSView.as_view(), name="wfs"),
    path("wms/", IArbreWMSView.as_view(), name="wms"),
    path(
        "rasters/<str:raster_type>/",
        RasterDownloadView.as_view(),
        name="download-raster",
    ),
    path("metadata/", MetadataView.as_view(), name="metadata"),
    path("schema/", SpectacularAPIView.as_view(), name="schema"),
    path(
        "docs/",
        SpectacularSwaggerView.as_view(url_name="schema"),
        name="swagger-ui",
    ),
]
