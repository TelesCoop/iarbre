"""Dashboard aggregations for the metropole, a city, an IRIS or a drawn polygon."""

from dataclasses import dataclass

from django.contrib.gis.db.models.functions import Area, Intersection
from django.db.models import (
    Avg,
    ExpressionWrapper,
    FloatField,
    Q,
    QuerySet,
    Sum,
    Value,
)
from django.db.models.fields.json import KeyTextTransform
from django.db.models.functions import Cast, NullIf
from django.db.models.lookups import IsNull

from api.constants import INDICE_ROUNDING_DECIMALS
from iarbre_data.models import (
    BiosphereFunctionalIntegrity,
    City,
    Data,
    Iris,
    Lcz,
    Tile,
    Vegestrate,
    Vulnerability,
)

M2_TO_KM2 = 1_000_000

BUILT_LCZ_INDICES = {"1", "2", "3", "4", "5", "6", "8", "9"}


def safe_round(value: float | None) -> float:
    return round(value, INDICE_ROUNDING_DECIMALS) if value is not None else 0


def _scope_area(geometry_filter: dict) -> Cast:
    """Area of each row's part inside the scope (whole row when unscoped)."""
    scope_geometry = geometry_filter.get("geometry__intersects")
    geometry = (
        Intersection("geometry", Value(scope_geometry))
        if scope_geometry
        else "geometry"
    )
    return Cast(Area(geometry), output_field=FloatField())


def _area_weighted_json_avg(
    key: str, geometry_filter: dict, built_only: bool = False
) -> ExpressionWrapper:
    """Area-weighted mean of a ``details`` key; rows without the key are ignored."""
    value = Cast(KeyTextTransform(key, "details"), output_field=FloatField())
    area = _scope_area(geometry_filter)
    condition = Q(IsNull(value, False))
    if built_only:
        condition &= Q(lcz_index__in=BUILT_LCZ_INDICES)
    return ExpressionWrapper(
        Sum(value * area, filter=condition)
        / NullIf(Sum(area, filter=condition), Value(0.0)),
        output_field=FloatField(),
    )


def weighted_avg(counts: dict) -> float:
    """Weighted mean of integer keys; weights may be counts or areas."""
    total = sum(counts.values())
    if total == 0:
        return 0.0
    return sum(int(k) * v for k, v in counts.items()) / total


@dataclass
class DashboardScope:
    city: City | None
    iris: Iris | None
    geometry_filter: dict
    cities_qs: QuerySet[City]
    area_m2: float


def division_scope(city: City | None, iris: Iris | None) -> DashboardScope:
    """Scope for a predefined scale: an IRIS, a city, or the whole metropole
    when both are None."""
    cities_qs = City.objects.all()
    geometry = iris.geometry if iris else city.geometry if city else None

    if geometry:
        area_m2 = geometry.area
    else:
        area_m2 = (
            cities_qs.annotate(geom_area=Area("geometry"))
            .aggregate(total=Sum("geom_area"))["total"]
            .sq_m
        )

    return DashboardScope(
        city=city,
        iris=iris,
        geometry_filter={"geometry__intersects": geometry} if geometry else {},
        cities_qs=cities_qs,
        area_m2=area_m2,
    )


def polygon_scope(polygon) -> DashboardScope:
    """Scope for a user-drawn polygon."""
    return DashboardScope(
        city=None,
        iris=None,
        geometry_filter={"geometry__intersects": polygon},
        cities_qs=City.objects.none(),
        area_m2=polygon.area,
    )


def assemble_dashboard_data(scope: DashboardScope, plantability: dict) -> dict:
    """Build the dashboard payload from a scope and a precomputed plantability dict.

    Shared by the predefined-scale view (GET) and the drawn-polygon view (POST):
    every aggregation but plantability already works off ``scope.geometry_filter``.
    """
    return {
        "city": _serialize_city(scope.city),
        "areaKm2": round(scope.area_m2 / M2_TO_KM2, 3),
        "plantability": plantability,
        "vulnerability": _aggregate_vulnerability(scope.geometry_filter),
        "vegetation": _aggregate_vegetation(scope.geometry_filter),
        "lcz": _aggregate_lcz(scope.geometry_filter),
        "buildings": _aggregate_buildings(scope.geometry_filter),
        "biosphere": _aggregate_biosphere(scope.geometry_filter),
    }


# --- Plantability -----------------------------------------------------------


def aggregate_plantability(scope: DashboardScope) -> dict:
    """Plantability for a predefined scale, from precomputed plantability_counts."""
    if scope.iris:
        return {
            "averageNormalizedIndice": safe_round(
                weighted_avg(scope.iris.plantability_counts)
            ),
            "distribution": scope.iris.plantability_counts,
            "distributionByDivision": [],
            "metaFactors": scope.iris.meta_factors_avg or {},
        }

    if scope.city:
        return {
            "averageNormalizedIndice": safe_round(
                weighted_avg(scope.city.plantability_counts)
            ),
            "distribution": scope.city.plantability_counts,
            "distributionByDivision": _plantability_by_subdivision(
                Iris.objects.filter(city=scope.city)
            ),
            "metaFactors": scope.city.meta_factors_avg or {},
        }

    total_counts: dict[str, int] = {}
    meta_totals: dict[str, float] = {}
    meta_total_weight = 0
    divisions = []

    for city in scope.cities_qs.only(
        "code", "name", "plantability_counts", "meta_factors_avg"
    ):
        for key, count in city.plantability_counts.items():
            total_counts[key] = total_counts.get(key, 0) + count
        tile_count = sum(city.plantability_counts.values())
        if city.meta_factors_avg and tile_count > 0:
            for key, val in city.meta_factors_avg.items():
                meta_totals[key] = meta_totals.get(key, 0.0) + val * tile_count
            meta_total_weight += tile_count
        divisions.append(
            {
                "code": city.code,
                "name": city.name or city.code,
                "averageNormalizedIndice": safe_round(
                    weighted_avg(city.plantability_counts)
                ),
                "distribution": city.plantability_counts,
            }
        )

    meta_factors_avg = (
        {k: safe_round(v / meta_total_weight) for k, v in meta_totals.items()}
        if meta_total_weight > 0
        else {}
    )

    return {
        "averageNormalizedIndice": safe_round(weighted_avg(total_counts)),
        "distribution": total_counts,
        "distributionByDivision": divisions,
        "metaFactors": meta_factors_avg,
    }


def aggregate_plantability_from_polygon(polygon) -> dict:
    """Plantability for an arbitrary polygon, computed from intersected tiles
    (no precomputed plantability_counts exist for a drawn zone)."""
    tile_rows = Tile.objects.filter(geometry__intersects=polygon).values(
        "plantability_normalized_indice", "iris"
    )

    distribution: dict[str, int] = {}
    counts_by_iris: dict[int, int] = {}
    for row in tile_rows:
        indice = row["plantability_normalized_indice"]
        if indice is not None:
            key = str(int(indice))
            distribution[key] = distribution.get(key, 0) + 1
        iris_id = row["iris"]
        if iris_id is not None:
            counts_by_iris[iris_id] = counts_by_iris.get(iris_id, 0) + 1

    return {
        "averageNormalizedIndice": safe_round(weighted_avg(distribution)),
        "distribution": distribution,
        "distributionByDivision": [],
        "metaFactors": _meta_factors_from_iris_counts(counts_by_iris),
    }


def _plantability_by_subdivision(divisions: QuerySet) -> list[dict]:
    return [
        {
            "code": d.code,
            "name": d.name or d.code,
            "averageNormalizedIndice": safe_round(weighted_avg(d.plantability_counts)),
            "distribution": d.plantability_counts,
        }
        for d in divisions.only("code", "name", "plantability_counts")
    ]


def _meta_factors_from_iris_counts(counts_by_iris: dict[int, int]) -> dict:
    """Tile-count-weighted average of the meta_factors_avg of intersected IRIS."""
    if not counts_by_iris:
        return {}

    weighted: dict[str, float] = {}
    total_weight = 0
    for iris in Iris.objects.filter(id__in=counts_by_iris.keys()).only(
        "id", "meta_factors_avg"
    ):
        if not iris.meta_factors_avg:
            continue
        weight = counts_by_iris[iris.id]
        total_weight += weight
        for key, value in iris.meta_factors_avg.items():
            weighted[key] = weighted.get(key, 0.0) + value * weight

    if total_weight == 0:
        return {}
    return {key: safe_round(value / total_weight) for key, value in weighted.items()}


# --- Other indicators ---------------------------------------------------------


def _serialize_city(city: City | None) -> dict | None:
    if not city:
        return None
    return {"id": city.id, "code": city.code, "name": city.name}


def _aggregate_vulnerability(geometry_filter: dict) -> dict:
    qs = Vulnerability.objects.all()
    if geometry_filter:
        qs = qs.filter(**geometry_filter)

    result = qs.aggregate(
        avg_day=Avg("vulnerability_index_day"),
        avg_night=Avg("vulnerability_index_night"),
        avg_expo_day=Avg("expo_index_day"),
        avg_expo_night=Avg("expo_index_night"),
        avg_sensibility_day=Avg("sensibilty_index_day"),
        avg_sensibility_night=Avg("sensibilty_index_night"),
        avg_capaf_day=Avg("capaf_index_day"),
        avg_capaf_night=Avg("capaf_index_night"),
    )

    return {
        "averageDay": safe_round(result["avg_day"]),
        "averageNight": safe_round(result["avg_night"]),
        "expoDay": safe_round(result["avg_expo_day"]),
        "expoNight": safe_round(result["avg_expo_night"]),
        "sensibilityDay": safe_round(result["avg_sensibility_day"]),
        "sensibilityNight": safe_round(result["avg_sensibility_night"]),
        "capafDay": safe_round(result["avg_capaf_day"]),
        "capafNight": safe_round(result["avg_capaf_night"]),
    }


def _aggregate_vegetation(geometry_filter: dict) -> dict:
    qs = Vegestrate.objects.all()
    if geometry_filter:
        qs = qs.filter(**geometry_filter)

    by_strate = {
        row["strate"]: row["total"]
        for row in qs.values("strate").annotate(total=Sum("surface"))
    }

    trees = by_strate.get("arborescent", 0) or 0
    bushes = by_strate.get("arbustif", 0) or 0
    grass = by_strate.get("herbacee", 0) or 0
    total = trees + bushes + grass

    return {
        "totalM2": total,
        "treesSurfaceM2": trees,
        "bushesSurfaceM2": bushes,
        "grassSurfaceM2": grass,
    }


def _aggregate_lcz(geometry_filter: dict) -> dict:
    qs = Lcz.objects.all()
    if geometry_filter:
        qs = qs.filter(**geometry_filter)

    result = qs.aggregate(
        avg_hre_built=_area_weighted_json_avg("hre", geometry_filter, built_only=True),
        avg_bur_built=_area_weighted_json_avg("bur", geometry_filter, built_only=True),
        avg_ror=_area_weighted_json_avg("ror", geometry_filter),
        avg_bsr=_area_weighted_json_avg("bsr", geometry_filter),
        avg_bur=_area_weighted_json_avg("bur", geometry_filter),
        avg_war=_area_weighted_json_avg("war", geometry_filter),
        avg_ver=_area_weighted_json_avg("ver", geometry_filter),
        avg_vhr=_area_weighted_json_avg("vhr", geometry_filter),
    )

    return {
        "averageBuildingSurfaceRate": safe_round(result["avg_bur_built"]),
        "averageBuildingHeight": safe_round(result["avg_hre_built"]),
        "impermeableSurfaceRate": safe_round(result["avg_ror"]),
        "permeableSoilRate": safe_round(result["avg_bsr"]),
        "buildingRate": safe_round(result["avg_bur"]),
        "treeCoverRate": safe_round(result["avg_vhr"]),
        "totalVegetationRate": safe_round(result["avg_ver"]),
        "waterRate": safe_round(result["avg_war"]),
    }


def _aggregate_buildings(geometry_filter: dict) -> dict:
    qs = Data.objects.filter(factor="Bâtiments")
    if geometry_filter:
        qs = qs.filter(**geometry_filter)
    result = qs.annotate(
        area_m2=Cast(Area("geometry"), output_field=FloatField())
    ).aggregate(avg_area=Avg("area_m2"))
    return {"averageBuildingFootprintM2": safe_round(result["avg_area"])}


def _aggregate_biosphere(geometry_filter: dict) -> dict:
    qs = BiosphereFunctionalIntegrity.objects.all()
    if geometry_filter:
        qs = qs.filter(**geometry_filter)
    distribution = {
        str(row["indice"]): row["area"]
        for row in qs.values("indice")
        .annotate(area=Sum(_scope_area(geometry_filter)))
        .order_by("indice")
    }
    return {
        "averageIndice": safe_round(weighted_avg(distribution)),
        "distribution": distribution,
    }
