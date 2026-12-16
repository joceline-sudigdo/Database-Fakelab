import { size_key } from '@prisma/client'
import type { ApiSizeKey } from './pricing'

const toPrismaMap: Record<ApiSizeKey, size_key> = {
  S: size_key.S,
  M: size_key.M,
  L: size_key.L,
  XL: size_key.XL,
  '2XL': size_key.XXL,
  '3XL': size_key.XXXL,
  ALL: size_key.ALL,
}

const fromPrismaMap: Record<size_key, ApiSizeKey> = {
  S: 'S',
  M: 'M',
  L: 'L',
  XL: 'XL',
  XXL: '2XL',
  XXXL: '3XL',
  ALL: 'ALL',
}

export function toPrismaSize(key: ApiSizeKey): size_key {
  return toPrismaMap[key]
}

export function fromPrismaSize(key: size_key): ApiSizeKey {
  return fromPrismaMap[key]
}
