import { useAsync } from './useAsync'
import { catalogService } from '@/services/catalog.service'
import { customizerService } from '@/services/customizer.service'
import { lookupVersion } from '@/services/lookupCache'

export function useLookups() {
  return useAsync(async () => {
    const [products, opt] = await Promise.all([catalogService.list(), customizerService.options()])
    return { products, ...opt }
  }, [lookupVersion()])
}
export type Lookups = NonNullable<ReturnType<typeof useLookups>['data']>
