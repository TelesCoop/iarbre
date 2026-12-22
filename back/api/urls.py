from django.urls import path, include
from rest_framework import routers

from .views.tile_views import TileDetailsView, ScoresInPolygonView
from .views.dashboard_views import (
    DashboardView,
    DashboardPolygonView,
    DashboardExportScopeView,
    DashboardExportPdfView,
)
from .views import (
    CityView,
    IrisView,
    FeedbackView,
    TileView,
    HealthCheckView,
    QPVListView,
    PublicBuildingListView,
    CityBoundaryView,
    MetadataView,
    RasterDownloadView,
    IArbreWFSView,
    OrthophotoTileView,
    VegetationTileView,
    HeatTileView,
    VegetationHeightTileView,
    VegetationHeightAtPointView,
    BiosphereLandCoverAtPointView,
    WMSView,
    PetTileView,
    ShadowTileView,
)

router = routers.DefaultRouter()
router.register(r"cities", CityView, basename="city")
router.register(r"iris", IrisView, basename="iris")

# Public API, same contract as production.
public_urlpatterns = [
    path(
        "tiles/<geolevel>/<datatype>/<zoom>/<x>/<y>.mvt",
        TileView.as_view(),
        name="retrieve-tile",
    ),
    path(
        "tiles/<datatype>/in-polygon/",
        ScoresInPolygonView.as_view(),
        name="scores-in-polygon",
    ),
    path(
        "tiles/vegetation-height/value/",
        VegetationHeightAtPointView.as_view(),
        name="vegetation-height-at-point",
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
    path("qpv/", QPVListView.as_view(), name="qpv-list"),
    path(
        "public-buildings/",
        PublicBuildingListView.as_view(),
        name="public-buildings-list",
    ),
    path("boundaries/cities/", CityBoundaryView.as_view(), name="city-boundaries"),
    path(
        "rasters/<str:file_key>/",
        RasterDownloadView.as_view(),
        name="download-raster",
    ),
    path(
        "dashboard/in-polygon/",
        DashboardPolygonView.as_view(),
        name="dashboard-in-polygon",
    ),
    path("dashboard/", DashboardView.as_view(), name="dashboard"),
    path("", include(router.urls)),
    path("metadata/", MetadataView.as_view()),
    path("wfs/", IArbreWFSView.as_view()),
    path("wms/", WMSView.as_view(), name="wms"),
    path(
        "biosphere/land-cover-at-point/",
        BiosphereLandCoverAtPointView.as_view(),
        name="biosphere-land-cover-at-point",
    ),
]

# Internal API, serves the frontend only.
app_urlpatterns = [
    path(
        "tiles/<datatype>/<id>/",
        TileDetailsView.as_view(),
        name="retrieve-tile-details",
    ),
    path(
        "tiles/vegetation/<int:z>/<int:x>/<int:y>.png",
        VegetationTileView.as_view(),
        name="retrieve-vegetation-tile",
    ),
    path(
        "tiles/heat/<int:z>/<int:x>/<int:y>.png",
        HeatTileView.as_view(),
        name="retrieve-heat-tile",
    ),
    path("feedback/", FeedbackView.as_view(), name="create-feedback"),
    path(
        "dashboard/export-scope/<str:token>/",
        DashboardExportScopeView.as_view(),
        name="dashboard-export-scope",
    ),
    path(
        "dashboard/export-pdf/",
        DashboardExportPdfView.as_view(),
        name="dashboard-export-pdf",
    ),
    path(
        "orthophoto/<int:z>/<int:x>/<int:y>.png",
        OrthophotoTileView.as_view(),
        name="orthophoto-tile",
    ),
]

urlpatterns = [
    path("v1/", include(public_urlpatterns)),
    path("app/", include(app_urlpatterns)),
    path("health-check/", HealthCheckView.as_view(), name="health-check"),
    # Legacy aliases, kept for saved QGIS projects and shared download links.
    path("wfs/", IArbreWFSView.as_view()),
    path("wms/", WMSView.as_view()),
    path("rasters/<str:file_key>/", RasterDownloadView.as_view()),
]
