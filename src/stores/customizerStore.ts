import { create } from 'zustand'
import type { CustomizerConfig } from '@/types'

export const initialConfig = (): CustomizerConfig => ({
  productId: 'p-tshirt', side: 'front', techniqueId: 't-plastisol', printSize: 'A4', printArea: 'front_chest',
  fabricId: 'f-24s', fabricColor: '#ffffff', // putih: model hitam sulit terlihat di latar viewer
  sizes: { S: 0, M: 0, L: 0, XL: 0, '2XL': 0, '3XL': 0, ALL: 0 },
  artworkTransform: { x: 0, y: 0, scale: 1 },
})

interface S {
  step: 1 | 2 | 3 | 4
  config: CustomizerConfig
  editingId?: string
  artworkFile: File | null // file asli; tidak bisa disimpan di localStorage (batasan frontend-only)
  set: (p: Partial<CustomizerConfig>) => void
  setStep: (s: 1 | 2 | 3 | 4) => void
  setArtworkFile: (f: File | null) => void
  load: (c: CustomizerConfig, id?: string) => void
  reset: () => void
}

export const useCustomizerStore = create<S>((set) => ({
  step: 1, config: initialConfig(), artworkFile: null,
  set: (p) => set((s) => ({ config: { ...s.config, ...p } })),
  setStep: (step) => set({ step }),
  setArtworkFile: (artworkFile) => set({ artworkFile }),
  load: (config, editingId) => set({ config, editingId, step: 1 }),
  reset: () => set({ config: initialConfig(), editingId: undefined, artworkFile: null, step: 1 }),
}))
