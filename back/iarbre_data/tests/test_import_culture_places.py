from django.test import SimpleTestCase
from shapely.geometry import MultiPolygon, Point, box

from api.services.polygon import MAX_VERTICES
from iarbre_data.management.commands.import_culture_places import dashboard_zone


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
