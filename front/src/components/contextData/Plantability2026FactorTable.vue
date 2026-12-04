<script lang="ts" setup>
import { computed } from "vue"
import type { PlantabilityData, PlantabilityDataDetails } from "@/types/plantability"

const props = defineProps<{ data: PlantabilityData | null }>()

const details = computed(() =>
  typeof props.data?.details === "object" ? (props.data.details as PlantabilityDataDetails) : null
)

const isBlocked = computed(() => details.value?.factors?.some((factor) => factor.blocking))

const signed = new Intl.NumberFormat("fr-FR", {
  maximumFractionDigits: 2,
  signDisplay: "exceptZero"
})
const percent = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 })
</script>

<template>
  <div
    v-if="details?.factors"
    class="mx-2 mt-3 bg-white border border-gray-200 rounded-lg p-3 text-sm text-gray-700"
    data-cy="plantability-2026-factor-table"
  >
    <h3 class="text-sm font-bold text-primary-900 mb-2">Détail du calcul</h3>
    <table class="w-full text-xs">
      <thead>
        <tr class="text-left text-gray-500 border-b border-gray-200">
          <th class="py-1 font-medium">Facteur</th>
          <th class="py-1 font-medium text-right">Poids</th>
          <th class="py-1 font-medium text-right">Couverture</th>
          <th class="py-1 font-medium text-right">Contribution</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="factor in details.factors"
          :key="factor.name"
          class="border-b border-gray-100"
          data-cy="factor-row"
        >
          <td class="py-1 pr-2">{{ factor.name }}</td>
          <td class="py-1 text-right">{{ signed.format(factor.weight) }}</td>
          <td class="py-1 text-right">{{ percent.format(factor.coverage) }} %</td>
          <td
            class="py-1 text-right font-medium"
            :class="factor.contribution < 0 ? 'text-orange-600' : 'text-primary-700'"
          >
            {{ factor.blocking ? "bloquant" : signed.format(factor.contribution) }}
          </td>
        </tr>
      </tbody>
      <tfoot>
        <tr data-cy="raw-score">
          <td colspan="3" class="pt-2">Somme brute</td>
          <td class="pt-2 text-right font-medium">{{ signed.format(details.rawScore ?? 0) }}</td>
        </tr>
        <tr data-cy="final-score">
          <td colspan="3">Score final (après lissage)</td>
          <td class="text-right font-bold">
            {{ isBlocked ? "non plantable" : signed.format(data!.plantabilityIndice) }}
          </td>
        </tr>
      </tfoot>
    </table>
    <p class="mt-2 text-xs text-gray-500">
      Contribution = poids × couverture. Un facteur bloquant rend le pixel non plantable quelle que
      soit la somme.
    </p>
  </div>
</template>
