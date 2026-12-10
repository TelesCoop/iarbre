from unittest import mock

from django.core.cache import caches
from django.test import SimpleTestCase, override_settings
from rest_framework.test import APISimpleTestCase
from django.urls import reverse

from api.services import pdf_report
from api.services.pdf_report import get_export_scope, store_export_scope


class ExportScopeStoreTest(SimpleTestCase):
    def test_store_and_get_roundtrip(self):
        scope = {"scale": "commune", "city_code": "69123"}
        token = store_export_scope(scope)
        self.assertTrue(token)
        self.assertEqual(get_export_scope(token), scope)

    def test_get_unknown_token_returns_none(self):
        self.assertIsNone(get_export_scope("does-not-exist"))


SERVER_IP = "203.0.113.7"


@override_settings(THROTTLE_EXEMPT_IPS=[SERVER_IP])
class ExportScopeViewTest(APISimpleTestCase):
    def setUp(self):
        token = store_export_scope({"scale": "metropole"})
        self.url = reverse("dashboard-export-scope", args=[token])

    def test_returns_stored_scope(self):
        response = self.client.get(self.url, HTTP_X_FORWARDED_FOR=SERVER_IP)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"scale": "metropole"})

    def test_unknown_token_returns_404(self):
        url = reverse("dashboard-export-scope", args=["nope"])
        response = self.client.get(url, HTTP_X_FORWARDED_FOR=SERVER_IP)
        self.assertEqual(response.status_code, 404)

    def test_other_ip_is_forbidden(self):
        response = self.client.get(self.url, HTTP_X_FORWARDED_FOR="198.51.100.1")
        self.assertEqual(response.status_code, 403)

    def test_spoofed_server_ip_is_forbidden(self):
        """A client cannot claim the server IP: nginx appends the real one."""
        response = self.client.get(
            self.url, HTTP_X_FORWARDED_FOR=f"{SERVER_IP}, 198.51.100.1"
        )
        self.assertEqual(response.status_code, 403)


class ExportPdfViewTest(APISimpleTestCase):
    def setUp(self):
        caches["throttle"].clear()

    @override_settings(PDF_EXPORT_FRONTEND_URL="")
    def test_returns_pdf(self):
        url = reverse("dashboard-export-pdf")
        with mock.patch(
            "api.views.dashboard.render_dashboard_pdf",
            return_value=b"%PDF-1.7 fake",
        ) as mock_render:
            response = self.client.post(
                url, {"scale": "commune", "city_code": "69123"}, format="json"
            )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "application/pdf")
        self.assertTrue(response.getvalue().startswith(b"%PDF"))
        self.assertEqual(mock_render.call_args.args[1], "http://testserver")

    def test_timeout_returns_504(self):
        url = reverse("dashboard-export-pdf")
        with mock.patch(
            "api.views.dashboard.render_dashboard_pdf",
            side_effect=pdf_report.PdfExportTimeout("slow"),
        ):
            response = self.client.post(url, {"scale": "metropole"}, format="json")
        self.assertEqual(response.status_code, 504)
