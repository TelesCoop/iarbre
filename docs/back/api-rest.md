# API REST

Cette page décrit l'API DjangoREST (application `api` pour le backend). Elle sert de référence pour le frontend, pour les intégrations SIG.

### Adresses

| Préfixe              | Contenu                                                                                                         | Fichier                     |
| -------------------- | --------------------------------------------------------------------------------------------------------------- | --------------------------- |
| `/api/v1/`           | **API publique** : contrat stable, utilisable par des tiers. Un changement cassant demande une nouvelle version | `back/api/urls/public.py`   |
| `/api/app/`          | **Routes internes** au frontend, sans garantie de stabilité                                                     | `back/api/urls/app.py`      |
| `/api/health-check/` | Supervision                                                                                                     | `back/api/urls/__init__.py` |

Hors développement local, seul nginx ajoute les en-têtes CORS : pour les origines listées dans `cors_allowed_origins` (variable de déploiement), et sur toutes les routes de `/api/v1/`, sauf `wfs/` et `wms/`. Un navigateur sur une autre origine ne peut donc pas appeler l'API ; les clients hors navigateur (QGIS, scripts) ne sont pas concernés.

Les chemins de cette page sont relatifs à `/api/v1/`, sauf dans la partie [Routes internes](#routes-internes) où ils sont relatifs à `/api/app/`.

`/api/wfs/`, `/api/wms/` et `/api/rasters/{raster_type}/` restent servis à leur ancienne adresse (même vue, sans redirection) : ces URL ont pu être enregistrées dans des projets QGIS ou partagées. Les accès WFS et WMS, anciennes adresses comprises, sont suivis dans Matomo.

### Schéma OpenAPI

L'API publique est décrite par un schéma OpenAPI 3 généré par `drf-spectacular` :

- `/api/v1/schema/` : schéma (YAML, `?format=json` pour du JSON) ;
- `/api/v1/docs/` : Swagger UI, dont les fichiers JS/CSS sont servis par nos fichiers statiques (`drf-spectacular-sidecar`, aucun CDN).

Seules les routes `/api/v1/` y figurent (filtre `api.schema.public_endpoints_only`). Le WFS (`django-gisserver`, hors DRF) n'y est pas : il se décrit lui-même par `GetCapabilities`. Les vues publiques sont annotées avec `@extend_schema` ; pour vérifier le schéma après une modification :

```bash
python manage.py spectacular --validate --fail-on-warn --file /dev/null
```

### Casse des clés JSON

Le renderer par défaut est `djangorestframework_camel_case` :

- les clés des réponses JSON sont converties en **camelCase** (`plantability_normalized_indice` devient `plantabilityNormalizedIndice`), y compris les propriétés des GeoJSON ;
- les clés des corps JSON envoyés en `POST` peuvent être en camelCase ou en snake_case, elles sont converties en snake_case ;
- les **paramètres de requête (query string) ne sont pas convertis** : ils s'écrivent tels que documentés (`city_code`, `geometry__intersects`, etc.).

### Coordonnées et projections

| Contexte                                                             | Projection             | Ordre                                                          |
| -------------------------------------------------------------------- | ---------------------- | -------------------------------------------------------------- |
| Paramètres `lat` / `lng`, `geometry__intersects`, polygones envoyés  | EPSG:4326 (WGS 84)     | `lng,lat` pour `geometry__intersects`, paramètres nommés sinon |
| GeoJSON renvoyés (`qpv/`, `public-buildings/`, `boundaries/cities/`) | EPSG:4326              | `[lng, lat]`                                                   |
| Stockage en base                                                     | EPSG:2154 (Lambert-93) | -                                                              |
| Tuiles MVT                                                           | EPSG:3857              | schéma XYZ                                                     |

Un polygone envoyé sans SRID est considéré en EPSG:4326.

### Limites

- Polygones (`in-polygon`) : surface maximale **5 km²** et **100 sommets** maximum (`back/api/services/polygon.py`).
- Throttling, par IP (`back/api/throttling.py`, taux dans `REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]`) :
  - `POST /api/v1/tiles/<datatype>/in-polygon/` et `POST /api/v1/dashboard/in-polygon/` : **30 requêtes/minute** (limite partagée) ;
  - `POST /api/app/feedback/` et `POST /api/app/short-links/` : **10 requêtes/minute** (limite partagée) ;
  - `POST /api/app/dashboard/export-pdf/` : **2 requêtes/minute** et **20 requêtes/heure**.

  Au-delà, l'API répond `429`. Les IP du serveur (`THROTTLE_EXEMPT_IPS`) ne sont pas limitées : le navigateur headless de l'export PDF appelle l'API depuis le serveur.

### Cache

Le seul cache des réponses est celui de nginx (zone `api_cache`, `deploy/telescoop-deploy/tasks/templates/nginx.conf.j2`), vidé à chaque import de données. Les vues GET déclarent leur cache avec le décorateur `http_cache` (`back/api/http_cache.py`), uniquement sur les réponses `200` qui n'envoient pas `Cache-Control: no-store`. Une tuile raster dont le rendu échoue est servie vide avec `no-store`, pour qu'une erreur passagère ne reste pas en cache :

- `X-Accel-Expires` : durée de conservation par nginx, réglage `http_cache.proxy_ttl` du `settings.ini` (variable Ansible `http_cache_proxy_ttl`) : **30 jours** par défaut, **1 heure** sur les environnements feature, dont le déploiement ne vide pas ce cache. nginx lit cet en-tête en priorité et ne le transmet pas au client ;
- `Cache-Control: public, max-age` : durée de conservation par le navigateur, **1 heure** par défaut (une purge côté serveur n'atteint pas les navigateurs).

Routes décorées : tuiles (MVT, hauteur de végétation, réseaux, PET et ombre), `tiles/{datatype}/{id}/`, `dashboard/`, `cities/`, `iris/`, `boundaries/cities/`, `qpv/`, `public-buildings/`, `metadata/`, `wfs/` et `wms/`. nginx n'a pas de durée par défaut (`proxy_cache_valid`) : une réponse sans `X-Accel-Expires` ni `Cache-Control` n'est pas mise en cache. `rasters/` n'est pas décorée : nginx la garde 1 heure, d'après son `Cache-Control: max-age`. Le cache nginx couvre tout `/api/` : une nouvelle route n'exige aucune modification de nginx, il suffit de décorer la vue. La clé de cache est l'URL seule (ni cookie ni `Authorization`) : ne jamais décorer une vue dont la réponse dépend de l'utilisateur.

Le cache Django ne contient jamais de réponses de l'API publique, seulement des valeurs internes : compteurs de throttling, scopes d'export PDF, emprises des couches WMS et tuiles du proxy orthophoto (6 mois).

### Codes d'erreur

| Code  | Cas                                                                               |
| ----- | --------------------------------------------------------------------------------- |
| `400` | Paramètre manquant ou invalide. Corps `{"error": "..."}` (ou texte brut pour WMS) |
| `404` | Objet introuvable. Corps `{"detail": "..."}`                                      |
| `504` | Génération PDF trop longue                                                        |

### Valeurs de référence

**`datatype`** (`back/api/constants.py`) :

| Valeur                           | Donnée                                                            |
| -------------------------------- | ----------------------------------------------------------------- |
| `plantability`                   | Indice de plantabilité (tuiles de 5 m)                            |
| `vulnerability`                  | Vulnérabilité à la chaleur                                        |
| `lcz`                            | Zones climatiques locales                                         |
| `vegestrate`                     | Strates de végétation                                             |
| `cadastre`                       | Parcelles cadastrales                                             |
| `biosphere_functional_integrity` | Intégrité fonctionnelle de la biosphère                           |
| `plantability_vulnerability`     | Croisement plantabilité / vulnérabilité (uniquement `in-polygon`) |

**`geolevel`** : `tile`, `city`, `iris`, `lcz`, `cadastre`, `biosphere_functional_integrity`.

**Indice de plantabilité normalisé** : valeurs paires de `0` (non plantable) à `10` (très plantable). Les distributions sont des objets `{"<indice>": <nombre de tuiles>}`. Voir [Facteurs de plantabilité](../methodology/plantability.md).

**Vulnérabilité** : indices de `1` à `9`, jour et nuit. Voir [Atlas des vulnérabilités](../methodology/vulnerability.md).

---

## Référentiel territorial

### `GET /cities/`

Liste des communes de la Métropole avec leurs statistiques agrégées. Lyon est découpée en arrondissements (codes INSEE `69381` à `69389`), le code `69123` ne renvoie rien.

| Paramètre              | Type   | Description                                                      |
| ---------------------- | ------ | ---------------------------------------------------------------- |
| `code`                 | string | Code INSEE exact                                                 |
| `code__in`             | string | Liste de codes INSEE séparés par des virgules                    |
| `geometry__intersects` | string | Point `lng,lat` en EPSG:4326, renvoie la commune qui le contient |

```bash
curl "https://carte.iarbre.fr/api/v1/cities/?geometry__intersects=4.835,45.76"
```

```json
[
  {
    "id": 62,
    "code": "69382",
    "name": "Lyon 2e Arrondissement",
    "plantabilityCounts": {
      "0": 40557,
      "2": 47800,
      "4": 13340,
      "6": 17418,
      "8": 12166,
      "10": 2961
    },
    "averageNormalizedIndice": 2.83,
    "averageIndice": -3.63,
    "treesSurface": 209563.9,
    "bushesSurface": 66671.7,
    "grassSurface": 155050.1,
    "totalVegetationSurface": 431285.8
  }
]
```

Les surfaces de végétation sont en m².

### `GET /cities/{id}/`

Une commune par son identifiant interne (`id`), même format qu'un élément de la liste.

### `GET /iris/`

Liste des IRIS (découpage statistique INSEE infra-communal). Mêmes filtres que `/cities/` (`code`, `code__in`, `geometry__intersects`).

```json
[
  {
    "id": 465,
    "code": "693820202",
    "name": "Bellecour-a Gourjus",
    "city": 61,
    "plantabilityCounts": {
      "0": 2220,
      "2": 1627,
      "4": 283,
      "6": 104,
      "8": 95,
      "10": 5
    },
    "averageNormalizedIndice": 1.34,
    "averageIndice": -5.24
  }
]
```

`city` est l'`id` interne de la commune.

### `GET /iris/{id}/`

Un IRIS par son identifiant interne.

### `GET /boundaries/cities/`

Contours des communes en GeoJSON (`FeatureCollection`), propriétés `code` et `name`.

---

## Indicateurs

### `GET /dashboard/`

Tableau de bord agrégé pour la Métropole, une commune ou un IRIS.

| Paramètre   | Type   | Description                             |
| ----------- | ------ | --------------------------------------- |
| `city_code` | string | Code INSEE de la commune                |
| `iris_code` | string | Code IRIS (prioritaire sur `city_code`) |

Sans paramètre, la réponse couvre toute la Métropole. Un code inconnu renvoie `404`.

```json
{
  "city": { "id": 62, "code": "69382", "name": "Lyon 2e Arrondissement" },
  "areaKm2": 0.109,
  "plantability": {
    "averageNormalizedIndice": 1.3,
    "distribution": {
      "0": 2220,
      "2": 1627,
      "4": 283,
      "6": 104,
      "8": 95,
      "10": 5
    },
    "distributionByDivision": [],
    "metaFactors": {
      "Bâtiments": 96.9,
      "Espaces verts": 1.2,
      "Infrastructure de transport": 27.3
    }
  },
  "vulnerability": {
    "averageDay": 6.6,
    "averageNight": 6.8,
    "expoDay": 2.6,
    "expoNight": 2.5,
    "sensibilityDay": 2.4,
    "sensibilityNight": 2.4,
    "capafDay": 1.6,
    "capafNight": 1.9
  },
  "vegetation": {
    "totalM2": 2416.3,
    "treesSurfaceM2": 1558.8,
    "bushesSurfaceM2": 535.7,
    "grassSurfaceM2": 321.7
  },
  "lcz": {
    "averageBuildingSurfaceRate": 73.9,
    "averageBuildingHeight": 23.6,
    "impermeableSurfaceRate": 36.4,
    "permeableSoilRate": 1.3,
    "buildingRate": 36.8,
    "treeCoverRate": 23.4,
    "totalVegetationRate": 14.7,
    "waterRate": 10.9
  },
  "buildings": { "averageBuildingFootprintM2": 232.5 },
  "biosphere": { "averageIndice": 12.8, "distribution": { "6": 2, "7": 1 } }
}
```

| Bloc                                  | Contenu                                                                                                            |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `city`                                | Commune concernée, `null` pour la Métropole                                                                        |
| `plantability.distributionByDivision` | Détail par IRIS (scope commune) ou par commune (scope Métropole), vide pour un IRIS                                |
| `plantability.metaFactors`            | Part moyenne de chaque grande famille de facteurs d'occupation du sol                                              |
| `vulnerability`                       | Moyennes des indices de vulnérabilité, d'exposition (`expo`), de sensibilité et de capacité à faire face (`capaf`) |
| `vegetation`                          | Surfaces de strates arborée, arbustive et herbacée, en m²                                                          |
| `lcz`                                 | Moyennes des indicateurs morphologiques des zones climatiques locales, en % (hauteur en m)                         |
| `buildings`                           | Emprise au sol moyenne des bâtiments, en m²                                                                        |
| `biosphere`                           | Indice moyen et distribution de l'intégrité fonctionnelle de la biosphère                                          |

### `POST /dashboard/in-polygon/`

Même réponse que `GET /dashboard/`, calculée sur un polygone dessiné. `city` vaut `null` et `distributionByDivision` est vide.

Corps : une géométrie GeoJSON `Polygon` en EPSG:4326 (voir [Limites](#limites)).

```bash
curl -X POST "https://carte.iarbre.fr/api/v1/dashboard/in-polygon/" \
  -H "Content-Type: application/json" \
  -d '{"type":"Polygon","coordinates":[[[4.834,45.759],[4.836,45.759],[4.836,45.761],[4.834,45.761],[4.834,45.759]]]}'
```

### `POST /tiles/{datatype}/in-polygon/`

Scores moyens dans un polygone. `datatype` vaut `plantability`, `vulnerability` ou `plantability_vulnerability`.

Corps : une géométrie GeoJSON `Polygon` en EPSG:4326.

```json
{
  "datatype": "plantability",
  "count": 1453,
  "irisCodes": ["693820102", "693820103", "693820201", "693820202"],
  "cityCodes": ["69382"],
  "plantabilityNormalizedIndice": 1.3,
  "plantabilityIndice": 1.3,
  "distribution": { "0": 827, "2": 370, "4": 213, "6": 33, "8": 8, "10": 2 }
}
```

| `datatype`                   | Champs spécifiques                                                                           |
| ---------------------------- | -------------------------------------------------------------------------------------------- |
| `plantability`               | `plantabilityNormalizedIndice`, `plantabilityIndice`, `distribution`                         |
| `vulnerability`              | `vulnerabilityIndiceDay`, `vulnerabilityIndiceNight` (`irisCodes` et `cityCodes` sont vides) |
| `plantability_vulnerability` | Union des deux                                                                               |

Erreurs : `400` (datatype ou polygone invalide), `404` si aucune tuile n'intersecte le polygone.

### `GET /tiles/vegetation-height/value/`

Renvoie la hauteur de végétation (canopy height model) en un point.

| Paramètre | Type  | Description         |
| --------- | ----- | ------------------- |
| `lat`     | float | Latitude EPSG:4326  |
| `lng`     | float | Longitude EPSG:4326 |

Réponse : `{"height": 12}` en mètres, `{"height": null}` hors emprise ou sans végétation.

### `GET /biosphere/land-cover-at-point/`

Répartition de l'occupation du sol dans un rayon de 500 m autour d'un point.

| Paramètre | Type  | Description         |
| --------- | ----- | ------------------- |
| `lat`     | float | Latitude EPSG:4326  |
| `lng`     | float | Longitude EPSG:4326 |

```json
[
  {
    "landCover": "feuillu",
    "landCoverLabel": "Feuillu",
    "binary": true,
    "percentage": 6.7
  },
  {
    "landCover": "batiment",
    "landCoverLabel": "Bâtiment",
    "binary": false,
    "percentage": 36.2
  }
]
```

`binary` indique si la classe est favorable (`true`) ou non (`false`) à l'intégrité de la biosphère.

---

## Couches cartographiques

### `GET /tiles/{geolevel}/{datatype}/{z}/{x}/{y}.mvt`

Tuiles vectorielles Mapbox Vector Tile pré-générées (`application/x-protobuf`). `404` si la tuile n'existe pas.
Sert pour afficher sur une carte MapLibre ou autre mais sinon sans doute peu utile.

Le nom de la couche dans la tuile est `{geolevel}--{datatype}`.

| `geolevel` / `datatype`                                             | Propriétés des entités                                                          |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `tile` / `plantability`                                             | `id`, `indice` (indice normalisé)                                               |
| `tile` / `vegestrate`                                               | `id`, `indice` (strate), `surface`                                              |
| `lcz` / `lcz`                                                       | `id`, `indice`, `description`                                                   |
| `lcz` / `vulnerability`                                             | `id`, `indice_day`, `indice_night`, indices `expo_*`, `capaf_*`, `sensibilty_*` |
| `cadastre` / `cadastre`                                             | `id`, `parcel_id`, `city_code`, `section`, `numero`, `surface`                  |
| `biosphere_functional_integrity` / `biosphere_functional_integrity` | `id`, `indice`                                                                  |

### `GET /tiles/networks/{z}/{x}/{y}.mvt`

Tuiles vectorielles des réseaux souterrains (`application/x-protobuf`), générées à la volée à partir des emprises importées. Zooms 15 à 17 uniquement : `404` en dehors. Une tuile sans réseau renvoie une réponse vide.

Le nom de la couche dans la tuile est `networks--networks`. Chaque entité porte une propriété `network` : `gaz`, `enedis_bt` (réseau électrique souterrain basse tension) ou `rcu` (réseau de chaleur urbain).

### `GET /tiles/vegetation-height/{z}/{x}/{y}.png`

Tuiles raster PNG 256×256 de la hauteur de végétation, générées à la volée.

| Paramètre | Valeurs                                                                                                              |
| --------- | -------------------------------------------------------------------------------------------------------------------- |
| `kind`    | `class` (défaut) : pixels colorés par classe. `raw` : hauteur encodée en Terrarium (`R * 256 + G + B / 256 - 32768`) |

### `GET /tiles/pet/{z}/{x}/{y}.png`, `GET /tiles/shadow/{z}/{x}/{y}.png`

Tuiles raster PNG 256×256 horaires de température ressentie (PET, en °C) et d'ombrage, générées à la volée. Valeurs encodées en Terrarium (`R * 256 + G + B / 256 - 32768`).

| Paramètre | Valeurs                                                     |
| --------- | ----------------------------------------------------------- |
| `hour`    | Obligatoire, `0` à `23` : heure de la simulation            |
| `year`    | PET uniquement, obligatoire : `2020` ou `2090` (projection) |

`400` si un paramètre manque ou est invalide.

### `GET /qpv/`

Quartiers prioritaires de la politique de la ville en GeoJSON (`FeatureCollection`). Propriétés : `metadata`, `factor`.

### `GET /public-buildings/`

Bâtiments publics (IGN BD TOPO, écoles privées exclues, et crèches publiques de Grand Lyon) en GeoJSON (`FeatureCollection`), coordonnées arrondies à 6 décimales. Les emprises fictives de BD TOPO et les crèches sont des `Point`, les autres des `Polygon`/`MultiPolygon`. Données importées par `python manage.py import_public_buildings`.

| Propriété           | Description                                                                                                                                                                                                                                       |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`              | Nom (toponyme)                                                                                                                                                                                                                                    |
| `category`          | `enseignement`, `sante` (hôpitaux, établissements hospitaliers, maisons de retraite, résidences autonomie), `administratif` (mairies), `culture` (musées, écomusées, bibliothèques, archives), `petite_enfance` (crèches publiques de Grand Lyon) |
| `nature`            | Nature BD TOPO (ex. `Enseignement primaire`, `Collège`, `Mairie`)                                                                                                                                                                                 |
| `natureDetaillee`   | Nature détaillée (ex. `Ecole maternelle`)                                                                                                                                                                                                         |
| `studentCount`      | Nombre d'élèves (écoles, collèges, lycées publics)                                                                                                                                                                                                |
| `educationPriority` | `REP`, `REP+` ou `null`                                                                                                                                                                                                                           |
| `capacity`          | Nombre de places d'accueil (crèches)                                                                                                                                                                                                              |

---

## Téléchargement et flux SIG

### `GET /rasters/{raster_type}/`

Téléchargement des rasters GeoTIFF (`image/tiff`, en pièce jointe).

| `raster_type`          | Fichier                              |
| ---------------------- | ------------------------------------ |
| `plantability`         | Plantabilité (valeurs)               |
| `plantability_colors`  | Plantabilité (couleurs)              |
| `vegestrate`           | Strates de végétation                |
| `vegestrate_ndsm`      | Hauteur de végétation                |
| `vulnerability`        | Vulnérabilité (valeurs)              |
| `vulnerability_colors` | Vulnérabilité (couleurs)             |
| `lcz`                  | Zones climatiques locales (valeurs)  |
| `lcz_colors`           | Zones climatiques locales (couleurs) |

### `GET /wfs/`

Flux OGC WFS (`django-gisserver`) pour QGIS et autres clients SIG.

| Couche                                  | Champs                                                                                        |
| --------------------------------------- | --------------------------------------------------------------------------------------------- |
| `iarbre:plantability`                   | `geometry`, `plantability_indice`, `plantability_normalized_indice`, `city_code`, `city_name` |
| `iarbre:vegestrate`                     | `geometry`, `strate`, `surface`                                                               |
| `iarbre:biosphere_functional_integrity` | `geometry`, `indice`                                                                          |

Projections : EPSG:2154 (défaut), EPSG:3857 (`SRSNAME`). Requêtes standards (`GetCapabilities`, `DescribeFeatureType`, `GetFeature` avec `BBOX`, `FILTER`, `COUNT`, `STARTINDEX`), plus `REQUEST=GetTypes` qui renvoie la liste des couches en JSON et `CITY_CODE=<code INSEE>` qui filtre `iarbre:plantability` par commune (pour Lyon, code d'arrondissement 69381 à 69389, 69123 ne renvoie rien).

```bash
curl "https://carte.iarbre.fr/api/v1/wfs/?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=iarbre:plantability&BBOX=842000,6518000,843000,6519000&COUNT=100&OUTPUTFORMAT=geojson"
```

### `GET /wms/`

Flux OGC WMS 1.1.1 / 1.3.0 sur les GeoTIFF présents dans `media/rasters/WMS/`.

| `REQUEST`         | Réponse                                                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------------------------- |
| `GetCapabilities` | XML des capacités                                                                                             |
| `GetMap`          | Image PNG. Paramètres `LAYERS`, `BBOX`, `CRS` (1.3.0) ou `SRS` (1.1.1), `WIDTH`, `HEIGHT`, `FORMAT=image/png` |
| `GetLayers`       | Liste JSON `[{"name": "iarbre:lcz", "title": "lcz"}]`                                                         |

Ordre des axes du `BBOX` : en WMS 1.3.0 avec EPSG:4326, `min_lat,min_lon,max_lat,max_lon`. Dans les autres cas, `ouest,sud,est,nord`.

---

## Métadonnées

### `GET /metadata/`

Date de génération des données : `{"generationDate": "2026-10"}`.

---

## Routes internes

Montées sur `/api/app/`. Elles servent le frontend uniquement : pas de garantie de stabilité, pas d'en-têtes CORS.

### `GET /tiles/{datatype}/{id}/`

Détail d'un élément identifié par l'`id` présent dans les propriétés des tuiles MVT. Interne car cet `id` est une clé de base qui change à chaque import de données.

| `datatype`                       | Champs                                                                                                                              |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `plantability`                   | `id`, `plantabilityNormalizedIndice`, `plantabilityIndice`, `details` (part de chaque facteur sur la tuile), `geolevel`, `datatype` |
| `vulnerability`                  | `id`, indices `vulnerabilityIndex*`, `expoIndex*`, `capafIndex*`, `sensibiltyIndex*` (jour/nuit), `details`, géométries             |
| `lcz`                            | `id`, `lczIndex`, `lczDescription`, `details`, géométries                                                                           |
| `vegestrate`                     | `id`, `indice` (strate), `surface`, `geolevel`, `datatype`                                                                          |
| `biosphere_functional_integrity` | `id`, `indice`                                                                                                                      |

### `GET /orthophoto/{z}/{x}/{y}.png`

Proxy des orthophotos de la Métropole de Lyon en tuiles XYZ. Cache Django : 6 mois (non mis en cache par nginx). Interne : un tiers doit interroger directement le service de la Métropole. `404` si le service amont échoue.

### `POST /feedback/`

Envoie un retour utilisateur par e-mail à l'équipe.

Corps : `{"email": "optionnel@exemple.fr", "feedback": "texte"}`. Réponse `201` avec `email`, `feedback`, `created`.

### `POST /short-links/`

Crée (ou retrouve) un lien court vers un chemin de la carte. Limité à 10 requêtes/minute (partagé avec `feedback/`).

Corps : `{"path": "/plantability/14/45.76/4.83?layers=qpv"}`. Le chemin doit commencer par `/` (pas `//`) et faire au plus 2000 caractères.

Réponse : `{"code": "aB3dE_fG"}`, `201` si créé, `200` s'il existait.

### `GET /short-links/{code}/`

Réponse : `{"path": "/..."}`, `404` si le code est inconnu.

### `POST /dashboard/export-pdf/`

Génère le PDF du tableau de bord (`application/pdf`, pièce jointe `rapport.pdf`). Le corps est le scope d'export du frontend, stocké 5 minutes sous un jeton, puis rendu par un navigateur headless qui ouvre le frontend. `504` en cas de dépassement de délai.

### `GET /dashboard/export-scope/{token}/`

Usage interne au rendu PDF : renvoie le scope stocké, `404` après expiration. Réservé au serveur (permission `IsServer`, `back/api/permissions.py`) : seules les IP de `THROTTLE_EXEMPT_IPS`, celles du navigateur headless, y ont accès, les autres reçoivent `403`.

---

## Supervision

### `GET /api/health-check/`

Vérifie la connexion à la base. Réponse `"OK"`.

---
