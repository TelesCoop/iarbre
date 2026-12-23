"""Internal API, mounted on ``/api/app/``.

Routes serving the iarbre frontend only: no stability guarantee, not open to
other origins. Anything useful to third parties belongs in ``public.py``.
"""

from django.urls import path

from api.views import (
    DashboardExportPdfView,
    DashboardExportScopeView,
    FeedbackView,
    OrthophotoTileView,
    Plantability2026PointView,
    Plantability2026TileView,
    ShortLinkCreateView,
    ShortLinkDetailView,
    TileDetailsView,
)

urlpatterns = [
    # Proxy of the Grand Lyon WMS: third parties should use the source.
    path(
        "orthophoto/<int:z>/<int:x>/<int:y>.png",
        OrthophotoTileView.as_view(),
        name="orthophoto-tile",
    ),
    # Before "tiles/<datatype>/<id>/", which would match "value".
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
    # ``id`` is a database key that changes on every data import.
    path(
        "tiles/<datatype>/<id>/",
        TileDetailsView.as_view(),
        name="retrieve-tile-details",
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
    path("feedback/", FeedbackView.as_view(), name="create-feedback"),
    path("short-links/", ShortLinkCreateView.as_view(), name="create-short-link"),
    path(
        "short-links/<str:code>/",
        ShortLinkDetailView.as_view(),
        name="retrieve-short-link",
    ),
]
