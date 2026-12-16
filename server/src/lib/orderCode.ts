import crypto from 'node:crypto'

/** Format kode pesanan unik sesuai PRD ORD-01: FKL-YYMMDD-XXXX */
export function generateOrderCode(now = new Date()): string {
  const yy = String(now.getFullYear()).slice(-2)
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  const rand = crypto.randomInt(1000, 10000)
  return `FKL-${yy}${mm}${dd}-${rand}`
}
