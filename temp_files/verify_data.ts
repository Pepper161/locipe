import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';

const { Pool } = pg;
const connectionString = process.env.locipe_POSTGRES_URL_NON_POOLING;
const url = new URL(connectionString!);
const pool = new Pool({
  host: url.hostname,
  port: parseInt(url.port),
  user: url.username,
  password: url.password,
  database: url.pathname.slice(1),
  ssl: { rejectUnauthorized: false },
});
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  const ingredientCount = await prisma.ingredient.count();
  const recipeCount = await prisma.recipe.count();

  console.log(`\n📊 Database Status:`);
  console.log(`   Ingredients: ${ingredientCount}`);
  console.log(`   Recipes: ${recipeCount}`);

  const recipes = await prisma.recipe.findMany({
    take: 5,
    select: { id: true, name: true, spiceLevel: true, region: true }
  });
  console.log(`\n🍽️  Sample Recipes:`);
  recipes.forEach((r: { id: number; name: string; spiceLevel: number; region: string | null }) =>
    console.log(`   ${r.id}. ${r.name} (Spice: ${r.spiceLevel}, Region: ${r.region})`));

  const ingredients = await prisma.ingredient.findMany({
    take: 5,
    select: { name: true, aliases: true }
  });
  console.log(`\n🥬 Sample Ingredients:`);
  ingredients.forEach((i: { name: string; aliases: string[] }) =>
    console.log(`   - ${i.name} (${i.aliases.slice(0, 2).join(', ')})`));

  await pool.end();
}

main().catch(console.error);
