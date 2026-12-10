"""Permissions for the internal API."""

from django.conf import settings
from rest_framework.permissions import BasePermission
from rest_framework.throttling import BaseThrottle


class IsServer(BasePermission):
    """Only the server itself, i.e. requests from an IP in ``THROTTLE_EXEMPT_IPS``.

    The client IP is resolved like the throttles do (``NUM_PROXIES``): the entry
    nginx appends to X-Forwarded-For, so a client cannot claim the server IP.
    """

    def has_permission(self, request, view):
        return BaseThrottle().get_ident(request) in settings.THROTTLE_EXEMPT_IPS
