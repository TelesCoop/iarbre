from django.urls import path, include
from rest_framework import routers

from .views.tile_views import (
    TileDetailsView,
    ScoresInPolygonView,
    NetworksTileView,
)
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
    ShortLinkCreateView,
    ShortLinkDetailView,
    TileView,
    HealthCheckView,
    QPVListView,
    PublicBuildingListView,
    CityBoundaryView,
    MetadataView,
    RasterDownloadView,
    IArbreWFSView,
    IArbreWMSView,
    OrthophotoTileView,
    BiosphereLandCoverAtPointView,
    VegetationHeightTileView,
    VegetationHeightAtPointView,
    PetTileView,
    ShadowTileView,
    Plantability2026TileView,
    Plantability2026PointView,
)

router = routers.DefaultRouter()
router.register(r"cities", CityView, basename="city")
router.register(r"iris", IrisView, basename="iris")

urlpatterns = [
    path(
        "tiles/<geolevel>/<datatype>/<zoom>/<x>/<y>.mvt",
        TileView.as_view(),
        name="retrieve-tile",
    ),
    # Specific URLs BEFORE general catch-alls with path parameters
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
        "tiles/networks/<int:z>/<int:x>/<int:y>.mvt",
        NetworksTileView.as_view(),
        name="networks-tile",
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
        "tiles/plantability-2026/value/",
        Plantability2026PointView.as_view(),
        name="plantability-2026-value",
    ),
    path(
        "tiles/plantability-2026/<int:z>/<int:x>/<int:y>.png",
        Plantability2026TileView.as_view(),
        name="plantability-2026-tile",
    ),
    path(
        "tiles/<datatype>/<id>/",
        TileDetailsView.as_view(),
        name="retrieve-tile-details",
    ),
    path("feedback/", FeedbackView.as_view(), name="create-feedback"),
    path("short-links/", ShortLinkCreateView.as_view(), name="create-short-link"),
    path(
        "short-links/<str:code>/",
        ShortLinkDetailView.as_view(),
        name="retrieve-short-link",
    ),
    path("qpv/", QPVListView.as_view(), name="qpv-list"),
    path(
        "public-buildings/",
        PublicBuildingListView.as_view(),
        name="public-buildings-list",
    ),
    path("boundaries/cities/", CityBoundaryView.as_view(), name="city-boundaries"),
    path(
        "rasters/<str:raster_type>/",
        RasterDownloadView.as_view(),
        name="download-raster",
    ),
    path(
        "dashboard/in-polygon/",
        DashboardPolygonView.as_view(),
        name="dashboard-in-polygon",
    ),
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
    path("dashboard/", DashboardView.as_view(), name="dashboard"),
    path("", include(router.urls)),
    path("health-check/", HealthCheckView.as_view(), name="health-check"),
    path("metadata/", MetadataView.as_view()),
    path("wfs/", IArbreWFSView.as_view()),
    path("wms/", IArbreWMSView.as_view()),
    path(
        "orthophoto/<int:z>/<int:x>/<int:y>.png",
        OrthophotoTileView.as_view(),
        name="orthophoto-tile",
    ),
    path(
        "biosphere/land-cover-at-point/",
        BiosphereLandCoverAtPointView.as_view(),
        name="biosphere-land-cover-at-point",
    ),
]
