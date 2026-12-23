from unittest.mock import patch, MagicMock
from django.test import TestCase, Client, override_settings

from decapcms_auth.views import STATE_SESSION_KEY


@override_settings(
    DECAP_CMS_AUTH={
        "OAUTH_CLIENT_ID": "test_client_id",
        "OAUTH_CLIENT_SECRET": "test_client_secret",
        "SCOPE": "user:email",
    }
)
class DecapCMSAuthViewTest(TestCase):
    def setUp(self):
        self.client = Client()

    def _set_session_state(self, state):
        session = self.client.session
        session[STATE_SESSION_KEY] = state
        session.save()

    @patch("decapcms_auth.views.OAuth2Session")
    def test_auth_redirects_to_github(self, mock_oauth_session):
        mock_github = MagicMock()
        mock_github.authorization_url.return_value = (
            "https://github.com/login/oauth/authorize",
            "state",
        )
        mock_oauth_session.return_value = mock_github

        response = self.client.get("/cms/auth/")

        self.assertEqual(response.status_code, 302)
        self.assertIn("github.com", response.url)
        self.assertEqual(self.client.session[STATE_SESSION_KEY], "state")

    @patch("decapcms_auth.views.OAuth2Session")
    def test_callback_success(self, mock_oauth_session):
        mock_github = MagicMock()
        mock_github.fetch_token.return_value = {"access_token": "test_token"}
        mock_oauth_session.return_value = mock_github
        self._set_session_state("test_state")

        response = self.client.get("/cms/callback/?code=test_code&state=test_state")

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "test_token")
        self.assertContains(response, "https://iarbre.fr")

    @patch("decapcms_auth.views.OAuth2Session")
    def test_callback_rejects_unknown_state(self, mock_oauth_session):
        url = "/cms/callback/?code=test_code&state=test_state"
        self.assertEqual(self.client.get(url).status_code, 400)

        self._set_session_state("other_state")
        self.assertEqual(self.client.get(url).status_code, 400)
        mock_oauth_session.assert_not_called()

    @patch("decapcms_auth.views.OAuth2Session")
    def test_callback_handles_exception(self, mock_oauth_session):
        mock_github = MagicMock()
        mock_github.fetch_token.side_effect = Exception("OAuth error")
        mock_oauth_session.return_value = mock_github
        self._set_session_state("test_state")

        response = self.client.get("/cms/callback/?code=test_code&state=test_state")

        self.assertEqual(response.status_code, 400)
