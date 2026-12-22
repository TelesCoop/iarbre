from django.urls import path, include
from rest_framework import routers

from .views.tile_views import TileDetailsView
from .views import (
    CityView,
    IrisView,
    FeedbackView,
    TileView,
    HealthCheckView,
    QPVListView,
    MetadataView,
)

router = routers.DefaultRouter()
router.register(r"cities", CityView, basename="city")
router.register(r"iris", IrisView, basename="iris")

public_urlpatterns = [
    path(
        "tiles/<geolevel>/<datatype>/<zoom>/<x>/<y>.mvt",
        TileView.as_view(),
        name="retrieve-tile",
    ),
    path("qpv/", QPVListView.as_view(), name="qpv-list"),
    path("", include(router.urls)),
    path("metadata/", MetadataView.as_view()),
]

app_urlpatterns = [
    path(
        "tiles/<datatype>/<id>/",
        TileDetailsView.as_view(),
        name="retrieve-tile-details",
    ),
    path("feedback/", FeedbackView.as_view(), name="create-feedback"),
]

urlpatterns = [
    path("v1/", include(public_urlpatterns)),
    path("app/", include(app_urlpatterns)),
    path("health-check/", HealthCheckView.as_view(), name="health-check"),
]
