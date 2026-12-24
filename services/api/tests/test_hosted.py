"""Tests for single-container SPA + /api routing, CSP headers, and log redaction."""

from __future__ import annotations

import logging
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

from tidyai_api.hosted import PAGE_CSP, _StripQueryFilter, make_hosted_app


class HostedAppTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = Path(self.tmp.name)
        (root / "index.html").write_text("<!doctype html><div id='root'>tidyai</div>")
        (root / "assets").mkdir()
        (root / "assets" / "app-abc123.js").write_text("console.log('ok');")
        self.client = TestClient(make_hosted_app(root, hsts=True))

    def tearDown(self):
        self.tmp.cleanup()

    def test_spa_route_serves_index_with_csp_and_hsts(self):
        res = self.client.get("/login")
        self.assertEqual(res.status_code, 200)
        self.assertIn("tidyai", res.text)
        self.assertEqual(res.headers.get("content-security-policy"), PAGE_CSP)
        self.assertEqual(res.headers.get("x-frame-options"), "DENY")
        self.assertEqual(res.headers.get("x-content-type-options"), "nosniff")
        self.assertEqual(res.headers.get("referrer-policy"), "no-referrer")
        self.assertIn("max-age=31536000", res.headers.get("strict-transport-security", ""))
        self.assertEqual(res.headers.get("cache-control"), "no-cache")

    def test_hashed_asset_gets_immutable_cache(self):
        res = self.client.get("/assets/app-abc123.js")
        self.assertEqual(res.status_code, 200)
        self.assertIn("immutable", res.headers.get("cache-control", ""))

    def test_missing_asset_is_404_not_index(self):
        res = self.client.get("/assets/does-not-exist.js")
        self.assertEqual(res.status_code, 404)

    def test_path_traversal_does_not_leak_files(self):
        res = self.client.get("/../../etc/passwd")
        self.assertNotIn("root:", res.text)

    def test_api_prefix_routes_to_backend(self):
        res = self.client.get("/api/v1/auth/config")
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertIn("googleEnabled", body)
        self.assertIn("hosted", body)
        self.assertEqual(res.headers.get("content-security-policy"), "default-src 'none'; frame-ancestors 'none'")

    def test_non_get_outside_api_is_405(self):
        res = self.client.post("/login")
        self.assertEqual(res.status_code, 405)

    def test_access_log_filter_strips_oauth_query_string(self):
        filt = _StripQueryFilter()
        rec = logging.LogRecord(
            name="uvicorn.access",
            level=logging.INFO,
            pathname="",
            lineno=0,
            msg='%s - "%s %s HTTP/%s" %d',
            args=("1.2.3.4", "GET", "/api/v1/auth/google/callback?code=secret&state=xyz", "1.1", 303),
            exc_info=None,
        )
        self.assertTrue(filt.filter(rec))
        self.assertEqual(rec.args[2], "/api/v1/auth/google/callback")


class ClientIpTest(unittest.TestCase):
    def _req(self, xff: str = "", host: str = "10.0.0.1"):
        from types import SimpleNamespace
        headers = {"x-forwarded-for": xff} if xff else {}
        return SimpleNamespace(headers=headers, client=SimpleNamespace(host=host))

    def test_rightmost_entry_blocks_client_spoofing(self):
        from dataclasses import replace
        from unittest.mock import patch
        from tidyai_api import auth_routes
        with patch.object(auth_routes, "settings", replace(auth_routes.settings, trust_proxy_hops=1)):
            self.assertEqual(auth_routes.client_ip(self._req("1.2.3.4, 203.0.113.9")), "203.0.113.9")
        with patch.object(auth_routes, "settings", replace(auth_routes.settings, trust_proxy_hops=2)):
            self.assertEqual(auth_routes.client_ip(self._req("1.2.3.4, 203.0.113.9, 10.0.0.5")), "203.0.113.9")

    def test_zero_hops_ignores_xff(self):
        from dataclasses import replace
        from unittest.mock import patch
        from tidyai_api import auth_routes
        with patch.object(auth_routes, "settings", replace(auth_routes.settings, trust_proxy_hops=0)):
            self.assertEqual(auth_routes.client_ip(self._req("1.2.3.4", host="127.0.0.1")), "127.0.0.1")


if __name__ == "__main__":
    unittest.main()
