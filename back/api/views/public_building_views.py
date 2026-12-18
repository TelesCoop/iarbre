import json

from rest_framework.response import Response
from rest_framework.views import APIView

from iarbre_data.data_config import CULTURE_PLACES


class PublicBuildingListView(APIView):
    """Showcase: serves the culture places file, the preprod database is shared."""

    def get(self, request, *args, **kwargs):
        return Response(json.loads(CULTURE_PLACES["geojson"].read_text()))
