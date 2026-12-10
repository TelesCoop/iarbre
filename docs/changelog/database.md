# Historique des Sauvegardes de Base de Données

Ce document suit toutes les sauvegardes de base de données et les changements inclus dans chaque version.

---

## Sauvegardes

## 2026-12-04T10:14_postgres_backup.dump

**Changements :** :

- Tif de test de la plantabilité 2026 avec le poids de la fibre remis à -1

## 2026-11-27T16:03_postgres_backup.dump

**Changements :** :

- Dans `Data` les geoms de réseaux sont explosées à l'aide de `ST_SUBDIVIDE` pour avoir un nombre max de vertices
- Pareil pour les geoms des LCZ et de biodiversité (elles étaient avant explosées en suivant une grille de 100mx100m).
- Les MVTs correspondants pour LCZ et biodiversité ont été regénérées pour que le click ne casse pas la liaison avec l'ID en base.

## 2026-11-18T12:22_postgres_backup.dump

**Changements :** :

- Les .tif en couleurs sont maintenant transparents en dehors de la Métropole
- Le calcul de hauteur médiane n'avait pas été appliquée, seul le champ vide avait été crée et il est maintenant peuplé

## 2026-11-17T11:01_postgres_backup.dump

**Changements :** :

- En DB pour les polygone `Vegestrate` c'est maintenant bien la hauteur `median` et plus moyenne `mean` qui est utilisée pour la zone.
- Ajout dans `media/` du WIP sur la mise à jour du calque de plantabilité pour l'afficher sur une feature
- Ajout dans `media/` du WIP sur le 3-30-300 pour l'afficher sur une feature
- Ajout dans `media/rasters/WMS` de `plantability_colors.tif` (et de son `.ovr`) pour que le flux WMS serve le raster de plantabilité en couleur.

## 2026-10-26T16:08_postgres_backup.dump

**Changements :** :

- Allégements des MVTs par l'ajout d'un champ `count_score` qui fait le compte par bin, au lieu du champ JSON qui contenait tous les scores.
- Ajout d'une iamge preview pour les raster afin de charger plus vite sur le WFS
- Clean des rasters de PET et Ombre

## 2026-10-15T12:59_postgres_backup.dump

**Changements :** :

- Ajout d'un modèle `PublicBuilding` avec les géométries et emplacements d'établissements (école, collège, lycée) et de bâtiments publics
- Correction IRIS. A l'intérieur de Lyon certains IRIS du 5ème était rattachés au 2ème à cause d'un conflit sur la frontière

## 2026-10-15T12:59_postgres_backup.dump

**Changements :** :
La version précédente ne corrigeait pas bien les valeurs des méta facteurs dans le model `City`. Cette fois c'est bon.

## 2026-10-13T19:15_postgres_backup.dump

**Changements :** :

- Ajout dans les média des rasters `PET_index_2020.tif` et `Shadow.tif`, générés à l'aide de : https://github.com/TelesCoop/solweig-gpu
- Corrections des valeurs pour les méta facteurs dans le model `City` où il y avait des typos (plan d'eau vs plan eau par exemple).

## 2026-09-25T13:37_postgres_backup.dump

**Changements :** :

- Ajout dans les média des rasters `PET_index_2090.tif` et `SunExposure_2090.tif`, générés à l'aide de : https://github.com/TelesCoop/solweig-gpu

## 2026-09-21T09:43_postgres_backup.dump

**Changements :** :

- Corrections de migrations non appliquées

## 2026-09-15T06:35_postgres_backup.dump

**Changements :** :

- Ajout d'un champs `mean_height` dans Vegestrate et qui a été peuplé à l'aide du raster de Canopy Height Model.
- Ajout des rasters d'inventaire du végétal vegestrate 2015 et 2018. Le code pour vegestrate 2015 est la release : https://github.com/TelesCoop/vegestrate/releases/tag/v2.0-vegestrate-2015

## 2026-06-16T06:35_postgres_backup.dump

**Changements :** :

- Ré-ajout de tous les médias qui étaient manquants.

## 2026-06-15T14:08_postgres_backup.dump

**Changements :** :

- Ajout de la version vegestrate avec le post-processing V3 qui a été désigné comme données la plus pertinente lors des évaluations.

## 2026-05-25T19:12_postgres_backup.dump

**Changements :** :

- Ajout de tous les rasters correspondants aux calques afin de permettre le téléchargement direct et les streams WMS.
- Ajout d'une table pré-calculée des méta facteurs d'occupation des sols pour la plantabilité afin de les afficher en direct dans le dashboard.

## 2026-05-19T14:08_postgres_backup.dump

**Changements :** :
Les données DB TOPO étaient manquantes dans la DB. Elles sont rétablies.

## 2026-04-21T09:58_postgres_backup.dump

**Changements :** :

- Les rasters de végétations ont maintenant un tilling interne pour les servir plus vite.
- Ajout également d'un raster avec la hauteur de végétation. La hauteur provient d'une normalized DSM
  produite à l'aide du LIDAR 2023 de la métropole de Lyon et du code de vegestrate au moment du Commit [8ebbdf1](https://github.com/TelesCoop/vegestrate/commit/8ebbdf15b5c10a0343d9467edbe790faf8ed6f23).

## 2026-04-09T13:15_postgres_backup.dump

**Changements :** :

- Simplification des des MVTs de l'intégrité fonctionnel de la biosphère pour les niveaux de zooms éloignés. Nettoyage des `BiosphereFunctionalIntegrityLandCover` en base pour permettre de les suivre ensuite.
- Les QPVs avaient disparus de la DB suite à un changement sur data.grandlyon et sont rajoutés dans cette version.

### 2026-04-07T12:12_postgres_backup.dump

**Changements :**

- **Indice de biosphère fonctionnel** : Ajout des MVTs de l'intégrité fonctionnel de la biosphère ainsi que des données correspondantes dans la DB : `BiosphereFunctionalIntegrity`. Dans la DB se trouvent aussi les données d'occupation des sols : `BiosphereFunctionalIntegrityLandCover`.

### 2026-03-31T11:55_postgres_backup.dump

**Changements :**

- **Raster vegestrate** : Ajout dans `media/rasters/vegestrate` d'une collection de rasters de l'inventaire du végétal correspondant à différentes post-process.

```python
VEGESTRATE_FILES = {
    (2018, "02", False, None): "raw_fullmetropole_ir_02_2018.tif", # Résolution 0.2m
    (2018, "02", True, 3): "postprocessv3_fullmetropole_ir_02_2018.tif",
    (2023, "02", False, None): "raw_lyon_metropole_ir_02_2023.tif",
    (2023, "02", True, 1): "postprocessv1_fullmetropole_RGB_02_2023.tif",
    (2023, "02", True, 2): "postprocessv2_fullmetropole_ir_02_2023.tif",
    (2023, "02", True, 3): "postprocessv3_fullmetropole_ir_02_2023.tif",
}
```

### 2026-03-03T15:35_postgres_backup.dump

**Changements :**

- **Tuiles vegestrate** : Update des tuiles vegestrate pour utiliser la version 2 des données qui utilise le canal IR et un meilleur post-processing : https://github.com/TelesCoop/vegestrate/releases/tag/v2.0-metropole-lyon-ir-2023

### 2026-03-03T12:06_postgres_backup.dump

**Changements :**

- **Tuiles vegestrate** : Ajouts des tuiles vegestrates à la place du raster pour permettre l'interaction.

### 2026-02-11T19:03_postgres_backup.dump

**Changements :**

- **Tuiles de plantabilité** : L'indice croisé plantabilité et vulnérabilité à la chaleur est maintenant en dur dans les tuiles MVTs pour alléger l'affichage du front et permettre les fonctions de filtrage.

### 2026-02-11T07:47_postgres_backup.dump

**Changements :**

- **Inventaire stratifié du végétal** : Ajout dans les `media` du raster de l'inventaire du végétal stratifié pour la toute la métropole de Lyon mise à jour. Version du code utilisée : https://github.com/TelesCoop/vegestrate/releases/tag/v1.0-metropole-lyon-2023

### 2026-01-12T20:03_postgres_backup.dump (3.4 GiB)

**Changements :**

- **Inventaire stratifié du végétal** : Ajout dans les `media` du raster de l'inventaire du végétal stratifié pour la toute la métropole de Lyon.

### 2025-12-09T14:16_postgres_backup.dump

**Changements :**

- **Inventaire stratifié du végétal** : Ajout dans les `media` du raster de l'inventaire du végétal stratifié pour la ville de Villeurbanne.

### 2025-11-24T08:29_postgres_backup.dump

**Changements :**

- **Données Land Use** : Recalcule des facteurs qui étaient mal insérés dans les champs `details` et `meta_factors` du modèle `Tile`.

### 2025-10-29T08:19_postgres_backup.dump

**Changements :**

- **Données IPAVE** : Ajoute les données de IPAVE pour une expérimenation sur une branch.

### 2025-10-22T15:02_postgres_backup.dump

**Changements :**

- **Compte de plantabilité par échellon** : Corrige pour mettre le bon type.

### 2025-10-22T13:06_postgres_backup.dump

**Changements :**

- **Compte de plantabilité par échellon** : Ajout des plantabilités par `City` et `Iris`.
- **Plantabilité** : Les tuiles MVT et le modèle Tile incluent l'information de vulnérabilité à la chaleur sur la zone (croisement par projection au maillage de la plantabilité).

### 2025-10-17T13:06_postgres_backup.dump

**Changements :**

- **Fichier de Référence** - Base de données complète avec toutes les 30 migrations (0001-0030)
- **Modèles Principaux :** City, Data, Tile, TileFactor
- **Géométrie :** Support de double projection (SRID 2154 et 3857 pour la cartographie web)
- **Plantabilité :** Indices de plantabilité avec valeurs brutes et normalisées
- **Tuiles MVT :** Mapbox Vector Tiles pour un rendu cartographique efficace
- **Subdivisions Géographiques :** Modèle IRIS (zones statistiques françaises)
- **Relations :** Hiérarchie complète City-Tile-IRIS
- **Suivi des Villes :** Drapeaux booléens tiles_generated et tiles_computed
- **Zones Climatiques :** LCZ (Local Climate Zones) avec données de classification climatique
- **Évaluation de Vulnérabilité :** Indices de vulnérabilité jour/nuit (vulnérabilité, exposition, capaf, sensibilité)
- **Données Flexibles :** Champs JSON details sur les modèles Lcz, Tile et Vulnerability
- **Métadonnées :** JSONField meta_factors sur Tile pour métadonnées extensibles
- **Cadastre :** Registre parcellaire avec parcel_id et relations avec les villes
- **Points d'Intérêt :** Emplacements ponctuels liés aux villes
- **Types de Données :** MVTTile supporte lcz, plantability, vulnerability, cadastre
- **Niveaux Géographiques :** MVTTile supporte les niveaux tile, city, iris, lcz, cadastre
- **Clés Étrangères :** Tile vulnerability_idx avec comportement de cascade SET_NULL

---

## Modèle pour Nouvelles Sauvegardes

Copiez ce modèle lors de l'ajout d'une nouvelle sauvegarde :

````

### YYYY-MM-DDTHH:MM_postgres_backup.dump

## **Changements :**

-
- ***

```

**Remarque :** Les sauvegardes sont listées par ordre chronologique inversé (la plus récente en premier)
```
````
