import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const ingredientCount = await prisma.ingredient.count()
  const recipeCount = await prisma.recipe.count()

  console.log(`\n📊 Database Status:`)
  console.log(`   Ingredients: ${ingredientCount}`)
  console.log(`   Recipes: ${recipeCount}`)

  if (recipeCount > 0) {
    const recipes = await prisma.recipe.findMany({
      take: 5,
      select: { id: true, name: true, spiceLevel: true }
    })
    console.log(`\n🍽️  Sample Recipes:`)
    recipes.forEach((r: { id: number; name: string; spiceLevel: number }) =>
      console.log(`   ${r.id}. ${r.name} (spice level: ${r.spiceLevel})`)
    )
  }

  if (ingredientCount > 0) {
    const ingredients = await prisma.ingredient.findMany({
      take: 5,
      select: { name: true, aliases: true }
    })
    console.log(`\n🥬 Sample Ingredients:`)
    ingredients.forEach((i: { name: string }) => console.log(`   - ${i.name}`))
  }
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
