import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import pg from 'pg'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
  pool: pg.Pool | undefined
}

// Create PostgreSQL connection pool for Prisma 7
if (!globalForPrisma.pool) {
  const { Pool } = pg
  const connectionString = process.env.locipe_POSTGRES_URL_NON_POOLING
  if (connectionString) {
    const url = new URL(connectionString)
    // Determine if SSL should be used based on URL or environment
    const requireSSL = url.searchParams.get('sslmode') !== 'disable' && url.hostname !== 'localhost'
    globalForPrisma.pool = new Pool({
      host: url.hostname,
      port: parseInt(url.port),
      user: url.username,
      password: url.password,
      database: url.pathname.slice(1),
      ssl: requireSSL ? { rejectUnauthorized: false } : false,
    })
  }
}

// Create Prisma Client with adapter for Prisma 7
export const prisma = globalForPrisma.prisma ?? (
  globalForPrisma.pool
    ? new PrismaClient({ adapter: new PrismaPg(globalForPrisma.pool) })
    : new PrismaClient()
)

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma
