select r.id, r.name, r.status, r."createdAt", i.name as ingredient, ri.amount, ri.unit, ri.note
from "Recipe" r
join "RecipeIngredient" ri on ri."recipeId" = r.id
join "Ingredient" i on i.id = ri."ingredientId"
where r.status = 'DRAFT'
order by r."createdAt" desc, r.id asc, i.name asc
limit 60;
