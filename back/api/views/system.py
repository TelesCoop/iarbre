"""Operations: health check and data metadata."""

import django
from django.utils.decorators import method_decorator
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView
from telescoop_backup.backup import FILE_FORMAT, get_backups

from api.http_cache import http_cache
from api.schema import TAG_METADATA


class HealthCheckView(APIView):
    def get(self, request, *args, **kwargs):
        django.db.connection.ensure_connection()
        return Response("OK")


@extend_schema(
    tags=[TAG_METADATA],
    summary="Date de génération des données",
    description="Mois de génération des données (`AAAA-MM`). Cache : 1 heure (navigateur), 30 jours (serveur).",
    responses=inline_serializer(
        "Metadata", {"generation_date": serializers.CharField(allow_null=True)}
    ),
)
class MetadataView(APIView):
    @method_decorator(http_cache())
    def get(self, request):
        backups = get_backups(date_format=FILE_FORMAT)
        generation_date = backups[-1]["key"]["Key"].split("T")[0][:7]
        return Response(
            {"generation_date": generation_date if generation_date else None}
        )
