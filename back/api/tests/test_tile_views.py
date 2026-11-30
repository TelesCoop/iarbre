import json
import math

import mapbox_vector_tile
import mercantile
from django.test import TestCase, Client, override_settings
from django.core.files.base import ContentFile
from django.contrib.gis.geos import Point, Polygon
from django.urls import reverse

from api.constants import NETWORKS_MAX_ZOOM, NETWORKS_MIN_ZOOM
from iarbre_data.data_config import NETWORKS
from iarbre_data.settings import SRID_DB
from iarbre_data.models import Data, MVTTile, Tile, Lcz, Vulnerability


class TileViewTest(TestCase):
    def setUp(self):
        self.client = Client()
        self.mvt_tile = MVTTile.objects.create(
            geolevel="city",
            datatype="test",
            zoom_level=10,
            tile_x=512,
            tile_y=256,
            mvt_file=ContentFile(b"test_mvt_data", name="test.mvt"),
        )

    def test_valid_tile_retrieval(self):
        url = reverse(
            "retrieve-tile",
            kwargs={
                "geolevel": "city",
                "datatype": "test",
                "zoom": 10,
                "x": 512,
                "y": 256,
            },
        )
        response = self.client.get(url)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["content-type"], "application/x-protobuf")
        self.assertTrue(len(response.content) > 0)  # Has content

    def test_nonexistent_tile_returns_404(self):
        url = reverse(
            "retrieve-tile",
            kwargs={
                "geolevel": "city",
                "datatype": "test",
                "zoom": 10,
                "x": 999,
                "y": 999,
            },
        )
        response = self.client.get(url)

        self.assertEqual(response.status_code, 404)


class TileDetailsViewTest(TestCase):
    def setUp(self):
        self.client = Client()
        # Create 1m x 1m square polygon
        square = Polygon(((0, 0), (1, 0), (1, 1), (0, 1), (0, 0)), srid=SRID_DB)
        self.lcz = Lcz.objects.create(id=1, geometry=square)
        self.vulnerability = Vulnerability.objects.create(id=2, geometry=square)
        self.tile = Tile.objects.create(id=3, geometry=square)

    def test_lcz_details_retrieval(self):
        url = reverse("retrieve-tile-details", kwargs={"datatype": "lcz", "id": 1})
        response = self.client.get(url)

        self.assertEqual(response.status_code, 200)
        self.assertIn("application/json", response["content-type"])

    def test_vulnerability_details_retrieval(self):
        url = reverse(
            "retrieve-tile-details", kwargs={"datatype": "vulnerability", "id": 2}
        )
        response = self.client.get(url)

        self.assertEqual(response.status_code, 200)
        self.assertIn("application/json", response["content-type"])

    def test_plantability_details_retrieval(self):
        url = reverse(
            "retrieve-tile-details", kwargs={"datatype": "plantability", "id": 3}
        )
        response = self.client.get(url)

        self.assertEqual(response.status_code, 200)
        self.assertIn("application/json", response["content-type"])

    def test_valid_datatypes_supported(self):
        valid_datatypes = ["lcz", "vulnerability", "plantability"]

        for datatype in valid_datatypes:
            if datatype == "lcz":
                obj_id = self.lcz.id
            elif datatype == "vulnerability":
                obj_id = self.vulnerability.id
            else:
                obj_id = self.tile.id

            url = reverse(
                "retrieve-tile-details", kwargs={"datatype": datatype, "id": obj_id}
            )
            response = self.client.get(url)
            self.assertEqual(response.status_code, 200)

    def test_plantability_details_with_json_string(self):
        # Create tile with JSON string details
        square = Polygon(((0, 0), (1, 0), (1, 1), (0, 1), (0, 0)), srid=SRID_DB)
        tile_with_json = Tile.objects.create(
            geometry=square, details='{"plantabilityNormalizedIndice": 5, "id": 42}'
        )

        url = reverse(
            "retrieve-tile-details",
            kwargs={"datatype": "plantability", "id": tile_with_json.id},
        )
        response = self.client.get(url)

        self.assertEqual(response.status_code, 200)
        response_data = response.json()
        self.assertEqual(
            response_data["details"], {"plantabilityNormalizedIndice": 5, "id": 42}
        )

    def test_plantability_details_with_invalid_json_string(self):
        square = Polygon(((0, 0), (1, 0), (1, 1), (0, 1), (0, 0)), srid=SRID_DB)
        tile_with_invalid_json = Tile.objects.create(
            geometry=square, details="invalid json string"
        )

        url = reverse(
            "retrieve-tile-details",
            kwargs={"datatype": "plantability", "id": tile_with_invalid_json.id},
        )
        response = self.client.get(url)

        self.assertEqual(response.status_code, 200)
        response_data = response.json()
        self.assertIsNone(response_data["details"])


class ScoresInPolygonViewTest(TestCase):
    def setUp(self):
        self.client = Client()
        lyon_square = Polygon(
            (
                (845000, 6525000),
                (845100, 6525000),
                (845100, 6525100),
                (845000, 6525100),
                (845000, 6525000),
            ),
            srid=SRID_DB,
        )
        self.tile = Tile.objects.create(
            geometry=lyon_square, plantability_normalized_indice=7.5
        )
        self.vulnerability = Vulnerability.objects.create(
            geometry=lyon_square,
            vulnerability_index_day=5.0,
            vulnerability_index_night=4.0,
        )

    def test_valid_plantability_polygon(self):
        url = reverse("scores-in-polygon", kwargs={"datatype": "plantability"})
        polygon = {
            "type": "Polygon",
            "coordinates": [
                [
                    [4.867256, 45.809200],
                    [4.868544, 45.809179],
                    [4.868574, 45.810079],
                    [4.867287, 45.810101],
                    [4.867256, 45.809200],
                ]
            ],
        }
        response = self.client.post(
            url, data=json.dumps(polygon), content_type="application/json"
        )

        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["datatype"], "plantability")
        self.assertIn("count", data)
        self.assertIn("plantabilityNormalizedIndice", data)

    def test_valid_vulnerability_polygon(self):
        url = reverse("scores-in-polygon", kwargs={"datatype": "vulnerability"})
        polygon = {
            "type": "Polygon",
            "coordinates": [
                [
                    [4.867256, 45.809200],
                    [4.868544, 45.809179],
                    [4.868574, 45.810079],
                    [4.867287, 45.810101],
                    [4.867256, 45.809200],
                ]
            ],
        }
        response = self.client.post(
            url, data=json.dumps(polygon), content_type="application/json"
        )

        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["datatype"], "vulnerability")
        self.assertIn("vulnerabilityIndiceDay", data)

    def test_invalid_datatype(self):
        url = reverse("scores-in-polygon", kwargs={"datatype": "invalid"})
        polygon = {"type": "Polygon", "coordinates": [[[0, 0], [1, 0], [1, 1], [0, 0]]]}
        response = self.client.post(
            url, data=json.dumps(polygon), content_type="application/json"
        )

        self.assertEqual(response.status_code, 400)

    def test_empty_polygon_data(self):
        url = reverse("scores-in-polygon", kwargs={"datatype": "plantability"})
        response = self.client.post(url, data="", content_type="application/json")

        self.assertEqual(response.status_code, 400)

    def test_no_tiles_found(self):
        url = reverse("scores-in-polygon", kwargs={"datatype": "plantability"})
        polygon = {
            "type": "Polygon",
            "coordinates": [
                [
                    [2.0, 48.0],
                    [2.01, 48.0],
                    [2.01, 48.01],
                    [2.0, 48.01],
                    [2.0, 48.0],
                ]
            ],
        }
        response = self.client.post(
            url, data=json.dumps(polygon), content_type="application/json"
        )

        self.assertEqual(response.status_code, 404)

    def test_polygon_area_exceeds_limit(self):
        url = reverse("scores-in-polygon", kwargs={"datatype": "plantability"})
        polygon = {
            "type": "Polygon",
            "coordinates": [
                [
                    [4.80, 45.70],
                    [4.95, 45.70],
                    [4.95, 45.85],
                    [4.80, 45.85],
                    [4.80, 45.70],
                ]
            ],
        }
        response = self.client.post(
            url, data=json.dumps(polygon), content_type="application/json"
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("area", response.json()["error"].lower())

    def test_polygon_too_many_vertices(self):
        url = reverse("scores-in-polygon", kwargs={"datatype": "plantability"})
        center_lng, center_lat, radius = 4.867, 45.809, 0.0003
        ring = [
            [
                center_lng + radius * math.cos(2 * math.pi * i / 110),
                center_lat + radius * math.sin(2 * math.pi * i / 110),
            ]
            for i in range(110)
        ]
        ring.append(ring[0])
        polygon = {"type": "Polygon", "coordinates": [ring]}
        response = self.client.post(
            url, data=json.dumps(polygon), content_type="application/json"
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("vertices", response.json()["error"].lower())


@override_settings(
    CACHES={
        "default": {"BACKEND": "django.core.cache.backends.dummy.DummyCache"},
        "networks": {"BACKEND": "django.core.cache.backends.dummy.DummyCache"},
    }
)
class NetworksTileViewTest(TestCase):
    def setUp(self):
        center = Point(842000, 6519000, srid=SRID_DB)
        for factor in [*NETWORKS.values(), "Assainissement"]:
            Data.objects.create(geometry=center.buffer(20), factor=factor)
        lon, lat = center.transform(4326, clone=True).coords
        self.tile = mercantile.tile(lon, lat, 16)

    def _get(self, z, x, y):
        return self.client.get(
            reverse("networks-tile", kwargs={"z": z, "x": x, "y": y})
        )

    def test_returns_only_mapped_networks(self):
        response = self._get(16, self.tile.x, self.tile.y)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["content-type"], "application/x-protobuf")
        layer = mapbox_vector_tile.decode(response.content)["networks--networks"]
        self.assertEqual(
            sorted(f["properties"]["network"] for f in layer["features"]),
            sorted(NETWORKS),
        )

    def test_empty_tile(self):
        response = self._get(16, self.tile.x + 10, self.tile.y)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.content, b"")

    def test_tiles_out_of_range_return_404(self):
        below = mercantile.parent(self.tile, zoom=NETWORKS_MIN_ZOOM - 1)
        above = mercantile.children(self.tile, zoom=NETWORKS_MAX_ZOOM + 1)[0]
        out_of_grid = 2**NETWORKS_MIN_ZOOM
        for z, x, y in [
            (below.z, below.x, below.y),
            (above.z, above.x, above.y),
            (NETWORKS_MIN_ZOOM, out_of_grid, 0),
            (NETWORKS_MIN_ZOOM, 0, out_of_grid),
        ]:
            with self.subTest(z=z, x=x, y=y):
                self.assertEqual(self._get(z, x, y).status_code, 404)
