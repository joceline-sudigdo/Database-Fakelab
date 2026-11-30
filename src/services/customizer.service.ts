import { mockRequest } from './api'
import { db } from '@/mock/db'
import { bumpLookups } from './lookupCache'
import type { DiscountTier, Fabric, PrintSizeOption, PrintTechnique, StoreSettings } from '@/types'

export const customizerService = {
  options: () => mockRequest(() => ({
    fabrics: db.fabrics.get(), techniques: db.techniques.get(), printSizes: db.printSizes.get(),
    tiers: db.tiers.get(), settings: db.settings.get(),
  })),
  saveFabrics: (v: Fabric[]) => mockRequest(() => { db.fabrics.set(v); bumpLookups(); return true }),
  saveTechniques: (v: PrintTechnique[]) => mockRequest(() => { db.techniques.set(v); bumpLookups(); return true }),
  savePrintSizes: (v: PrintSizeOption[]) => mockRequest(() => { db.printSizes.set(v); bumpLookups(); return true }),
  saveTiers: (v: DiscountTier[]) => mockRequest(() => { db.tiers.set(v); bumpLookups(); return true }),
  saveSettings: (v: StoreSettings) => mockRequest(() => { db.settings.set(v); bumpLookups(); return true }),
}
