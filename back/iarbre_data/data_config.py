from pathlib import Path

# Plantability factor.
# The higher, the more plantable it is
# For example, it's easier to plant a tree on wasteland
# than at an airport
FACTORS = {
    "Souches ou emplacements libres": 3,
    "Arbres": 1,
    "Aerodrome": -5,
    "Parkings": -2,
    "Entrée parking": -5,
    "Signalisation tricolore et lumineuse matériel": -2,
    "Station velov": -1,
    "Arrêts transport en commun": -2,
    "Proximité façade": -2,
    "Bâtiments": -5,
    "Friches": 2,
    "Assainissement": -1,
    "Parcs et jardins publics": 2,
    "Giratoires": 2,
    "Espaces jeux et pietonnier": 1,
    "Friche naturelle": 3,
    "Réseau Fibre": 2,
    "Marchés forains": 1,
    "Pistes cyclable": -1,
    "Plan eau": -5,  # -3
    "Ponts": -5,
    "Réseau de chaleur urbain": -3,
    "Voies ferrées": -5,  # -2
    "Strate arborée": 1,
    "Strate basse et pelouse": 3,
    "Espaces agricoles": 1,
    "Forêts": 1,
    "Espaces artificialisés": -2,
    "Tracé de métro": -2,
    "Tracé de tramway": -2,
    "Tracé de bus": -1,
    "Rsx gaz": -3,
    "Rsx souterrains ERDF": -1,
    "Rsx aériens ERDF": -2,
    "PMR": -4,
    "Auto-partage": -2,
    "QPV": 0,
}

NETWORKS = {
    "gaz": "Rsx gaz",
    "enedis_bt": "Rsx souterrains ERDF",
    "rcu": "Réseau de chaleur urbain",
}
NETWORK_KEY_BY_FACTOR = {factor: key for key, factor in NETWORKS.items()}

META_FACTORS_MAPPING = {
    "Réseaux et infrastructures": [
        "Assainissement",
        "Réseau Fibre",
        "Réseau de chaleur urbain",
        "Rsx gaz",
        "Rsx souterrains ERDF",
        "Rsx aériens ERDF",
    ],
    "Infrastructure de transport": [
        "Aerodrome",
        "Parkings",
        "Entrée parking",
        "Signalisation tricolore et lumineuse matériel",
        "Station velov",
        "Arrêts transport en commun",
        "Pistes cyclable",
        "Ponts",
        "Voies ferrées",
        "Tracé de métro",
        "Tracé de tramway",
        "Tracé de bus",
        "PMR",
        "Auto-partage",
    ],
    "Bâtiments": ["Proximité façade", "Bâtiments"],
    "Espaces verts": [
        "Souches ou emplacements libres",
        "Arbres",
        "Parcs et jardins publics",
        "Friche naturelle",
        "Strate arborée",
        "Strate basse et pelouse",
        "Espaces agricoles",
        "Forêts",
    ],
    "Aménagements urbains": [
        "Giratoires",
        "Espaces jeux et pietonnier",
        "Friches",
        "Marchés forains",
    ],
    "Plan d'eau": ["Plan eau"],
    "Espaces artificialisés": ["Espaces artificialisés"],
}


UPDATES = [
    {
        "name": "Réseau Fibre",
        "file": "voirie.gpkg",
        "layer_name": "pub_app_patrimoinevoirie.liengeniecivil",
        "actions": [
            {"buffer_size": 2, "union": True},
        ],
        "factors": ["Fibre"],
        "output_type": "POINT",
    },
]

DATA_FILES = [
    {
        "name": "Parkings surfacique",
        "file": "parkingsurfacique.geojson",
        "scripts": None,
        "factors": ["Parkings"],
        "output_type": "POLYGON",
    },
    {
        "name": "SLT",
        "file": "voirie.gpkg",
        "scripts": ["slt.py"],
        "layer_name": "pub_patrimoinevoirie.sltmateriel",
        "actions": [
            {"buffer_size": 2, "union": True},
        ],
        "factors": ["Signalisation tricolore et lumineuse matériel"],
        "output_type": "POINT",
    },
    {
        "name": "Assainissement",
        "file": "assainissement.geojson",
        "scripts": ["assainissement.py"],
        "actions": [{"buffer_size": 1, "explode": True, "union": True}],
        "factors": ["Assainissement"],
        "output_type": "MULTILINESTRING",
    },
    {
        "name": "Espaces publics",
        "file": "espacepublic2025.geojson",
        "actions": [
            {
                "filter": {
                    "name": "typeespacepublic",
                    "value": "Parc / jardin public / square",
                }
            },
            {
                "filter": {
                    "name": "typeespacepublic",
                    "value": "Giratoire",
                }
            },
            {
                "filters": [
                    {
                        "name": "typeespacepublic",
                        "value": "Aire de jeux",
                    },
                    {
                        "name": "typeespacepublic",
                        "value": "Espace piétonnier",
                    },
                ]
            },
            {
                "filter": {
                    "name": "typeespacepublic",
                    "value": "Délaissé / Ilot végétalisé",
                }
            },
        ],
        "scripts": ["parc.py", "giratoire.py", "jeux.py" "friche_nat.py"],
        "factors": [
            "Parcs et jardins publics",
            "Giratoires",
            "Espaces jeux et pietonnier",
            "Friche naturelle",
        ],
        "output_type": "POLYGON",
    },
    {
        "name": "EVA 2015",
        "file": "new_all_eva.shp",
        "actions": [
            {
                "filter": {"name": "gl_2015", "value": 11},
                "explode": True,
                "simplify": 3,
            },
            {
                "filters": [
                    {"name": "gl_2015", "value": value}
                    for value in [12, 13, 14, 16, 17, 361, 362]
                ],
                "explode": True,
                "simplify": 3,
            },
            {
                "filters": [
                    {"name": "gl_2015", "value": value}
                    for value in [
                        211,
                        212,
                        213,
                        214,
                        215,
                        221,
                        222,
                        223,
                        224,
                        225,
                        231,
                        241,
                    ]
                ],
                "explode": True,
                "simplify": 3,
            },
            {
                "filters": [
                    {"name": "gl_2015", "value": value}
                    for value in [
                        311,
                        312,
                        322,
                        331,
                        341,
                        342,
                        351,
                        371,
                        372,
                        374,
                        411,
                        412,
                    ]
                ],
                "explode": True,
                "simplify": 3,
            },
            {
                "filter": {"name": "gl_2015", "value": 15},
                "explode": True,
                "simplify": 3,
            },
        ],
        "scripts": [
            "strate_arboree.py",
            "strate_basse.py",
            "agricole.py",
            "foret.py",
            "arti.py",
        ],
        "factors": [
            "Strate arborée",
            "Strate basse et pelouse",
            "Espaces agricoles",
            "Forêts",
            "Espaces artificialisés",
        ],
        "output_type": "POLYGON",
    },
    {
        "name": "Place PMR",
        "file": "voirie.gpkg",
        "layer_name": "pub_patrimoinevoirie.emplacementpmr",
        "actions": [{"buffer_size": 3}],
        "factors": ["PMR"],
        "output_type": "POLYGON",
    },
    {
        "name": "Auto-partage",
        "file": "voirie.gpkg",
        "layer_name": "pub_patrimoinevoirie.stationautopartage",
        "actions": [{"buffer_size": 3}],
        "factors": ["Auto-partage"],
        "output_type": "POLYGON",
    },
]
URL_FILES = [
    {
        "name": "Entrée parking",
        "url": "https://data.grandlyon.com/geoserver/lyon-parc-auto/ows?SERVICE=WFS&VERSION=2.0.0&request=GetFeature&typename=lyon-parc-auto:lpa_mobilite.entree_parking&outputFormat=GML3&SRSNAME=EPSG:2154&startIndex=0",
        "actions": [{"buffer_size": 5}],
        "scripts": [],
        "factors": ["Entrée parking"],
        "output_type": "POINT",
    },
    {
        "name": "Réseaux gaz",
        "url": "https://opendata.agenceore.fr/data-fair/api/v1/datasets/infrastructures-reseau-gaz/lines",
        "actions": [{"buffer_size": 2, "union": True, "subdivide": 256}],
        "scripts": ["gaz.py"],
        "factors": ["Rsx gaz"],
        "output_type": "LINESTRING",
    },
    {
        "name": "Réseaux souterrains Enedis",
        "url": "https://opendata.agenceore.fr/data-fair/api/v1/datasets/reseau-souterrain-basse-tension-bt/lines",
        "actions": [{"buffer_size": 2, "union": True, "subdivide": 256}],
        "scripts": ["souterrain_enedis.py"],
        "factors": ["Rsx souterrains ERDF"],
        "output_type": "LINESTRING",
    },
    {
        "name": "Réseaux aériens Enedis",
        "url": "https://opendata.agenceore.fr/data-fair/api/v1/datasets/reseau-aerien-basse-tension-bt/lines",
        "actions": [{"buffer_size": 1, "union": True}],
        "scripts": ["aerien_enedis.py"],
        "factors": ["Rsx aériens ERDF"],
        "output_type": "LINESTRING",
    },
    {
        "name": "Quartiers prioritaires de la ville",
        "url": "https://data.grandlyon.com/geoserver/metropole-de-lyon/ows?SERVICE=WFS&VERSION=2.0.0&request=GetFeature&typename=metropole-de-lyon:ter_territoire.quartier_prioritaire_2024_2030&outputFormat=GML3&SRSNAME=EPSG:2154&startIndex=0&sortby=gid",
        "scripts": [""],
        "layer_name": "ter_territoire.quartier_prioritaire_2024_2030",
        "factors": ["QPV"],
        "output_type": "LINESTRING",
    },
    {
        "name": "Réseau Fibre",
        "url": "https://data.grandlyon.com/geoserver/metropole-de-lyon/ows"
        "?SERVICE=WFS&VERSION=2.0.0&request=GetFeature&"
        "typename=metropole-de-lyon:tel_telecom.telfibreripthd_1&"
        "outputFormat=GML3&SRSNAME=EPSG:2154&startIndex=0&sortBy=gid",
        "scripts": ["fibre.py"],
        "layer_name": "tel_telecom.telfibreripthd_1",
        "actions": [{"buffer_size": 2, "union": True}],
        "factors": ["Réseau Fibre"],
        "output_type": "LINESTRING",
    },
    {
        "name": "Plan eau",
        "url": "https://data.grandlyon.com/geoserver/metropole-de-lyon/ows"
        "?SERVICE=WFS&VERSION=2.0.0&request=GetFeature&"
        "typename=metropole-de-lyon:fpc_fond_plan_communaut.fpcplandeau&"
        "outputFormat=GML3&SRSNAME=EPSG:2154&startIndex=0&sortBy=gid",
        "actions": [{"explode": True, "buffer_size": 0.1, "union": True}],
        "scripts": ["plan_eau.py"],
        "layer_name": "fpc_fond_plan_communaut.fpcplandeau",
        "factors": ["Plan eau"],
        "output_type": "POLYGON",
    },
    {
        "name": "Ponts",
        "url": "https://data.grandlyon.com/geoserver/metropole-de-lyon/"
        "ows?SERVICE=WFS&VERSION=2.0.0&request=GetFeature&"
        "typename=metropole-de-lyon:fpc_fond_plan_communaut.fpcpont&"
        "outputFormat=GML3&SRSNAME=EPSG:2154&startIndex=0&sortBy=gid",
        "actions": [{"buffer_size": 2}],
        "scripts": ["pont.py"],
        "layer_name": "fpc_fond_plan_communaut.fpcpont",
        "factors": ["Ponts"],
        "output_type": "POLYGON",
    },
    {
        "name": "Arbres alignements Métropole",
        "url": "https://data.grandlyon.com/geoserver/metropole-de-lyon/"
        "ows?SERVICE=WFS&VERSION=2.0.0&request=GetFeature&"
        "typename=metropole-de-lyon:"
        "abr_arbres_alignement.abrarbre&outputFormat=GML3&"
        "SRSNAME=EPSG:2154&startIndex=0&sortBy=gid",
        "layer_name": "abr_arbres_alignement.abrarbre",
        "scripts": ["arbre_souche.py", "arbre.py"],
        "actions": [
            {
                "filters": [
                    {
                        "name": "genre",
                        "value": "Emplacement libre",
                    },
                    {
                        "name": "genre",
                        "value": "Souche",
                    },
                ],
                "buffer_size": 1,
            },
            {
                "exclude": {"name": "genre", "value": ["Emplacement libre", "Souche"]},
                "buffer": {"distance_column": "circonference_cm"},
                "union": True,
            },
        ],
        "factors": ["Souches ou emplacements libres", "Arbres"],
        "output_type": "POINT",
    },
    {
        "name": "Marchés forains",
        "url": "https://download.data.grandlyon.com/wfs/grandlyon",
        "layer_name": "gin_nettoiement.ginmarche",
        "scripts": [],
        "factors": ["Marchés forains"],
        "output_type": "POLYGON",
    },
    {
        "name": "Voies ferrées",
        "url": "https://download.data.grandlyon.com/wfs/grandlyon",
        "layer_name": "fpc_fond_plan_communaut.fpcvoieferree",
        "actions": [{"buffer_size": 1, "union": True}],
        "scripts": ["voie_ferree.py"],
        "factors": ["Voies ferrées"],
        "output_type": "LINESTRING",
    },
    {
        "name": "Velov",
        "url": "https://data.grandlyon.com/geoserver/metropole-de-lyon/"
        "ows?SERVICE=WFS&VERSION=2.0.0&request=GetFeature&"
        "typename=metropole-de-lyon:"
        "pvo_patrimoine_voirie.pvostationvelov&"
        "outputFormat=GML3&SRSNAME=EPSG:2154"
        "&startIndex=0&sortBy=gid",
        "layer_name": "pvo_patrimoine_voirie.pvostationvelov",
        "scripts": ["velov.py"],
        "actions": [
            {"buffer_size": 6, "union": True},
        ],
        "factors": ["Station velov"],
        "output_type": "POINT",
    },
    {
        "name": "Aerodrome",
        "url": "https://data.grandlyon.com/geoserver/metropole-de-lyon/"
        "ows?SERVICE=WFS&VERSION=2.0.0&request=GetFeature&"
        "typename=metropole-de-lyon:adr_voie_lieu.adraerodrome&"
        "outputFormat=GML3&"
        "SRSNAME=EPSG:2154&startIndex=0&sortBy=gid",
        "layer_name": "adr_voie_lieu.adraerodrome",
        "scripts": [""],
        "actions": [{}],
        "factors": ["Aerodrome"],
        "output_type": "POLYGON",
    },
    {
        "name": "Arrêts transport en",
        "url": "https://data.grandlyon.com/geoserver/sytral/"
        "ows?SERVICE=WFS&VERSION=2.0.0&request=GetFeature"
        "&typename=sytral:tcl_sytral.tclarret&outputFormat=GML3"
        "&SRSNAME=EPSG:2154&startIndex=0&sortBy=gid",
        "layer_name": "tcl_sytral.tclarret",
        "scripts": ["transport.py"],
        "actions": [
            {"buffer_size": 2.5, "union": True},
        ],
        "factors": ["Arrêts transport en commun"],
        "output_type": "POINT",
    },
    {
        "name": "Pistes cyclables",
        "url": "https://data.grandlyon.com/geoserver/metropole-de-lyon/"
        "ows?SERVICE=WFS&VERSION=2.0.0&request=GetFeature&"
        "typename=metropole-de-lyon:"
        "pvo_patrimoine_voirie.pvoamenagementcyclable&"
        "outputFormat=GML3&SRSNAME=EPSG:2154&"
        "startIndex=0&sortBy=gid",
        "layer_name": "pvo_patrimoine_voirie.pvoamenagementcyclable",
        "actions": [{"buffer_size": 2, "union": True}],
        "scripts": ["piste_cyclable.py"],
        "factors": ["Pistes cyclable"],
        "output_type": "LINESTRING",
    },
    {
        "name": "Tracé de métro",
        "url": "https://data.grandlyon.com/geoserver/sytral/"
        "ows?SERVICE=WFS&VERSION=2.0.0&request=GetFeature&"
        "typename=sytral:tcl_sytral.tcllignemf_2_0_0&"
        "outputFormat=GML3&"
        "SRSNAME=EPSG:2154&startIndex=0&sortBy=gid",
        "layer_name": "tcl_sytral.tcllignemf_2_0_0",
        "actions": [{"buffer_size": 25, "union": True}],
        "scripts": ["metro_funiculaire.py"],
        "factors": ["Tracé de métro"],
        "output_type": "LINESTRING",
    },
    {
        "name": "Tracé de tramway",
        "url": "https://data.grandlyon.com/geoserver/sytral/"
        "ows?SERVICE=WFS&VERSION=2.0.0&request=GetFeature&"
        "typename=sytral:tcl_sytral.tcllignetram_2_0_0&"
        "outputFormat=GML3&"
        "SRSNAME=EPSG:2154&startIndex=0&sortBy=gid",
        "layer_name": "tcl_sytral.tcllignetram_2_0_0",
        "actions": [{"buffer_size": 3.5, "union": True}],
        "scripts": ["tram.py"],
        "factors": ["Tracé de tramway"],
        "output_type": "LINESTRING",
    },
    {
        "name": "Tracé de bus",
        "url": "https://data.grandlyon.com/geoserver/sytral/"
        "ows?SERVICE=WFS&VERSION=2.0.0&request=GetFeature&"
        "typename=sytral:tcl_sytral.tcllignebus_2_0_0&"
        "outputFormat=GML3&SRSNAME=EPSG:2154&"
        "startIndex=0&sortBy=gid",
        "layer_name": "tcl_sytral.tcllignebus_2_0_0",
        "actions": [{"buffer_size": 1.5, "union": True}],
        "scripts": ["bus.py"],
        "factors": ["Tracé de bus"],
        "output_type": "LINESTRING",
    },
    {
        "name": "Réseau chaleur urbain",
        "url": "https://data.grandlyon.com/geoserver/metropole-de-lyon/"
        "ows?SERVICE=WFS&VERSION=2.0.0&request=GetFeature&"
        "typename=metropole-de-lyon:nrj_energie.rcu_canalisation&"
        "outputFormat=GML3&SRSNAME=EPSG:2154&startIndex=0&sortBy=gid",
        "layer_name": "nrj_energie.rcu_canalisation",
        "actions": [{"buffer_size": 2, "union": True, "subdivide": 256}],
        "scripts": ["rsx_chaleur.py"],
        "factors": ["Réseau de chaleur urbain"],
        "output_type": "LINESTRING",
    },
    {
        "name": "Friches",
        "url": "https://apidf-preprod.cerema.fr/cartofriches/geofriches/",
        "layer_name": "",
        "scripts": None,
        "factors": ["Friches"],
        "output_type": "POLYGON",
    },
    {
        "name": "Bâtiments",
        "url": "https://data.geopf.fr/wfs/ows",
        "layer_name": "",
        "scripts": ["batiment.py", "facade.py"],
        "actions": [
            {},
            {"buffer_size": 2, "union": True},
        ],
        "factors": ["Bâtiments", "Proximité façade"],
        "output_type": "POLYGON",
    },
    {
        "name": "Local Climate Zone",
        "url": "https://www.data.gouv.fr/fr/datasets/r/e0c0f5e4-c8bb-4d33-aec9-ba16b5736102",
        "output_type": "POLYGON",
        "factors": "",
    },
]

LCZ = {
    "1": "Ensemble compact de tours",
    "2": "Ensemble compact d'immeubles",
    "3": "Ensemble compact de maisons",
    "4": "Ensemble de tours espacées",
    "5": "Ensemble d'immeubles espacés",
    "6": "Ensemble de maisons espacées",
    "8": "Bâtiments bas de grande emprise",
    "9": "Implantation diffuse de maisons",
    "A": "Espace densément arboré",
    "B": "Espace arboré clairsemé",
    "C": "Espace végétalisé hétérogène",
    "D": "Végétation basse",
    "E": "Sol imperméable naturel ou artificiel",
    "F": "Sol nu perméable",
    "G": "Surface en eau",
}

PUBLIC_BUILDINGS = {
    "bdtopo_url": "https://data.geopf.fr/wfs/ows",
    "bdtopo_typename": "BDTOPO_V3:zone_d_activite_ou_d_interet",
    "bdtopo_columns": [
        "cleabs",
        "categorie",
        "nature",
        "nature_detaillee",
        "toponyme",
        "fictif",
        "etat_de_l_objet",
        "identifiants_sources",
        "insee_commune",
    ],
    "grandlyon_url": "https://data.grandlyon.com/geoserver/metropole-de-lyon/ows",
    "grandlyon_edu_layers": [
        "metropole-de-lyon:edu_education.ecole",
        "metropole-de-lyon:edu_education.college",
        "metropole-de-lyon:edu_education.lycee",
    ],
    "grandlyon_creche_layer": "metropole-de-lyon:car_care.carcreche_latest",
    "creche_public_managers": ["Collectivité Locale"],
    "categories": {
        "Science et enseignement": "enseignement",
        "Santé": "sante",
        "Administratif ou militaire": "administratif",
        "Culture et loisirs": "culture",
        "Petite enfance": "petite_enfance",
    },
    "dropped_nature_details": ["Crèche"],
    "kept_natures": {
        "Santé": {
            "Hôpital": None,
            "Etablissement hospitalier": None,
            "Maison de retraite": None,
            "Résidence autonomie": None,
        },
        "Administratif ou militaire": {"Mairie": None},
        "Culture et loisirs": {
            "Musée": None,
            "Ecomusée": None,
            "Centre de documentation": [
                "Bibliothèque",
                "Médiathèque",
                "Archives départementales",
            ],
        },
    },
    "state_in_service": "En service",
    "nested_footprint_ratio": 0.99,
}

CULTURE_PLACES = {
    "listing": Path(__file__).resolve().parents[1]
    / "2027.01.07_listing_adaptation_final.xlsx",
    "csv": Path(__file__).resolve().parent / "data" / "culture_places.csv",
    "geojson": Path(__file__).resolve().parent / "data" / "culture_places.geojson",
    "ign_geocoder_url": "https://data.geopf.fr/geocodage/search",
    "geocoder_url": "https://photon.komoot.io/api/",
    "station_typename": "BDTOPO_V3:equipement_de_transport",
    "geocoder_bbox": "4.65,45.55,5.15,45.95",
    # shortcut: Photon publishes no rate limit, 1 req/s borrowed from the Nominatim usage policy.
    "geocoder_delay_s": 1,
    # shortcut: placeholder distance, not measured; address points sit on the street side of the footprint.
    "snap_distance_m": 20,
    # Buffer around the footprint for the dashboard zone, requested by the showcase owner.
    "dashboard_buffer_m": 100,
    "corrections": [
        {
            "structure": "Airt de famille",
            "contains": "Perrache",
            "values": {
                "lieu": "Centre d'échanges de Perrache (niveau 4)",
                "adresse": "Gare de Lyon-Perrache 69002 Lyon",
                "emprise": "gare",
            },
        },
        {
            "structure": "Archives municipales de Lyon",
            "contains": "Occupation",
            "values": {"lieu": "Archives municipales"},
        },
        {
            "structure": "Arty Farty (Nuits Sonores)",
            "contains": "Hotel 71",
            "values": {"lieu": "Hotel 71"},
        },
        {
            "structure": "Arty Farty (Nuits Sonores)",
            "contains": "Le Sucre",
            "values": {
                "structure": "Arty Farty (Nuits Sonores) / Le Sucre",
                "lieu": "Le Sucre (rooftop, club)",
            },
        },
        {
            "structure": "Arty Farty (Nuits Sonores)",
            "contains": "Les Grandes Locos",
            "values": {
                "lieu": "Les Grandes Locos (festival)",
                "adresse": "25 ter quai Pierre Semard 69350 La Mulatière",
                "emprise": "zone",
            },
        },
        {
            "structure": "Bibliothèque Municipale de Lyon",
            "contains": "BML",
            "values": {"lieu": "Bibliothèque de la Part-Dieu"},
        },
        {
            "structure": "Cie Arrangement Provisoire",
            "contains": "Bureaux administratifs",
            "values": {"lieu": "Bureaux et stockage (Grandes Locos)"},
        },
        {
            "structure": "Conservatoire Musique & Danse de Sainte Foy les Lyon",
            "contains": "92 chemin des fonts",
            "values": {
                "lieu": "Site du Vallon",
                "adresse": "92 chemin des Fonts 69110 Sainte-Foy-lès-Lyon",
                "emprise": "batiment",
            },
        },
        {
            "structure": "Conservatoire Musique & Danse de Sainte Foy les Lyon",
            "contains": "24 rue de Chavril",
            "values": {
                "lieu": "Site Schuman",
                "adresse": "24 rue de Chavril 69110 Sainte-Foy-lès-Lyon",
                "emprise": "batiment",
            },
        },
        {
            "structure": "Conservatoire Musique & Danse de Sainte Foy les Lyon",
            "contains": "20 rue Chatelain",
            "values": {
                "lieu": "Espace culturel Jean Salles",
                "adresse": "20 rue Châtelain 69110 Sainte-Foy-lès-Lyon",
                "emprise": "batiment",
            },
        },
        {
            "structure": "Conservatoire Musique & Danse de Sainte Foy les Lyon",
            "contains": "25 rue Ste Barbe",
            "values": {
                "lieu": "L'Ellipse",
                "adresse": "25 rue Sainte-Barbe 69110 Sainte-Foy-lès-Lyon",
                "emprise": "batiment",
            },
        },
        {
            "structure": "Festival Fêtes Escales",
            "contains": "Parc Louis Dupic",
            "values": {
                "lieu": "Parc Louis Dupic (festival)",
                "adresse": "Parc Louis Dupic 69200 Vénissieux",
                "emprise": "zone",
            },
        },
        {
            "structure": "Festival Fêtes Escales",
            "contains": "hôtel de ville",
            "values": {"lieu": "Hôtel de ville (bureaux)"},
        },
        {
            "structure": "Festival Fêtes Escales",
            "contains": "réserve festival",
            "values": {"lieu": "Réserve du festival"},
        },
        {
            "structure": "La Mouche - Théâtre et Cinéma",
            "contains": "Place des basses barolles",
            "values": {
                "lieu": "Place des Basses Barolles (Les Météores)",
                "adresse": "Place des Basses Barolles 69230 Saint-Genis-Laval",
                "emprise": "zone",
            },
        },
        {
            "structure": "La Mouche - Théâtre et Cinéma",
            "contains": "69 rue des Collonges",
            "values": {
                "lieu": "Rue des Collonges (Les Météores)",
                "adresse": "69 rue des Collonges 69230 Saint-Genis-Laval",
                "emprise": "batiment",
            },
        },
        {
            "structure": "La Mouche - Théâtre et Cinéma",
            "contains": "Parc de Beauregard",
            "values": {
                "lieu": "Parc de Beauregard (Les Météores)",
                "adresse": "Parc de Beauregard 69230 Saint-Genis-Laval",
                "emprise": "zone",
            },
        },
        {
            "structure": "Le Karavan Théâtre",
            "contains": "50 rue de la République",
            "values": {
                "structure": "Le Karavan Théâtre / Atelier municipal de couture de Chassieu"
            },
        },
        {
            "structure": "Le Nid de Poule",
            "contains": "Amphithéâtre",
            "values": {
                "lieu": "Amphithéâtre des Trois Gaules (festival)",
                "adresse": "Amphithéâtre des Trois Gaules 69001 Lyon",
                "emprise": "zone",
            },
        },
        {
            "structure": "Les Subsistances",
            "contains": "fourragère",
            "values": {"lieu": "La Fourragère (stockage)"},
        },
        {
            "structure": "Médiathèque Jacques Brel",
            "contains": "Médiathèque jacques Brel",
            "values": {
                "lieu": "Médiathèque Jacques Brel",
                "adresse": "Médiathèque Jacques Brel 69250 Neuville-sur-Saône",
                "emprise": "batiment",
            },
        },
        {
            "structure": "Médiathèque Jacques Brel",
            "contains": "Parc Ombreval",
            "values": {
                "lieu": "Parc d'Ombreval",
                "adresse": "Parc d'Ombreval 69250 Neuville-sur-Saône",
                "emprise": "zone",
            },
        },
        {
            "structure": "Médiathèque Jacques Brel",
            "contains": "Espace Jean Vilar",
            "values": {
                "lieu": "Espace Jean Vilar",
                "adresse": "Espace Jean Vilar 69250 Neuville-sur-Saône",
                "emprise": "batiment",
            },
        },
        {
            "structure": "MJC Monplaisir",
            "contains": "le Karbone",
            "values": {"lieu": "MJC et salle Le Karbone"},
        },
        {
            "structure": "Musée d’art contemporain de Lyon",
            "contains": "81 quai Charles de Gaulle",
            "values": {"lieu": "Musée d'art contemporain"},
        },
        {
            "structure": "Pôle des musées d'histoires et sociétés - Gadagne/Musée Malartre",
            "contains": "Gadagne",
            "values": {
                "lieu": "Gadagne (musée d'histoire de Lyon et musée des arts de la marionnette)"
            },
        },
        {
            "structure": "Théâtre de la Renaissance",
            "contains": "7 rue Orsel",
            "values": {"lieu": "Théâtre de la Renaissance"},
        },
        {
            "structure": "Théâtre de la Renaissance",
            "contains": "Bac à Traille",
            "values": {
                "lieu": "Bac à Traille",
                "adresse": "Place de la Convention 69600 Oullins-Pierre-Bénite",
                "emprise": "batiment",
            },
        },
    ],
}
