<script lang="ts" setup>
import AppButton from "@/components/shared/AppButton.vue"
import IconDownload from "@/components/icons/IconDownload.vue"
import { useDashboardPdfExport } from "@/composables/useDashboardPdfExport"

const { loading, exportToPdf } = useDashboardPdfExport()
</script>

<template>
  <footer
    v-reveal
    class="flex flex-col items-center gap-4 p-6 rounded-xl bg-primary-50 border border-primary-100 mt-4 print:hidden"
  >
    <div class="text-center">
      <h2 class="text-lg font-bold text-gray-900">Exporter le rapport</h2>
      <p class="text-sm text-gray-600 mt-1">
        Téléchargez ce tableau de bord au format PDF pour le partager ou le consulter hors ligne.
      </p>
    </div>
    <AppButton variant="primary" size="lg" :disabled="loading" @click="exportToPdf">
      <template #icon-left>
        <IconDownload :size="18" />
      </template>
      Télécharger le rapport complet
    </AppButton>
  </footer>
</template>

<style scoped>
@reference "@/styles/main.css";
</style>
