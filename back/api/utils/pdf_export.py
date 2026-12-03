import hashlib
import json
import uuid
from datetime import date

from django.core.cache import cache

# Scope of one export, read by the print page under a one-time token: it only
# has to survive the rendering.
SCOPE_CACHE_PREFIX = "pdf_export_scope"
SCOPE_TTL_SECONDS = 300

# Rendered report of a territory, shared by every export of the day: it only
# changes with the data, and the date on its cover stays right.
PDF_CACHE_PREFIX = "pdf_export_pdf"
PDF_TTL_SECONDS = 24 * 60 * 60

SCOPE_KEYS = ("scale", "city_code", "geometry")
COVER_IMAGE_PREFIX = "data:image/png;base64,"
# A PNG snapshot of the cover map weighs a few hundred kB, well under
# Django's default request size limit.
COVER_IMAGE_MAX_LENGTH = 2_000_000


def store_export_scope(scope: dict) -> str:
    token = uuid.uuid4().hex
    cache.set(f"{SCOPE_CACHE_PREFIX}:{token}", scope, timeout=SCOPE_TTL_SECONDS)
    return token


def get_export_scope(token: str) -> dict | None:
    return cache.get(f"{SCOPE_CACHE_PREFIX}:{token}")


def extract_scope(payload: dict) -> dict:
    """The geographic scope of an export request, without the optional extras."""
    return {key: payload[key] for key in SCOPE_KEYS if payload.get(key) is not None}


def extract_cover(payload: dict) -> dict:
    image = payload.get("cover_image")
    bbox = payload.get("cover_bbox")
    if (
        not isinstance(image, str)
        or not image.startswith(COVER_IMAGE_PREFIX)
        or len(image) > COVER_IMAGE_MAX_LENGTH
        or not isinstance(bbox, list)
        or len(bbox) != 4
        or not all(isinstance(value, (int, float)) for value in bbox)
    ):
        return {}
    return {"cover_image": image, "cover_bbox": bbox}


def pdf_cache_key(scope: dict, day: date | None = None) -> str:
    digest = hashlib.sha1(
        json.dumps(scope, sort_keys=True, default=str).encode()
    ).hexdigest()
    return f"{PDF_CACHE_PREFIX}:{(day or date.today()).isoformat()}:{digest}"


def get_cached_pdf(scope: dict) -> bytes | None:
    return cache.get(pdf_cache_key(scope))


def cache_pdf(scope: dict, pdf_bytes: bytes) -> None:
    cache.set(pdf_cache_key(scope), pdf_bytes, timeout=PDF_TTL_SECONDS)
