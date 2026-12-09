from unittest import mock
from django.test import SimpleTestCase, override_settings
from rest_framework.test import APISimpleTestCase
from django.urls import reverse

from django.core.cache import cache

from api.utils.pdf_export import (
    extract_cover,
    get_export_scope,
    pdf_cache_key,
    store_export_scope,
)
from api.utils import pdf_renderer

COVER_IMAGE = "data:image/png;base64,iVBORw0KGgo="
COVER_BBOX = [4.8, 45.7, 4.9, 45.8]


class ExportScopeStoreTest(SimpleTestCase):
    def test_store_and_get_roundtrip(self):
        scope = {"scale": "commune", "city_code": "69123"}
        token = store_export_scope(scope)
        self.assertTrue(token)
        self.assertEqual(get_export_scope(token), scope)

    def test_get_unknown_token_returns_none(self):
        self.assertIsNone(get_export_scope("does-not-exist"))


class ExtractCoverTest(SimpleTestCase):
    def test_keeps_a_png_data_url_with_its_bbox(self):
        payload = {"cover_image": COVER_IMAGE, "cover_bbox": COVER_BBOX}
        self.assertEqual(extract_cover(payload), payload)

    def test_ignores_anything_else(self):
        for payload in (
            {},
            {"cover_image": COVER_IMAGE},
            {"cover_image": "data:text/html,<b>", "cover_bbox": COVER_BBOX},
            {"cover_image": COVER_IMAGE, "cover_bbox": [1, 2, 3]},
            {"cover_image": COVER_IMAGE, "cover_bbox": ["a", "b", "c", "d"]},
            {
                "cover_image": "data:image/png;base64," + "A" * 2_000_001,
                "cover_bbox": COVER_BBOX,
            },
        ):
            self.assertEqual(extract_cover(payload), {}, payload.keys())


class ExportScopeViewTest(APISimpleTestCase):
    def test_returns_the_cover_image_in_camel_case(self):
        token = store_export_scope(
            {"scale": "metropole", "cover_image": COVER_IMAGE, "cover_bbox": COVER_BBOX}
        )
        data = self.client.get(reverse("dashboard-export-scope", args=[token])).json()
        self.assertEqual(data["coverImage"], COVER_IMAGE)
        self.assertEqual(data["coverBbox"], COVER_BBOX)

    def test_returns_stored_scope(self):
        token = store_export_scope({"scale": "metropole"})
        url = reverse("dashboard-export-scope", args=[token])
        response = self.client.get(url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"scale": "metropole"})

    def test_unknown_token_returns_404(self):
        url = reverse("dashboard-export-scope", args=["nope"])
        self.assertEqual(self.client.get(url).status_code, 404)


class ExportPdfViewTest(APISimpleTestCase):
    def setUp(self):
        cache.clear()

    @override_settings(PDF_EXPORT_FRONTEND_URL="")
    def test_returns_pdf(self):
        url = reverse("dashboard-export-pdf")
        with mock.patch(
            "api.views.dashboard_views.render_dashboard_pdf",
            return_value=b"%PDF-1.7 fake",
        ) as mock_render:
            response = self.client.post(
                url, {"scale": "commune", "city_code": "69123"}, format="json"
            )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "application/pdf")
        self.assertTrue(response.getvalue().startswith(b"%PDF"))
        self.assertEqual(mock_render.call_args.args[1], "http://testserver")

    def test_stores_the_cover_sent_by_the_client_with_the_scope(self):
        url = reverse("dashboard-export-pdf")
        with mock.patch(
            "api.views.dashboard_views.render_dashboard_pdf",
            return_value=b"%PDF-1.7 fake",
        ) as mock_render:
            self.client.post(
                url,
                {
                    "scale": "commune",
                    "city_code": "69123",
                    "cover_image": COVER_IMAGE,
                    "cover_bbox": COVER_BBOX,
                },
                format="json",
            )
        token = mock_render.call_args.args[0]
        self.assertEqual(
            get_export_scope(token),
            {
                "scale": "commune",
                "city_code": "69123",
                "cover_image": COVER_IMAGE,
                "cover_bbox": COVER_BBOX,
            },
        )

    def test_same_scope_is_rendered_once_a_day(self):
        url = reverse("dashboard-export-pdf")
        with mock.patch(
            "api.views.dashboard_views.render_dashboard_pdf",
            return_value=b"%PDF-1.7 fake",
        ) as mock_render:
            first = self.client.post(url, {"scale": "metropole"}, format="json")
            second = self.client.post(
                url, {"scale": "metropole", "cover_image": COVER_IMAGE}, format="json"
            )
            other = self.client.post(
                url, {"scale": "commune", "city_code": "69123"}, format="json"
            )
        self.assertEqual(first.getvalue(), second.getvalue())
        self.assertEqual(other.status_code, 200)
        self.assertEqual(mock_render.call_count, 2)
        self.assertNotEqual(
            pdf_cache_key({"scale": "metropole"}),
            pdf_cache_key({"scale": "commune", "city_code": "69123"}),
        )

    def test_timeout_returns_504(self):
        url = reverse("dashboard-export-pdf")
        with mock.patch(
            "api.views.dashboard_views.render_dashboard_pdf",
            side_effect=pdf_renderer.PdfExportTimeout("slow"),
        ):
            response = self.client.post(url, {"scale": "metropole"}, format="json")
        self.assertEqual(response.status_code, 504)
