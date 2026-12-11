from django.http import HttpResponse
from django.test import RequestFactory, SimpleTestCase, override_settings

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
