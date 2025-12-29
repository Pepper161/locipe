select r.id, r.name, i.name as ingredient, ri.note
from "Recipe" r
join "RecipeIngredient" ri on ri."recipeId" = r.id
join "Ingredient" i on i.id = ri."ingredientId"
where r.status = 'DRAFT'
  and (ri.note ilike '%to taste%' or ri.note ilike '%??%' or ri.note ilike '%???%' or ri.note ilike '%??%')
order by r."createdAt" desc;
