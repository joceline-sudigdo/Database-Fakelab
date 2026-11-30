import { create } from 'zustand'

/** true setelah store yang dipersist (sesi & keranjang) selesai dimuat dari localStorage. */
export const useHydrated = create<{ done: boolean; set: () => void }>((set) => ({ done: false, set: () => set({ done: true }) }))
export const useStoresHydrated = () => useHydrated((s) => s.done)
