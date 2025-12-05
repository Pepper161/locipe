import 'dotenv/config'
import { defineConfig, env } from 'prisma/config'

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    url: env('locipe_POSTGRES_URL_NON_POOLING'),
    shadowDatabaseUrl: env('SHADOW_DATABASE_URL'),
  },
})
