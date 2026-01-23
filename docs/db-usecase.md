# DBユースケースダイアグラム

```mermaid
flowchart LR
  %% Actors
  User[利用者]
  Admin[管理者/運用者]
  Batch[バッチ/生成処理]

  %% Use cases
  UC1((レシピ検索))
  UC2((レシピ詳細閲覧))
  UC3((レビュー投稿))
  UC4((レシピ登録/更新))
  UC5((食材登録/更新))
  UC6((レシピ-材料紐付け))
  UC7((分量/単位管理))
  UC8((画像生成状態の更新))
  UC9((生成リクエストの記録))
  UC10((生成入力食材セットの記録))
  UC11((生成レシピの紐付け))

  %% Relations
  User --> UC1
  User --> UC2
  User --> UC3

  Admin --> UC4
  Admin --> UC5
  Admin --> UC6
  Admin --> UC7

  Batch --> UC8
  Batch --> UC9
  Batch --> UC10
  Batch --> UC11

  %% DB entities (for traceability)
  Recipe[[Recipe]]
  Ingredient[[Ingredient]]
  RecipeIngredient[[RecipeIngredient]]
  Review[[Review]]
  GenerationRequest[[GenerationRequest]]
  GenerationRequestIngredient[[GenerationRequestIngredient]]

  UC1 -.-> Recipe
  UC2 -.-> Recipe
  UC3 -.-> Review
  UC4 -.-> Recipe
  UC5 -.-> Ingredient
  UC6 -.-> RecipeIngredient
  UC7 -.-> RecipeIngredient
  UC8 -.-> Recipe
  UC9 -.-> GenerationRequest
  UC10 -.-> GenerationRequestIngredient
  UC10 -.-> Ingredient
  UC11 -.-> Recipe
  UC11 -.-> GenerationRequest
```

## メモ
- 上記は `prisma/schema.prisma` を元にしたDBユースケースの最小構成。
- アクターの粒度や運用フロー（管理画面の有無など）に応じて調整してください。
- 適用済みのマイグレーションは編集しない（修正は新規マイグレーションで対応）。
