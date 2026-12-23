import { PrismaClient } from '@prisma/client'
import { banco } from '../config/banco'

export const prisma = new PrismaClient({
  datasources: { db: { url: banco.DATABASE_URL } },
  log: banco.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
})
