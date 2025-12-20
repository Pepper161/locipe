import { config } from 'dotenv'
import { defineConfig, env } from 'prisma/config'

// Load .env.local first, then .env as fallback
config({ path: '.env.local' })
config()

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    url: env('locipe_POSTGRES_URL_NON_POOLING'),
    shadowDatabaseUrl: env('SHADOW_DATABASE_URL'),
  },
})
