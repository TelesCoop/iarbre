import json
import time

import geopandas as gpd
import pandas as pd
import requests
from django.core.management import BaseCommand, CommandError
from requests.adapters import HTTPAdapter
from shapely import set_precision
from shapely.geometry import Point, Polygon, mapping
from urllib3.util import Retry

from api.services.polygon import MAX_POLYGON_AREA_M2, MAX_VERTICES
from iarbre_data.data_config import CULTURE_PLACES, PUBLIC_BUILDINGS
from iarbre_data.models import PublicBuilding
from iarbre_data.settings import SRID_DB, SRID_DOWNLOADED_DATA
from iarbre_data.utils.culture_listing import extract_places
from iarbre_data.utils.download import download_dbtopo

session = requests.Session()
session.headers["User-Agent"] = "iarbre-culture-importer/1.0"
session.mount(
    "https://",
    HTTPAdapter(
        max_retries=Retry(total=5, backoff_factor=2, status_forcelist=[429, 503])
    ),
)


def fetch_first_feature(url: str, params: dict) -> dict | None:
    response = session.get(url, params={**params, "limit": 1}, timeout=30)
    response.raise_for_status()
    return next(iter(response.json()["features"]), None)


def geocode(address: str) -> Point | None:
    """Geocode with IGN when it knows the house number, else with Photon, better on named places."""
    feature = fetch_first_feature(CULTURE_PLACES["ign_geocoder_url"], {"q": address})
    if feature is None or feature["properties"]["type"] != "housenumber":
        time.sleep(CULTURE_PLACES["geocoder_delay_s"])
        feature = fetch_first_feature(
            CULTURE_PLACES["geocoder_url"],
            {"q": address, "bbox": CULTURE_PLACES["geocoder_bbox"]},
        )
    if feature is None:
        return None
    return (
        gpd.GeoSeries(
            [Point(feature["geometry"]["coordinates"])], crs=SRID_DOWNLOADED_DATA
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
        "Extract the culture places of the listing to a CSV file, then locate them in the "
        "GeoJSON file served by the showcase. Without the listing, reuse the tracked CSV. "
        "No database write: the showcase shares the preprod database."
    )

    def write_csv(self):
        if not CULTURE_PLACES["listing"].exists():
            self.stderr.write(
                f"No listing at {CULTURE_PLACES['listing']}, CSV not updated"
            )
            return
        try:
            places, skipped = extract_places(
                pd.read_excel(CULTURE_PLACES["listing"]), CULTURE_PLACES["corrections"]
            )
        except ValueError as error:
            raise CommandError(error) from error
        for cell in skipped:
            self.stderr.write(f"Skipped from the listing: {cell}")
        places.to_csv(CULTURE_PLACES["csv"], index=False)

    def handle(self, *args, **options):
        self.write_csv()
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
