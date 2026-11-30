<script lang="ts" setup>
import IconDownload from "@/components/icons/IconDownload.vue"
import { useDashboardPdfExport } from "@/composables/useDashboardPdfExport"

const { loading, exportToPdf } = useDashboardPdfExport()
</script>

<template>
  <button
    aria-label="Télécharger le rapport en PDF"
    class="flex items-center gap-1.5 py-1.5 px-2 lg:px-2.5 bg-white border border-gray-200 rounded-lg text-xs lg:text-sm font-medium text-gray-500 hover:text-primary-600 cursor-pointer transition-all shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
    :disabled="loading"
    data-cy="export-pdf-button"
    type="button"
    @click="exportToPdf"
  >
    <IconDownload class="text-primary-500 shrink-0" />
    <span class="hidden md:inline">Télécharger le rapport</span>
  </button>
</template>
