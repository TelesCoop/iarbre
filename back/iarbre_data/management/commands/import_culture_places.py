import json
import time

import geopandas as gpd
import pandas as pd
import requests
from django.core.management import BaseCommand
from requests.adapters import HTTPAdapter
from shapely import set_precision
from shapely.geometry import Point, Polygon, mapping
from urllib3.util import Retry

from api.services.polygon import MAX_POLYGON_AREA_M2, MAX_VERTICES
from iarbre_data.data_config import CULTURE_PLACES, PUBLIC_BUILDINGS
from iarbre_data.models import PublicBuilding
from iarbre_data.settings import SRID_DB, SRID_DOWNLOADED_DATA
from iarbre_data.utils.download import download_dbtopo


session = requests.Session()
session.headers["User-Agent"] = "iarbre-culture-importer/1.0"
session.mount(
    "https://",
    HTTPAdapter(
        max_retries=Retry(total=5, backoff_factor=2, status_forcelist=[429, 503])
    ),
)


def geocode(address: str) -> Point | None:
    """Geocode with Photon restricted to the Lyon area, like the front geocoder."""
    time.sleep(CULTURE_PLACES["geocoder_delay_s"])
    response = session.get(
        CULTURE_PLACES["geocoder_url"],
        params={"q": address, "bbox": CULTURE_PLACES["geocoder_bbox"], "limit": 1},
        timeout=30,
    )
    response.raise_for_status()
    features = response.json()["features"]
    if not features:
        return None
    return (
        gpd.GeoSeries(
            [Point(features[0]["geometry"]["coordinates"])], crs=SRID_DOWNLOADED_DATA
        )
        .to_crs(SRID_DB)
        .iloc[0]
    )


def find_footprint(point: Point, candidates: gpd.GeoSeries, snap_distance: float = 0):
    """Smallest candidate containing the point, else the nearest one within snap_distance."""
    containing = candidates.iloc[candidates.sindex.query(point, predicate="within")]
    if not containing.empty:
        return containing.loc[containing.area.idxmin()]
    if snap_distance:
        _, nearest = candidates.sindex.nearest(point, max_distance=snap_distance)
        if len(nearest):
            return candidates.iloc[nearest[0]]
    return None


def dashboard_zone(footprint, buffer_m: float) -> Polygon | None:
    """Footprint buffered and simplified to a single polygon the zone dashboard accepts."""
    zone = footprint.buffer(buffer_m)
    if zone.geom_type != "Polygon":
        zone = zone.convex_hull
    zone = Polygon(zone.exterior)
    tolerance = 1.0
    while len(zone.exterior.coords) > MAX_VERTICES:
        zone = zone.simplify(tolerance)
        tolerance *= 2
    return zone if zone.area <= MAX_POLYGON_AREA_M2 else None


class Command(BaseCommand):
    help = (
        "Write the curated culture places to a GeoJSON file served by the showcase. "
        "No database write: the showcase shares the preprod database."
    )

    def handle(self, *args, **options):
        places = pd.read_csv(CULTURE_PLACES["csv"])
        footprints = {
            "batiment": download_dbtopo(PUBLIC_BUILDINGS["bdtopo_url"]).geometry,
            "zone": download_dbtopo(
                PUBLIC_BUILDINGS["bdtopo_url"],
                typename=PUBLIC_BUILDINGS["bdtopo_typename"],
                cache_name="public_buildings",
                columns=PUBLIC_BUILDINGS["bdtopo_columns"],
            ).geometry,
            "gare": download_dbtopo(
                PUBLIC_BUILDINGS["bdtopo_url"],
                typename=CULTURE_PLACES["station_typename"],
                cache_name="transport_equipments",
                columns=["nature", "toponyme"],
            )
            .loc[lambda equipments: equipments.nature.str.startswith("Gare")]
            .geometry,
        }
        snap_distances = {"batiment": CULTURE_PLACES["snap_distance_m"]}

        buildings = []
        for place in places.itertuples():
            label = f"{place.structure} - {place.lieu}"
            point = geocode(place.adresse)
            if point is None:
                self.stderr.write(f"Skipped, address not found: {label}")
                continue
            footprint = find_footprint(
                point, footprints[place.emprise], snap_distances.get(place.emprise, 0)
            )
            if footprint is None:
                self.stderr.write(f"No {place.emprise} found, kept as point: {label}")
            geometry = point if footprint is None else footprint
            zone = dashboard_zone(geometry, CULTURE_PLACES["dashboard_buffer_m"])
            if zone is None:
                self.stderr.write(f"Zone too large for the dashboard: {label}")
            buildings.append(
                {
                    "geometry": geometry,
                    "dashboard_zone": zone,
                    "name": place.structure,
                    "category": PublicBuilding.Category.CULTURE.value,
                    "nature": place.type,
                    "nature_detaillee": place.lieu,
                    "student_count": None,
                    "education_priority": None,
                    "capacity": None,
                }
            )

        features = gpd.GeoDataFrame(buildings, crs=SRID_DB).to_crs(SRID_DOWNLOADED_DATA)
        zones = gpd.GeoSeries(features.pop("dashboard_zone"), crs=SRID_DB).to_crs(
            SRID_DOWNLOADED_DATA
        )
        collection = features.to_geo_dict()
        for feature_id, (feature, zone) in enumerate(
            zip(collection["features"], zones), start=1
        ):
            feature["id"] = feature_id
            # Rounded: Terra Draw rejects coordinates with more than 9 decimals.
            feature["properties"]["dashboard_zone"] = (
                None if zone is None else mapping(set_precision(zone, 1e-6))
            )
        CULTURE_PLACES["geojson"].write_text(
            json.dumps(collection, indent=2, sort_keys=True) + "\n"
        )

        self.stdout.write(
            self.style.SUCCESS(
                f"Imported {len(buildings)}/{len(places)} culture places"
            )
        )
