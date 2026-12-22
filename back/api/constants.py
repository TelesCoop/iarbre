from pathlib import Path

from django.conf import settings
from django.db.models import TextChoices

# Cache durations, in seconds
ONE_HOUR = 60 * 60
ONE_DAY = 24 * ONE_HOUR
ONE_MONTH = 30 * ONE_DAY

DEFAULT_ZOOM_LEVELS = (10, 18)

ZOOM_TO_GRID_SIZE = {10: 75, 11: 50, 12: 50, 13: 20, 14: 10, 15: 10}

# GeoTIFFs served as WMS layers and raster tiles, relative to MEDIA_ROOT
WMS_RASTER_DIR = Path("rasters/WMS")


def wms_raster_root() -> Path:
    """Absolute WMS raster directory, resolved at call time to honor settings overrides."""
    return Path(settings.MEDIA_ROOT) / WMS_RASTER_DIR


class GeoLevel(TextChoices):
    TILE = "tile", "Tile"
    CITY = "city", "City"
    IRIS = "iris", "Iris"
    LCZ = "lcz", "LCZ"
    CADASTRE = "cadastre", "Cadastre"
    BIOSPHERE_FUNCTIONAL_INTEGRITY = (
        "biosphere_functional_integrity",
        "Biosphere Functional Integrity",
    )


class DataType(TextChoices):
    LCZ = "lcz", "LCZ"
    TILE = "plantability", "Plantability"
    VULNERABILITY = "vulnerability", "Vulnerability"
    CADASTRE = "cadastre", "Cadastre"
    BIOSPHERE_FUNCTIONAL_INTEGRITY = (
        "biosphere_functional_integrity",
        "Biosphere Functional Integrity",
    )
    LIDAR = "vegetation", "Vegetation"
    VEGESTRATE = "vegestrate", "Vegestrate"


class FrontendDataType(TextChoices):
    """DataType enum used by the frontend"""

    PLANTABILITY = "plantability", "Plantability"
    VULNERABILITY = "vulnerability", "Vulnerability"
    CLIMATE_ZONE = "lcz", "LCZ"
    PLANTABILITY_VULNERABILITY = (
        "plantability_vulnerability",
        "Plantability & Vulnerability",
    )
    VEGESTRATE = ("vegestrate", "Vegestrate")


PET_RASTERS: dict[int, str] = {2020: "PET_index_2020", 2090: "PET_index_1m_2090"}
SHADOW_RASTER = "Shadow"
# Hours of the day served by the hourly rasters (band = hour + 1).
HOURLY_RASTER_HOURS = range(24)
NETWORKS_MIN_ZOOM = 15
NETWORKS_MAX_ZOOM = 17


# Score ranges for different data types
PLANTABILITY_MAX_SCORE = 10
VULNERABILITY_MAX_SCORE = 9

# Rounding precision for calculated indices
INDICE_ROUNDING_DECIMALS = 1
