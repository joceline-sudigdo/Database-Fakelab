import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  __fakelabPrisma?: PrismaClient
}

export const prisma = globalForPrisma.__fakelabPrisma ?? new PrismaClient()

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__fakelabPrisma = prisma
}
