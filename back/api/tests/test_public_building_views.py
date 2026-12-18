import json
import tempfile
from pathlib import Path
from unittest.mock import patch

from django.test import TestCase
from django.urls import reverse

from iarbre_data.data_config import CULTURE_PLACES

FEATURES = {
    "type": "FeatureCollection",
    "features": [
        {
            "id": 1,
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [4.83, 45.75]},
            "properties": {
                "name": "Le Sucre",
                "category": "culture",
                "nature": "Salle de concert",
                "nature_detaillee": "rooftop",
                "student_count": None,
                "education_priority": None,
                "capacity": None,
            },
        }
    ],
}


class PublicBuildingListViewTest(TestCase):
    def test_serves_culture_places_file_without_database(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "culture_places.geojson"
            path.write_text(json.dumps(FEATURES))
            with patch.dict(CULTURE_PLACES, geojson=path), self.assertNumQueries(0):
                response = self.client.get(reverse("public-buildings-list"))

        self.assertEqual(response.status_code, 200)
        feature = response.json()["features"][0]
        self.assertEqual(feature["id"], 1)
        self.assertEqual(feature["properties"]["name"], "Le Sucre")
        self.assertEqual(feature["properties"]["natureDetaillee"], "rooftop")
