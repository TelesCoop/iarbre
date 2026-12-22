"""HTTP caching policy of the API views.

nginx is the only cache of HTTP responses (``api_cache`` zone, see
``deploy/telescoop-deploy/tasks/templates/nginx.conf.j2``), purged on every
data import. It covers all of ``/api/`` but has no default TTL: it keeps only
the responses a view marks, so a new route needs no nginx change. Views only
declare how long a response may be kept:

- ``X-Accel-Expires``: how long nginx keeps it, ``HTTP_CACHE_PROXY_TTL`` (30 days
  by default, shorter on feature environments whose deploy does not purge nginx).
  Read by nginx in priority over any other header and never forwarded to the client.
- ``Cache-Control: public, max-age``: how long browsers keep it. Short, since
  a purge on the server cannot reach browsers.

The cache key is the URL only (no cookie, no ``Authorization``): never mark a
response that depends on the user, it would be served to everyone.

The Django cache only holds internal values (throttling counters, PDF export
scopes, WMS layer bounds, orthophoto proxy), never whole API responses.
"""

from functools import wraps

from django.conf import settings
from django.utils.cache import patch_cache_control

from api.constants import ONE_HOUR

BROWSER_TTL = ONE_HOUR


def http_cache(proxy: int | None = None, browser: int = BROWSER_TTL):
    """Mark successful GET/HEAD responses of a view as cacheable.

    Use on class-based views with ``method_decorator(http_cache())``.
    Errors are never marked, so a transient failure is not cached. A view that
    degrades an error into a 200 (e.g. a blank tile) must send
    ``Cache-Control: no-store``: the response is then left unmarked and nginx
    does not keep it.

    ``proxy`` defaults to ``settings.HTTP_CACHE_PROXY_TTL``, read on each request.
    """

    def decorator(view):
        @wraps(view)
        def wrapped(request, *args, **kwargs):
            response = view(request, *args, **kwargs)
            if (
                request.method in ("GET", "HEAD")
                and response.status_code == 200
                and "no-store" not in response.get("Cache-Control", "")
            ):
                patch_cache_control(response, public=True, max_age=browser)
                proxy_ttl = settings.HTTP_CACHE_PROXY_TTL if proxy is None else proxy
                response["X-Accel-Expires"] = str(proxy_ttl)
            return response

        return wrapped

    return decorator
