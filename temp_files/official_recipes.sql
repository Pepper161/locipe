select r.id, r.name, r.status, i.name as ingredient, ri.amount, ri.unit, ri.note
from "Recipe" r
join "RecipeIngredient" ri on ri."recipeId" = r.id
join "Ingredient" i on i.id = ri."ingredientId"
where r.status = 'OFFICIAL'
order by r.id asc
limit 20;
