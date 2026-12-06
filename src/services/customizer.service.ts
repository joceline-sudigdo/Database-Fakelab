import { apiRequest } from './api'
import { bumpLookups } from './lookupCache'
import type { DiscountTier, Fabric, PrintSizeOption, PrintTechnique, StoreSettings } from '@/types'

export const customizerService = {
  options: () =>
    apiRequest<{
      fabrics: Fabric[]
      techniques: PrintTechnique[]
      printSizes: PrintSizeOption[]
      tiers: DiscountTier[]
      settings: StoreSettings
    }>('/customizer/options'),
  saveFabrics: async (v: Fabric[]) => {
    await apiRequest('/customizer/fabrics', { method: 'PUT', body: JSON.stringify(v) })
    bumpLookups()
    return true
  },
  saveTechniques: async (v: PrintTechnique[]) => {
    await apiRequest('/customizer/techniques', { method: 'PUT', body: JSON.stringify(v) })
    bumpLookups()
    return true
  },
  savePrintSizes: async (v: PrintSizeOption[]) => {
    await apiRequest('/customizer/print-sizes', { method: 'PUT', body: JSON.stringify(v) })
    bumpLookups()
    return true
  },
  saveTiers: async (v: DiscountTier[]) => {
    await apiRequest('/customizer/tiers', { method: 'PUT', body: JSON.stringify(v) })
    bumpLookups()
    return true
  },
  saveSettings: async (v: StoreSettings) => {
    await apiRequest('/customizer/settings', { method: 'PUT', body: JSON.stringify(v) })
    bumpLookups()
    return true
  },
}
