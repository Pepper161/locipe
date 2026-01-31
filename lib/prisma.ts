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
  const connectionString =
    process.env.locipe_POSTGRES_URL_POOLING ??
    process.env.locipe_POSTGRES_URL_NON_POOLING ??
    process.env.DATABASE_URL

  if (connectionString) {
    const url = new URL(connectionString)
    const sslMode = url.searchParams.get('sslmode')
    const useSsl =
      (sslMode && sslMode !== 'disable') ||
      url.hostname.endsWith('supabase.co') ||
      url.hostname.endsWith('supabase.net')

    globalForPrisma.pool = new Pool({
      host: url.hostname,
      port: parseInt(url.port),
      user: url.username,
      password: url.password,
      database: url.pathname.slice(1),
      ssl: useSsl ? { rejectUnauthorized: false } : undefined,
      max: 3,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 5000,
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
