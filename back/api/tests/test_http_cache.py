from django.http import HttpResponse
from django.test import RequestFactory, SimpleTestCase, TestCase, override_settings
from django.urls import reverse

from api.http_cache import BROWSER_TTL, http_cache


def _view(status=200):
    @http_cache()
    def view(request):
        return HttpResponse(status=status)

    return view


class HttpCacheTest(SimpleTestCase):
    def setUp(self):
        self.request = RequestFactory().get("/")

    @override_settings(HTTP_CACHE_PROXY_TTL=3600)
    def test_proxy_ttl_comes_from_settings(self):
        response = _view()(self.request)
        self.assertEqual(response["X-Accel-Expires"], "3600")
        self.assertIn(f"max-age={BROWSER_TTL}", response["Cache-Control"])

    def test_explicit_proxy_ttl_wins(self):
        @http_cache(proxy=60)
        def view(request):
            return HttpResponse()

        self.assertEqual(view(self.request)["X-Accel-Expires"], "60")

    def test_errors_are_not_cached(self):
        response = _view(status=500)(self.request)
        self.assertNotIn("X-Accel-Expires", response)


class ReferenceViewsCacheTest(TestCase):
    """nginx has no default TTL: only views marked by ``http_cache`` are cached."""

    def test_city_and_iris_lists_are_marked(self):
        for name in ("city-list", "iris-list"):
            with self.subTest(name=name):
                response = self.client.get(reverse(name))
                self.assertEqual(response.status_code, 200)
                self.assertIn("X-Accel-Expires", response)
                self.assertNotIn("Cookie", response.get("Vary", ""))

    def test_missing_city_is_not_marked(self):
        response = self.client.get(reverse("city-detail", args=[0]))
        self.assertEqual(response.status_code, 404)
        self.assertNotIn("X-Accel-Expires", response)
