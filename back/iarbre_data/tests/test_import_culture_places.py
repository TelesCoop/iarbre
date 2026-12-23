from unittest.mock import Mock, patch

import geopandas as gpd
from django.test import SimpleTestCase
from shapely.geometry import MultiPolygon, Point, box

from api.services.polygon import MAX_VERTICES
from iarbre_data.data_config import CULTURE_PLACES
from iarbre_data.management.commands.import_culture_places import (
    dashboard_zone,
    geocode,
)
from iarbre_data.settings import SRID_DB, SRID_DOWNLOADED_DATA


def to_db(lon, lat):
    return (
        gpd.GeoSeries([Point(lon, lat)], crs=SRID_DOWNLOADED_DATA)
        .to_crs(SRID_DB)
        .iloc[0]
        .wkt
    )


@patch.dict(CULTURE_PLACES, geocoder_delay_s=0)
@patch("iarbre_data.management.commands.import_culture_places.session.get")
class GeocodeTest(SimpleTestCase):
    def answer(self, ign_type):
        def get(url, **kwargs):
            is_ign = url == CULTURE_PLACES["ign_geocoder_url"]
            feature = {
                "geometry": {"coordinates": [4.85, 45.76] if is_ign else [4.82, 45.74]},
                "properties": {"type": ign_type if is_ign else "house"},
            }
            response = Mock()
            response.json.return_value = {"features": [feature]}
            return response

        return get

    def test_uses_the_ign_position_of_a_known_house_number(self, get):
        get.side_effect = self.answer("housenumber")

        self.assertEqual(geocode("30 boulevard Vivier-Merle").wkt, to_db(4.85, 45.76))

    def test_falls_back_to_photon_when_ign_only_finds_a_street(self, get):
        get.side_effect = self.answer("street")

        self.assertEqual(geocode("Gare de Perrache").wkt, to_db(4.82, 45.74))


class DashboardZoneTest(SimpleTestCase):
    def test_buffers_a_point_into_a_disc_within_the_vertex_limit(self):
        zone = dashboard_zone(Point(843000, 6520000), 100)

        self.assertLessEqual(len(zone.exterior.coords), MAX_VERTICES)
        self.assertAlmostEqual(
            zone.area, 3.14159 * 100**2, delta=0.01 * 3.14159 * 100**2
        )

    def test_merges_distant_parts_into_one_polygon_covering_them(self):
        parts = MultiPolygon([box(0, 0, 10, 10), box(1000, 0, 1010, 10)])

        zone = dashboard_zone(parts, 100)

        self.assertEqual(zone.geom_type, "Polygon")
        self.assertTrue(zone.buffer(1).contains(parts.buffer(100)))

    def test_simplifies_a_detailed_footprint_below_the_vertex_limit(self):
        detailed = Point(0, 0).buffer(50, quad_segs=200)

        zone = dashboard_zone(detailed, 100)

        self.assertLessEqual(len(zone.exterior.coords), MAX_VERTICES)
        self.assertEqual(len(zone.interiors), 0)

    def test_rejects_a_zone_larger_than_the_dashboard_allows(self):
        self.assertIsNone(dashboard_zone(box(0, 0, 3000, 3000), 100))
