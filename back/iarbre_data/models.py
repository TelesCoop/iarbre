from django.contrib.gis.db.models import GeometryField, PolygonField
from django.db import models
from django.core.files.base import ContentFile
from django.db.models.signals import pre_save, pre_delete
from django.dispatch import receiver
from django.db.models import Avg

from iarbre_data.settings import SRID_MAPLIBRE, SRID_DB
from api.constants import GeoLevel, DataType
from iarbre_data.data_config import NETWORK_KEY_BY_FACTOR
from iarbre_data.utils.biosphere_land_cover import LandCoverClass
from plantability.constants import (
    PLANTABILITY_NORMALIZED,
    PlantabilityNormalizedThreshold,
)


def create_mapgeometry(instance):
    """Transform the geometry to the map geometry."""
    if instance.map_geometry is None:
        instance.map_geometry = instance.geometry.transform(SRID_MAPLIBRE, clone=True)


class TileAggregateBase(models.Model):
    """Abstract base class for aggregating Tiles at IRIS and city level."""

    geometry = PolygonField(srid=SRID_DB)
    code = models.CharField(max_length=50, null=True, blank=True)
    name = models.CharField(max_length=200, null=True, blank=True)

    class Meta:
        abstract = True

    @property
    def average_normalized_indice(self):
        """As for now the aggregate is the average but it may change later."""
        return self.tiles.aggregate(avg=Avg("plantability_normalized_indice"))["avg"]

    @property
    def average_indice(self):
        return self.tiles.aggregate(avg=Avg("plantability_indice"))["avg"]


def init_plantability_counts():
    """Init value for plantability_counts JSONField."""
    return {str(value): 0 for value in PLANTABILITY_NORMALIZED}


def default_plantability_counts():
    """Default value for plantability_counts JSONField."""
    value = init_plantability_counts()
    value[PlantabilityNormalizedThreshold.NEUTRAL] = 1
    return value


class PlantabilityCount(models.Model):
    """Count of tiles with plantability indice in the range PLANTABILITY_NORMALIZED."""

    plantability_counts = models.JSONField(default=default_plantability_counts)
    meta_factors_avg = models.JSONField(null=True, blank=True)

    class Meta:
        abstract = True


class City(TileAggregateBase, PlantabilityCount):
    """City model."""

    tiles_generated = models.BooleanField(default=False)
    tiles_computed = models.BooleanField(default=False)

    trees_surface = models.FloatField(null=True, blank=True)
    bushes_surface = models.FloatField(null=True, blank=True)
    grass_surface = models.FloatField(null=True, blank=True)
    total_vegetation_surface = models.FloatField(null=True, blank=True)

    def __str__(self):
        return f"CITY name: {self.name}"


class Iris(TileAggregateBase, PlantabilityCount):
    """IRIS is a statistical unit in France."""

    city = models.ForeignKey(
        City, on_delete=models.CASCADE, related_name="irises", null=True, blank=True
    )

    def __str__(self):
        return f"IRIS code: {self.code}"


class Vulnerability(models.Model):
    """Elementary element on the map with the value of the vulnerability description."""

    geometry = PolygonField(srid=SRID_DB)
    map_geometry = PolygonField(srid=SRID_MAPLIBRE, null=True, blank=True)
    vulnerability_index_day = models.FloatField(null=True)
    vulnerability_index_night = models.FloatField(null=True)
    expo_index_day = models.FloatField(null=True)
    expo_index_night = models.FloatField(null=True)
    capaf_index_day = models.FloatField(null=True)
    capaf_index_night = models.FloatField(null=True)
    sensibilty_index_day = models.FloatField(null=True)
    sensibilty_index_night = models.FloatField(null=True)
    details = models.JSONField(null=True, blank=True)

    geolevel = GeoLevel.LCZ.value
    datatype = DataType.VULNERABILITY.value

    def get_layer_properties(self):
        """Return the properties of the tile for the MVT datatype."""
        return {
            "id": self.id,
            "indice_day": self.vulnerability_index_day,
            "indice_night": self.vulnerability_index_night,
            "expo_index_day": self.expo_index_day,
            "expo_index_night": self.expo_index_night,
            "capaf_index_day": self.capaf_index_day,
            "capaf_index_night": self.capaf_index_night,
            "sensibilty_index_day": self.sensibilty_index_day,
            "sensibilty_index_night": self.sensibilty_index_night,
        }


class Tile(models.Model):
    """Elementary element on the map with the value of the indice."""

    geometry = PolygonField(srid=SRID_DB)
    map_geometry = PolygonField(srid=SRID_MAPLIBRE, null=True, blank=True)
    plantability_indice = models.FloatField(null=True)
    plantability_normalized_indice = models.FloatField(null=True, blank=True)
    details = models.JSONField(null=True, blank=True)
    meta_factors = models.JSONField(null=True, blank=True)

    geolevel = GeoLevel.TILE.value
    datatype = DataType.TILE.value

    vulnerability_idx = models.ForeignKey(
        Vulnerability,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        db_constraint=False,  # No DB-level FK constraint
    )

    iris = models.ForeignKey(
        Iris, on_delete=models.CASCADE, related_name="tiles", null=True, blank=True
    )
    city = models.ForeignKey(
        City, on_delete=models.CASCADE, related_name="tiles", null=True, blank=True
    )

    def get_layer_properties(self):
        """Return the properties of the tile for the MVT datatype."""
        return {
            "id": self.id,
            "indice": self.plantability_normalized_indice,
        }


class Data(models.Model):
    """Land occupancy data"""

    geometry = GeometryField(srid=SRID_DB)
    metadata = models.CharField(max_length=50, null=True, blank=True)
    factor = models.CharField(max_length=50, null=True, blank=True)


class NetworkManager(models.Manager):
    def get_queryset(self):
        return super().get_queryset().filter(factor__in=NETWORK_KEY_BY_FACTOR)


class Network(Data):
    """Buffered buried network, a ``Data`` row whose factor is in ``NETWORKS``."""

    objects = NetworkManager()

    class Meta:
        proxy = True

    def get_layer_properties(self):
        """Return the network key of the factor for the MVT layer."""
        return {"network": NETWORK_KEY_BY_FACTOR[self.factor]}


class PublicBuilding(models.Model):
    """Public building site from IGN BD TOPO activity zones and Grand Lyon crèches."""

    class Category(models.TextChoices):
        ENSEIGNEMENT = "enseignement", "Enseignement"
        SANTE = "sante", "Santé"
        ADMINISTRATIF = "administratif", "Administratif"
        CULTURE = "culture", "Culture et loisirs"
        PETITE_ENFANCE = "petite_enfance", "Petite enfance"

    geometry = GeometryField(srid=SRID_DB)
    cleabs = models.CharField(max_length=30, unique=True)
    category = models.CharField(max_length=20, choices=Category.choices)
    nature = models.CharField(max_length=100)
    nature_detaillee = models.CharField(max_length=100, null=True, blank=True)
    name = models.CharField(max_length=255, null=True, blank=True)
    uai = models.CharField(max_length=8, null=True, blank=True)
    fictif = models.BooleanField(default=False)
    insee_commune = models.CharField(max_length=5, null=True, blank=True)
    student_count = models.IntegerField(null=True, blank=True)
    education_priority = models.CharField(max_length=20, null=True, blank=True)
    capacity = models.IntegerField(null=True, blank=True)


class TileFactor(models.Model):
    """Factor of a tile.
    A factor value represent the proportion of land occupancy on the tile."""

    tile = models.ForeignKey(Tile, on_delete=models.CASCADE, related_name="factors")
    factor = models.CharField(max_length=50)
    value = models.FloatField()


class MVTTile(models.Model):
    """Model to store MVT tiles as danjo-media."""

    zoom_level = models.IntegerField()
    tile_x = models.IntegerField()
    tile_y = models.IntegerField()
    geolevel = models.CharField(max_length=50, choices=GeoLevel.choices)
    datatype = models.CharField(
        max_length=50, choices=DataType.choices, default=DataType.TILE.value
    )
    mvt_file = models.FileField(upload_to="mvt_files/")

    def save_mvt(self, mvt_data, filename):
        """Save the MVT data into the FileField."""
        content = ContentFile(mvt_data)
        self.mvt_file.save(filename, content, save=False)
        self.save()

    def __str__(self):
        return f"Tile {self.mvt_file.path}"


@receiver(pre_delete, sender=MVTTile)
def before_delete_mvt_tile(sender, instance, **kwargs):
    """Delete the file when the model is deleted."""
    instance.mvt_file.delete(save=False)


class Lcz(models.Model):
    """Elementary element on the map with the value of the LCZ description."""

    geometry = PolygonField(srid=SRID_DB)
    map_geometry = PolygonField(srid=SRID_MAPLIBRE, null=True, blank=True)
    lcz_index = models.CharField(max_length=4, null=True)
    lcz_description = models.CharField(max_length=50, null=True)
    details = models.JSONField(null=True, blank=True)

    geolevel = GeoLevel.LCZ.value
    datatype = DataType.LCZ.value

    def get_layer_properties(self):
        """Return the properties of the tile for the MVT datatype."""
        return {
            "id": self.id,
            "indice": self.lcz_index,
            "description": self.lcz_description,
        }


class Cadastre(models.Model):
    """Cadastre parcels for Lyon metropolitan area."""

    geometry = PolygonField(srid=SRID_DB)
    map_geometry = PolygonField(srid=SRID_MAPLIBRE, null=True, blank=True)
    parcel_id = models.CharField(max_length=50, unique=True)
    city_code = models.CharField(max_length=10)
    city_name = models.CharField(max_length=200, null=True, blank=True)
    section = models.CharField(max_length=10, null=True, blank=True)
    numero = models.CharField(max_length=20, null=True, blank=True)
    surface = models.IntegerField(null=True, blank=True)

    city = models.ForeignKey(
        City, on_delete=models.CASCADE, related_name="cadastres", null=True, blank=True
    )

    geolevel = GeoLevel.CADASTRE.value
    datatype = DataType.CADASTRE.value

    def get_layer_properties(self):
        """Return the properties of the cadastre parcel for the MVT datatype."""
        return {
            "id": self.id,
            "parcel_id": self.parcel_id,
            "city_code": self.city_code,
            "section": self.section,
            "numero": self.numero,
            "surface": self.surface,
        }

    def __str__(self):
        return f"Parcel {self.parcel_id} in {self.commune_name}"


class StrateChoices(models.TextChoices):
    ARBUSTIF = "arbustif", "Arbustif"
    ARBORESCENT = "arborescent", "Arborescent"
    HERBACEE = "herbacee", "Herbacée"


class Vegestrate(models.Model):
    """Vegestrate data."""

    geometry = PolygonField(srid=SRID_DB)
    map_geometry = PolygonField(srid=SRID_MAPLIBRE, null=True, blank=True)

    strate = models.CharField(
        max_length=20, choices=StrateChoices.choices, null=True, blank=True
    )
    surface = models.FloatField(null=True)
    median_height = models.FloatField(null=True, blank=True)

    class Meta:
        indexes = [
            models.Index(
                fields=["strate", "surface"], name="vegestrate_strate_surface_idx"
            ),
        ]

    geolevel = GeoLevel.TILE.value
    datatype = DataType.VEGESTRATE.value

    def get_layer_properties(self):
        """Return the properties of the vegetation inventory for the MVT datatype."""
        return {
            "id": self.id,
            "indice": self.strate,
            "surface": self.surface,
        }


class BiosphereFunctionalIntegrity(models.Model):
    geometry = PolygonField(srid=SRID_DB)
    map_geometry = PolygonField(srid=SRID_MAPLIBRE, null=True, blank=True)
    indice = models.IntegerField()

    geolevel = GeoLevel.BIOSPHERE_FUNCTIONAL_INTEGRITY.value
    datatype = DataType.BIOSPHERE_FUNCTIONAL_INTEGRITY.value

    def get_layer_properties(self):
        return {
            "id": self.id,
            "indice": self.indice,
        }


class BiosphereFunctionalIntegrityLandCover(models.Model):
    geometry = PolygonField(srid=SRID_DB)
    map_geometry = PolygonField(srid=SRID_MAPLIBRE, null=True, blank=True)
    land_cover = models.CharField(max_length=50, choices=LandCoverClass.choices)
    binary = models.BooleanField(null=True)

    def get_layer_properties(self):
        return {
            "id": self.id,
            "land_cover": self.land_cover,
            "binary": self.binary,
        }


@receiver(pre_save, sender=Lcz)
@receiver(pre_save, sender=Vulnerability)
@receiver(pre_save, sender=Tile)
@receiver(pre_save, sender=Cadastre)
@receiver(pre_save, sender=Vegestrate)
@receiver(pre_save, sender=BiosphereFunctionalIntegrity)
@receiver(pre_save, sender=BiosphereFunctionalIntegrityLandCover)
def before_save(sender, instance, **kwargs):
    create_mapgeometry(instance)
