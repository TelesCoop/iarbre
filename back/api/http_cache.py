"""HTTP caching policy of the API views.

nginx is the only cache of HTTP responses (``api_cache`` zone, see
``deploy/telescoop-deploy/tasks/templates/nginx.conf.j2``), purged on every
data import. Views only declare how long a response may be kept:

- ``X-Accel-Expires``: how long nginx keeps it. Read by nginx in priority over
  any other header and never forwarded to the client.
- ``Cache-Control: public, max-age``: how long browsers keep it. Short, since
  a purge on the server cannot reach browsers.

The Django cache only holds internal values (throttling counters, PDF export
scopes, WMS layer bounds, orthophoto proxy), never whole API responses.
"""

from functools import wraps

from django.utils.cache import patch_cache_control

from api.constants import ONE_HOUR, ONE_MONTH

# Data only changes on import, which purges the nginx cache.
PROXY_TTL = ONE_MONTH
BROWSER_TTL = ONE_HOUR


def http_cache(proxy: int = PROXY_TTL, browser: int = BROWSER_TTL):
    """Mark successful GET/HEAD responses of a view as cacheable.

    Use on class-based views with ``method_decorator(http_cache())``.
    Errors are never marked, so a transient failure is not cached.
    """

    def decorator(view):
        @wraps(view)
        def wrapped(request, *args, **kwargs):
            response = view(request, *args, **kwargs)
            if request.method in ("GET", "HEAD") and response.status_code == 200:
                patch_cache_control(response, public=True, max_age=browser)
                response["X-Accel-Expires"] = str(proxy)
            return response

        return wrapped

    return decorator
