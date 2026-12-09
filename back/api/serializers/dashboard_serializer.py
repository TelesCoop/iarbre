from rest_framework import serializers


class DashboardCitySerializer(serializers.Serializer):
    id = serializers.IntegerField()
    code = serializers.CharField()
    name = serializers.CharField()


class DashboardCityOptionSerializer(serializers.Serializer):
    code = serializers.CharField()
    name = serializers.CharField()


class DashboardPlantabilityDivisionSerializer(serializers.Serializer):
    code = serializers.CharField()
    name = serializers.CharField()
    averageNormalizedIndice = serializers.FloatField()
    distribution = serializers.DictField()


class DashboardPlantabilitySerializer(serializers.Serializer):
    averageNormalizedIndice = serializers.FloatField()
    distribution = serializers.DictField()
    distributionByDivision = DashboardPlantabilityDivisionSerializer(many=True)
    metaFactors = serializers.DictField(child=serializers.FloatField())


class DashboardVulnerabilitySerializer(serializers.Serializer):
    averageDay = serializers.FloatField()
    averageNight = serializers.FloatField()
    expoDay = serializers.FloatField()
    expoNight = serializers.FloatField()
    sensibilityDay = serializers.FloatField()
    sensibilityNight = serializers.FloatField()
    capafDay = serializers.FloatField()
    capafNight = serializers.FloatField()


class DashboardVegetationSerializer(serializers.Serializer):
    totalM2 = serializers.FloatField()
    treesSurfaceM2 = serializers.FloatField()
    bushesSurfaceM2 = serializers.FloatField()
    grassSurfaceM2 = serializers.FloatField()


class DashboardLczSerializer(serializers.Serializer):
    averageBuildingSurfaceRate = serializers.FloatField()
    averageBuildingHeight = serializers.FloatField()
    impermeableSurfaceRate = serializers.FloatField()
    permeableSoilRate = serializers.FloatField()
    buildingRate = serializers.FloatField()
    treeCoverRate = serializers.FloatField()
    totalVegetationRate = serializers.FloatField()
    waterRate = serializers.FloatField()


class DashboardBuildingsSerializer(serializers.Serializer):
    averageBuildingFootprintM2 = serializers.FloatField()


class DashboardBiosphereSerializer(serializers.Serializer):
    averageIndice = serializers.FloatField()
    distribution = serializers.DictField()


class DashboardSerializer(serializers.Serializer):
    city = DashboardCitySerializer(allow_null=True)
    cities = DashboardCityOptionSerializer(many=True)
    areaKm2 = serializers.FloatField()
    territoryBbox = serializers.ListField(
        child=serializers.FloatField(), min_length=4, max_length=4, allow_null=True
    )
    territoryOutline = serializers.JSONField(allow_null=True)
    plantability = DashboardPlantabilitySerializer()
    vulnerability = DashboardVulnerabilitySerializer()
    vegetation = DashboardVegetationSerializer()
    lcz = DashboardLczSerializer()
    buildings = DashboardBuildingsSerializer()
    biosphere = DashboardBiosphereSerializer()
