"""Single-container ASGI entrypoint: serves /api + /health and the built SPA from one origin.

Keeps session cookies first-party (__Host-tidyai_session, SameSite=Lax, no CORS) and
stamps the production page CSP (docs/research/15-security-pass.md) without a separate proxy.
"""

from __future__ import annotations

import logging
import mimetypes
from pathlib import Path

from starlette.responses import FileResponse, PlainTextResponse

from tidyai_api.config import settings
from tidyai_api.main import app as api_app

PAGE_CSP = "; ".join(
    [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' data: https://fonts.gstatic.com",
        "img-src 'self' data: blob:",
        "connect-src 'self'",
        "worker-src 'self' blob:",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    ]
)


class _StripQueryFilter(logging.Filter):
    """Drop query strings from uvicorn access logs so OAuth codes never hit hosted logs."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.args, tuple) and len(record.args) >= 3 and isinstance(record.args[2], str):
            path = record.args[2]
            if "?" in path:
                args = list(record.args)
                args[2] = path.split("?", 1)[0]
                record.args = tuple(args)
        return True


def install_access_log_filter() -> None:
    access = logging.getLogger("uvicorn.access")
    if not any(isinstance(f, _StripQueryFilter) for f in access.filters):
        access.addFilter(_StripQueryFilter())


def _page_headers(*, hsts: bool, immutable: bool) -> dict[str, str]:
    headers = {
        "Content-Security-Policy": PAGE_CSP,
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "no-referrer",
        "Cache-Control": "public, max-age=31536000, immutable" if immutable else "no-cache",
    }
    if hsts:
        headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return headers


def _resolve_static(root: Path, rel_path: str) -> Path | None:
    cleaned = rel_path.lstrip("/")
    if not cleaned:
        return None
    try:
        candidate = (root / cleaned).resolve()
    except OSError:
        return None
    if not candidate.is_relative_to(root):
        return None
    return candidate if candidate.is_file() else None


def _media_type(path: Path) -> str:
    guessed, _ = mimetypes.guess_type(str(path))
    return guessed or "application/octet-stream"


def make_hosted_app(static_dir: str | Path | None = None, *, hsts: bool | None = None):
    """Build a pure ASGI composite app serving /api -> api_app and SPA files from static_dir."""
    raw_dir = static_dir if static_dir is not None else settings.static_dir
    root = Path(raw_dir).resolve() if raw_dir else None
    use_hsts = settings.cookie_secure if hsts is None else hsts
    install_access_log_filter()

    async def asgi(scope, receive, send):
        if scope["type"] == "lifespan":
            await api_app(scope, receive, send)
            return
        if scope["type"] != "http":
            await api_app(scope, receive, send)
            return

        path: str = scope.get("path") or "/"
        if path == "/health":
            await api_app(scope, receive, send)
            return
        if path == "/api" or path.startswith("/api/"):
            stripped = path[4:] or "/"
            next_scope = dict(scope)
            next_scope["path"] = stripped
            raw_path = scope.get("raw_path")
            if isinstance(raw_path, (bytes, bytearray)) and raw_path.startswith(b"/api"):
                next_scope["raw_path"] = bytes(raw_path[4:]) or b"/"
            await api_app(next_scope, receive, send)
            return

        if scope["method"] not in {"GET", "HEAD"}:
            res = PlainTextResponse("Method Not Allowed", status_code=405, headers=_page_headers(hsts=use_hsts, immutable=False))
            await res(scope, receive, send)
            return

        if root is None or not root.is_dir():
            res = PlainTextResponse("Frontend build not found.", status_code=503)
            await res(scope, receive, send)
            return

        target = _resolve_static(root, path)
        if target is not None:
            immutable = path.startswith("/assets/")
            res = FileResponse(
                target,
                media_type=_media_type(target),
                headers=_page_headers(hsts=use_hsts, immutable=immutable),
            )
            await res(scope, receive, send)
            return

        # Missing static asset or unknown file extension: return 404, not index.html.
        tail = path.rsplit("/", 1)[-1]
        if path.startswith("/assets/") or ("." in tail and not tail.endswith(".html")):
            res = PlainTextResponse("Not Found", status_code=404, headers=_page_headers(hsts=use_hsts, immutable=False))
            await res(scope, receive, send)
            return

        index = root / "index.html"
        if not index.is_file():
            res = PlainTextResponse("Frontend index.html missing.", status_code=503)
            await res(scope, receive, send)
            return
        res = FileResponse(
            index,
            media_type="text/html; charset=utf-8",
            headers=_page_headers(hsts=use_hsts, immutable=False),
        )
        await res(scope, receive, send)

    return asgi


app = make_hosted_app()
