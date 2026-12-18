<script lang="ts" setup>
import { computed, onMounted, ref } from "vue"
import { useMapStore } from "@/stores/map"
import type { PublicBuildingProperties } from "@/services/publicBuildingService"
import { textMatcher } from "@/utils/format"

type CulturePlace = GeoJSON.Feature<GeoJSON.Geometry, PublicBuildingProperties>

const emit = defineEmits<{ select: [place: CulturePlace] }>()

const mapStore = useMapStore()
const places = ref<CulturePlace[] | null>(null)
const query = ref("")

const matchesQuery = computed(() => textMatcher(query.value))

const sortedPlaces = computed(() =>
  (places.value ?? [])
    .filter(({ properties: { name } }) => matchesQuery.value(name ?? ""))
    .sort((a, b) => (a.properties.name ?? "").localeCompare(b.properties.name ?? "", "fr"))
)

onMounted(async () => {
  places.value = (await mapStore.fetchPublicBuildings())?.features ?? []
})
</script>

<template>
  <section class="flex flex-col min-h-0" data-cy="culture-places-list">
    <h2 class="text-sm font-medium font-sans text-gray-800 py-3">
      Lieux culturels
      <span v-if="places" class="text-gray-500 font-normal">
        ({{ query ? `${sortedPlaces.length}/${places.length}` : places.length }})
      </span>
    </h2>
    <input
      v-model="query"
      aria-label="Rechercher un lieu par nom (expression régulière acceptée)"
      autocomplete="off"
      class="w-full mb-2 px-3 py-2 text-xs font-sans font-medium text-gray-700 bg-white border border-gray-200 rounded-lg outline-none focus:border-primary-400"
      data-cy="culture-places-search"
      placeholder="Rechercher un lieu"
      type="search"
    />
    <p v-if="!places" class="text-xs font-sans text-gray-500">Chargement…</p>
    <p v-else-if="sortedPlaces.length === 0" class="text-xs font-sans text-gray-500">
      Aucun lieu ne correspond.
    </p>
    <ul v-else class="flex flex-col gap-1 overflow-y-auto pb-3">
      <li v-for="place in sortedPlaces" :key="place.id">
        <button
          :aria-current="mapStore.selectedPublicBuilding?.id === place.id"
          :class="[
            'w-full text-left px-3 py-2 rounded-lg border cursor-pointer transition-colors',
            mapStore.selectedPublicBuilding?.id === place.id
              ? 'bg-primary-50 border-primary-300'
              : 'bg-white border-gray-100 hover:bg-gray-50'
          ]"
          type="button"
          @click="emit('select', place)"
        >
          <span class="block text-sm font-medium font-sans text-gray-800">
            {{ place.properties.name || place.properties.nature }}
          </span>
          <span
            v-if="place.properties.natureDetaillee"
            class="block text-xs font-sans text-gray-500"
          >
            {{ place.properties.natureDetaillee }}
          </span>
        </button>
      </li>
    </ul>
  </section>
</template>
