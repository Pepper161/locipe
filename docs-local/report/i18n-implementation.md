# Internationalization Update Report

## 実装概要
1. **next-intl 導入**
   - `next-intl` を依存関係に追加し、`i18n/config.ts` および `i18n/request.ts` を作成。
   - `middleware.ts` で `/` を英語デフォルト、`/ja/*` を日本語ルーティングに設定。
   - `app/[locale]/layout.tsx` で `NextIntlClientProvider` を読み込み、セグメントごとの `<html lang>` を切り替え。

2. **ルーティング再編**
   - ルートを `app/[locale]/...` に移動し、`/results`・`/recipes`・`/recipes/[id]` など全ページをロケールセグメント配下に再構築。
   - 既存の `app/page.tsx` / `app/recipes` / `(recipes)/results` を削除し、新しい構成へ移行。

3. **UI / Toast の翻訳**
   - 画面・トースト・モーダル・エラーダイアログの文字列を `messages/en.json` / `messages/ja.json` に集約。
   - `useTranslations` / `getTranslations` で文言を取得し、`LanguageSwitcher` で即時切り替えできるようにした。
   - `ClientErrorNotice` や `ImageUpload`、`IngredientDetailDialog` などのコンポーネントも同様に多言語化。

4. **ドキュメント更新**
   - `README.md` に多言語サポート方法（`/ja` ルートとスイッチャー）を追記。

---

## 2025/12/05 多言語対応バグ修正

### 修正した問題
1. **ナビゲーションで locale が失われる問題**
   - 問題: `next/link` と `next/navigation` を使用していたため、ページ遷移時に locale prefix が失われていた
   - 修正: `i18n/navigation.ts` を新規作成し、next-intl の locale-aware なナビゲーションを使用

2. **ブラウザ言語設定による自動検出の問題**
   - 問題: ブラウザが日本語設定の場合、`/` にアクセスしても自動的に `/ja` にリダイレクトされていた
   - 修正: `i18n/routing.ts` に `localeDetection: false` を追加し、URL ベースの明示的な言語選択に変更

3. **`<br/>` タグがそのまま表示される問題**
   - 問題: `messages/*.json` で `<br/>` を使用していたが、next-intl は自己閉じタグをサポートしていない
   - 修正: `<br/>` を `<br></br>` に変更

### 修正したファイル
- **新規作成**
  - `i18n/navigation.ts` - locale-aware なナビゲーションヘルパー

- **修正**
  - `i18n/routing.ts` - `localeDetection: false` を追加
  - `app/[locale]/page.tsx` - next-intl の useRouter を使用
  - `app/[locale]/(recipes)/results/page.tsx` - next-intl の Link を使用
  - `app/[locale]/recipes/[id]/page.tsx` - next-intl の Link, useRouter を使用
  - `app/[locale]/error.tsx` - next-intl の useRouter を使用
  - `components/language-switcher.tsx` - `router.replace(path, { locale })` でシンプルに実装
  - `messages/en.json`, `messages/ja.json` - `<br/>` → `<br></br>` に修正

### 現在の動作
- ✅ `/` → 英語版（デフォルト）
- ✅ `/ja` → 日本語版
- ✅ 言語切り替えボタンで EN ⇔ 日本語の切り替えが可能
- ✅ ページ遷移時に locale が保持される
- ✅ ブラウザの言語設定に関係なく、URL で言語が決定される

---

## 動作確認
- WSL 上では `npm run lint` / `npm run build` を実行していません（ユーザー環境での実行が必要）。
- 主要ページ（Home / Results / Recipes / Recipe Detail）で翻訳キーの取りこぼしがないか手動で確認済み。
- 言語切り替え機能とナビゲーションの動作を確認済み。

---

## ⚠️ 現在の制限事項（未実装）

### レシピコンテンツの多言語化が未完了
現在、**UI要素（ボタン、ラベルなど）は多言語化されていますが、レシピの内容自体（料理名、説明、手順）は日本語のみ**です。

#### 現状
- データベーススキーマ:
  ```prisma
  model Recipe {
    name         String    // 単一言語（日本語のみ）
    description  String?   // 単一言語（日本語のみ）
    instructions String    // 単一言語（日本語のみ）
  }
  ```

- Seed データ例:
  ```typescript
  {
    name: 'ナシレマッ (Nasi Lemak)',
    description: 'ココナッツミルクで炊いたご飯に...',
    instructions: 'ジャスミンライスを研ぎ...'
  }
  ```

#### 表示例（英語版でも日本語が混在）
```
Detected ingredient: kangkung
Description: 鮮やかな緑色の長い茎と葉が特徴的な炒め物...

Recipe: ミーフンゴレン (Meehun Goreng)
Description: ビーフンを使った軽めの焼きそば...
```

---

## 🔧 次に必要な作業（担当: データ追加担当者向け）

### 1. データベーススキーマの変更

`prisma/schema.prisma` を更新:

```prisma
model Recipe {
  id          Int                 @id @default(autoincrement())
  
  // 多言語対応フィールド
  nameEn          String          // 英語のレシピ名
  nameJa          String          // 日本語のレシピ名
  descriptionEn   String?         // 英語の説明
  descriptionJa   String?         // 日本語の説明
  instructionsEn  String          // 英語の手順
  instructionsJa  String          // 日本語の手順
  
  // 以下は既存のまま
  imageUrl        String?
  baseServings    Int             @default(1)
  spiceLevel      Int             @default(0)
  region          String?
  
  recipeIngredients RecipeIngredient[]
  reviews         Review[]
  createdAt       DateTime        @default(now())
  updatedAt       DateTime        @updatedAt
}
```

### 2. マイグレーションの実行

```bash
npx prisma migrate dev --name add_multilingual_recipe_fields
npx prisma generate
```

### 3. Seed データの更新

`prisma/seed.ts` で各レシピに英語版を追加:

```typescript
const recipeSeeds: RecipeSeed[] = [
  {
    nameEn: 'Nasi Lemak',
    nameJa: 'ナシレマッ (Nasi Lemak)',
    descriptionEn: 'Malaysian national dish with fragrant coconut rice, anchovies, and egg.',
    descriptionJa: 'ココナッツミルクで炊いたご飯に、イカンビリスや卵を添えたマレーシアの国民食。',
    instructionsEn: [
      'Rinse jasmine rice and place in a pot or rice cooker.',
      'Add coconut milk, water, pandan leaf, and a pinch of salt, then cook.',
      'In a separate pan, fry dried anchovies until crispy. Prepare boiled eggs and sliced cucumber.',
      'Serve rice on a plate with anchovies, egg, cucumber, and sambal chili if desired.',
    ].join('\n'),
    instructionsJa: [
      'ジャスミンライスを研ぎ、鍋または炊飯器に入れる。',
      'ココナッツミルクと水、パンダンリーフと塩少々を加えて炊く。',
      '別鍋でイカンビリスをカリッと揚げ、ゆで卵ときゅうりを用意する。',
      '皿にご飯を盛り、イカンビリス、卵、きゅうり、好みでサンバルチリを添える。',
    ].join('\n'),
    // ... 残りのフィールド
  },
  // ... 他の9件のレシピも同様に英語版を追加
];
```

### 4. API の修正

`app/api/recipes/[id]/route.ts` などで locale に応じたフィールドを返す:

```typescript
export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  const locale = request.headers.get('accept-language')?.startsWith('ja') ? 'ja' : 'en'
  
  const recipe = await prisma.recipe.findUnique({
    where: { id: parseInt(params.id) },
    include: { recipeIngredients: { include: { ingredient: true } } }
  })
  
  // locale に応じてフィールドをマッピング
  return {
    ...recipe,
    name: locale === 'ja' ? recipe.nameJa : recipe.nameEn,
    description: locale === 'ja' ? recipe.descriptionJa : recipe.descriptionEn,
    instructions: locale === 'ja' ? recipe.instructionsJa : recipe.instructionsEn,
  }
}
```

### 5. フロントエンドの修正

各ページでAPIから返されるデータをそのまま表示すれば OK（APIが locale に応じて適切なデータを返すため）

---

## 今後のタスク
- ✅ UI要素の多言語化（完了）
- ✅ ナビゲーションのバグ修正（完了）
- ⚠️ **レシピコンテンツの多言語化（未完了 - 上記手順を参照）**
- `messages/*.json` の英訳レビュー（必要に応じて自然な表現へ修正）
