import { config } from 'dotenv'
import { defineConfig, env } from 'prisma/config'

// Load .env first, then .env.local with override=true to prioritize local
config()
config({ path: '.env.local', override: true })

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    url: env('locipe_POSTGRES_URL_NON_POOLING'),
    shadowDatabaseUrl: env('SHADOW_DATABASE_URL'),
  },
})
