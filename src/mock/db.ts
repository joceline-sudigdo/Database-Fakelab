// "Database" mock di localStorage. SEMUA akses data harus lewat services/. Ganti dengan REST API kelak.
import { ApiError } from '@/services/api'
import { mockDiscountTiers, mockFabrics, mockPortfolio, mockPrintSizes, mockProducts, mockSettings, mockTechniques, mockUsers } from './data'
import { seedAccounts, seedExpenses, seedOrders, seedPayments, seedPaymentSettings } from './seed'
import type { DiscountTier, Expense, Fabric, Order, Payment, PaymentAccount, PaymentSettings, PortfolioItem, PrintSizeOption, PrintTechnique, Product, Refund, StockLog, StoreSettings, UserRec } from '@/types'

// v3: modul pembayaran (tagihan, riwayat pembayaran, refund). Data v2 diabaikan.
const PREFIX = 'fakelab-db-v3-'

function table<T>(key: string, seed: () => T) {
  return {
    get(): T { if (typeof window === 'undefined') return seed(); try { const r = localStorage.getItem(PREFIX + key); if (r) return JSON.parse(r) as T } catch { /* abaikan */ } return seed() },
    set(v: T) { try { localStorage.setItem(PREFIX + key, JSON.stringify(v)) } catch { throw new ApiError('Penyimpanan browser penuh atau dinonaktifkan.', 507) } },
  }
}

export const db = {
  products: table<Product[]>('products', () => mockProducts),
  portfolio: table<PortfolioItem[]>('portfolio', () => mockPortfolio),
  fabrics: table<Fabric[]>('fabrics', () => mockFabrics),
  techniques: table<PrintTechnique[]>('techniques', () => mockTechniques),
  printSizes: table<PrintSizeOption[]>('printSizes', () => mockPrintSizes),
  tiers: table<DiscountTier[]>('tiers', () => mockDiscountTiers),
  settings: table<StoreSettings>('settings', () => mockSettings),
  users: table<UserRec[]>('users', () => mockUsers),
  orders: table<Order[]>('orders', seedOrders),
  expenses: table<Expense[]>('expenses', seedExpenses),
  stockLogs: table<StockLog[]>('stockLogs', () => []),
  payments: table<Payment[]>('payments', seedPayments),
  refunds: table<Refund[]>('refunds', () => []),
  paymentAccounts: table<PaymentAccount[]>('paymentAccounts', seedAccounts),
  paymentSettings: table<PaymentSettings>('paymentSettings', seedPaymentSettings),
}
