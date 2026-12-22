from django.test import TestCase
from django.urls import reverse

BROWSER_ACCEPT = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"


class FilteredListRenderingTest(TestCase):
    """Lists with filters answer JSON to browsers: no browsable API to crash on."""

    def test_browser_navigation_gets_json(self):
        for name in ["city-list", "iris-list"]:
            with self.subTest(name=name):
                response = self.client.get(reverse(name), HTTP_ACCEPT=BROWSER_ACCEPT)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response["Content-Type"], "application/json")

    def test_browsable_format_is_not_served(self):
        for name in ["city-list", "iris-list"]:
            with self.subTest(name=name):
                response = self.client.get(reverse(name), {"format": "api"})
                self.assertEqual(response.status_code, 404)
