# 実装の棚卸し（2026年8月）

2026年8月2日時点のローカル調査メモ。画面・API・DBフィールドは当時の状態。対象ブランチのコードや運用手順は [実装と運用の参照先](implementation-reference.md) から確認する。

## 技術スタック

- フロントエンド:
  - Next.js 16.1.1
  - React 19.2.0
  - TypeScript
  - App Router
  - Tailwind CSS 4
  - lucide-react
  - shadcn/ui系の薄いUIコンポーネント
- バックエンド:
  - Next.js Route Handlers
  - Node.js runtime
  - Prisma 6.19.0
  - PostgreSQL
  - `pg`, `@prisma/adapter-pg`
- AI:
  - Google Gemini API
  - `@google/generative-ai`
  - `@google/genai`
  - Gemini Vision による食材識別
  - Gemini テキスト生成によるドラフトレシピ生成
  - Gemini/Imagen系モデルによる料理画像生成
  - Claude/Anthropic SDK 依存追加履歴あり。`lib/ai/reviewRecipe.ts` にレシピ品質レビュー機能が存在
- ストレージ:
  - Vercel Blob
  - 画像生成結果をBlobへ保存
  - `BLOB_READ_WRITE_TOKEN` 未設定時はプレースホルダーでフォールバック
- 地図:
  - Google Maps Places API
  - `@vis.gl/react-google-maps`
- i18n:
  - `next-intl`
  - `messages/en.json`
  - `messages/ja.json`
- バリデーション/補助:
  - Zod
  - Prisma ERD generator
  - ESLint
  - tsx

## 主要機能

### 1. 食材画像アップロード/撮影

- ユーザーはホーム画面またはスキャン画面から食材画像を送信できる。
- `components/image-upload.tsx` でファイルアップロードUIを実装。
- `components/scan-camera.tsx` でブラウザカメラによる撮影に対応。
- スマホでは `getUserMedia` の `facingMode: environment` を指定し、背面カメラを優先。
- iOS/Safari等で自動再生・カメラ起動がブロックされる場合に備え、ユーザー操作による再開始ボタンも実装。
- 撮影画像は canvas に描画して JPEG `capture.jpg` としてAPIへ渡す。

### 2. ヒント・位置情報の利用

- ユーザーは画像だけでなく、色・形・似ている食材などの任意ヒントを入力できる。
- 位置情報を取得できる場合は緯度・経度をAPIに渡し、地域の食材推定に使う。
- `lib/use-scan-flow.ts` でアップロード、進捗、位置情報、結果ページ遷移を一括管理。
- `app/api/reverse-geocode/route.ts` に逆ジオコーディングAPIがあり、位置ラベル表示にも対応。

### 3. Gemini Vision による食材識別

実装箇所: `app/api/identify-ingredient/route.ts`

`POST /api/identify-ingredient` が画像、ヒント、位置情報を受け取り、Geminiに送信する。プロンプトでは「東南アジア・マレーシア食材に詳しい識別者」として振る舞わせ、画像内の主要食材を1つに絞ってJSONで返すよう指示している。

Geminiに要求する情報:

- `ingredientName`: 英語の代表名、小文字
- `ingredientNameJa`: 日本語名
- `descriptionEn`: 英語説明
- `descriptionJa`: 日本語説明
- `confidence`: 確信度
- `alternatives`: ローカル名、英語別名、単複形、日本語名、表記揺れ

実装上の工夫:

- Markdown fenceつきJSONと素のJSONの両方を抽出できるようにしている。
- JSONパース失敗時は `AI_FAILED` としてエラーを返し、フォールバックレシピも返せる。
- 日本語文字化けを `repairMojibake` で修復する処理がある。
- 「連根」を「蓮根」に直す個別補正がある。
- requestId付きの構造化エラーを返し、ログ追跡しやすくしている。

### 4. 食材名・同義語の正規化とDB照合

実装箇所:

- `lib/ingredients.ts`
- `app/api/identify-ingredient/route.ts`

AIが返す食材名はDBの食材名と完全一致しないことが多い。例えば `okra`、`lady's finger`、`bendi`、`オクラ` のように、地域名・英語名・日本語名・単複形が揺れる。

この問題に対して以下を実装している。

- 食材の `name`, `nameJa`, `aliases` を持つ
- `normalizeIngredientLabel` で小文字化、空白正規化、引用符/括弧除去
- 空白あり/なしの両方で照合
- `expandTermVariants` でハイフン・アンダースコア・複数形・単数形を展開
- 複数候補から順に `resolveIngredientByLabels` で解決
- 見つかった食材には、Geminiの候補を phrase-level alias として追加
- token分割済み候補はDB永続化しないようにして、変なalias汚染を防いでいる
- 5分TTLのインメモリ食材キャッシュを持ち、更新時は `invalidateIngredientCache` で破棄

この部分は、AIアプリ特有の「モデル出力の揺れをアプリ側でどう吸収するか」の実装例として語れる。

### 5. レシピ検索

DB上では `Recipe` と `Ingredient` が `RecipeIngredient` で多対多に結びつく。食材が解決できたら、その食材を含むレシピを最大4件返す。

検索対象:

- `Ingredient.name`
- `Ingredient.nameJa`
- `Ingredient.aliases`
- `RecipeIngredient.ingredientId`
- AI生成レシピの場合は `generationIngredientId`
- 生成リクエスト単位では `generationRequestId`

結果は `localizeRecipes` でロケール別に整形する。

### 6. レシピ不足時のAIドラフト生成

実装箇所: `lib/ai/generateDraftRecipe.ts`

DBに十分なレシピがない場合、Geminiで現地風ドラフトレシピを生成する。`OFFICIAL` ではなく `DRAFT` として保存し、伝統料理だと断言しないようにしている。

生成するデータ:

- 英語タイトル
- 日本語タイトル
- 英語説明
- 日本語説明
- region: `Malaysia`
- servings: `1`
- 材料リスト
- 英日両方の分量
- 手順
- safety notes
- tags
- 画像生成用prompt

プロンプト上の制約:

- 出力はJSONのみ
- Markdown禁止
- 英語フィールドは英語のみ
- 日本語フィールドは日本語のみ
- descriptionには「inspired/local-style」「伝統料理保証ではない」ニュアンスを入れる
- 材料分量は具体的な数値にする
- `to taste`, `as needed`, `適量`, `お好み`, `少々` のような曖昧表現を禁止
- 既存レシピ名や近い名前を避ける
- 料理画像promptは英語のみ、45度、自然光、clean background、no text/no watermark/no hands/no people を含める

### 7. AI出力の検証・補正

`generateDraftRecipe.ts` は単にAI出力を保存するだけではなく、かなり多くの検証を入れている。

検証内容:

- Zod schemaによる構造チェック
- 必須フィールドチェック
- 英語フィールドに日本語が混じっていないか
- 日本語フィールドに日本語が入っているか
- 材料分量が具体的な数値か
- 使用単位が許容範囲か
- 分量が異常に大きすぎないか
- 既存レシピとの重複タイトル・近似タイトルを避ける
- 主要材料の重複度を見て類似レシピを避ける
- 修正プロンプトでAIにJSONを直させる
- 修正後に材料数やタイトルが大きく変わっていないか差分ガードをかける

この実装は、AI時代のWebアプリで重要な「AIの出力を信じ切らず、アプリ側で契約・検証・補正・保存制御を行う」経験として説明できる。

### 8. 生成リクエストの重複排除

実装箇所:

- `lib/generation-request.ts`
- `prisma/schema.prisma`

`GenerationRequest` と `GenerationRequestIngredient` により、同じ入力食材セット・ロケール・地域・promptVersion・パラメータの生成を追跡する。

目的:

- 同じ入力での重複生成を避ける
- 生成されたレシピを入力条件に紐づける
- 既に十分な候補がある場合にAI生成を抑制する
- `inputHash` で同一生成条件を一意に扱う

また、`identify-ingredient` では既存候補数・legacy生成数・request単位の生成数を見て、4件未満の場合のみバックグラウンド生成を走らせる。

### 9. バックグラウンド生成

Next.js の `after` を使い、ユーザーへの初期レスポンスを返したあとに、不足分のドラフトレシピ生成をバックグラウンドで行う。

`identify-ingredient` では最大4件に足りない場合、最大8回まで試行し、現在のレシピ数を確認しながら生成する。

`/api/recipes/generate` では追加生成を `202 Accepted` でキュー扱いにし、Cookieで連続生成制限と日次上限を管理している。

制限:

- 連続生成間隔: 10秒
- 日次上限: 5回
- `allowOverLimit` がない場合、既存レシピが4件以上なら生成しない

### 10. 料理画像生成

実装箇所: `lib/ai/generateRecipeImage.ts`

レシピ詳細で画像がない場合、オンデマンドで料理画像を生成する。

流れ:

1. `Recipe.imageUrl` または `imageStatus=READY` があれば生成しない
2. `imageStatus=PENDING` で `forcePending` なしなら二重生成しない
3. APIキーを確認
4. promptを構築
5. `imageStatus=PENDING` に更新
6. Gemini/Imagen系モデルで画像生成
7. base64 image bytesを抽出
8. Vercel BlobにPNGアップロード
9. `imageUrl`, `imageStatus=READY`, `imageGeneratedAt` を保存
10. 失敗時は `imageStatus=FAILED`, `imageError` を保存

画像生成モデル:

- `IMAGEN_MODEL` デフォルト: `gemini-2.5-flash-image`
- `IMAGEN_FALLBACK_MODEL` があり、404/invalid系エラーならフォールバック
- Gemini系モデルなら `generateContent`
- Imagen系モデルなら `generateImages`

### 11. レシピ詳細

実装箇所:

- `app/[locale]/recipes/[id]/page.tsx`
- `components/recipe-detail-client.tsx`

機能:

- レシピ名・説明・完成画像
- 材料リスト
- 調理手順
- 1人前を基準に人数変更で分量をスケール
- 画像未生成なら自動生成を開始
- `PENDING` をポーリングしてREADY後に表示
- `FAILED` ならエラー表示
- 近隣店舗検索UI

サーバーコンポーネントでDBから詳細を取得し、クライアントコンポーネントにlocalized recipeを渡す構成。

### 12. 結果ページ

実装箇所:

- `app/[locale]/(recipes)/results/page.tsx`
- `components/results-recipes-client.tsx`

表示内容:

- 検出食材名
- 英日名
- 説明文
- confidence bar
- alternative candidates
- ユーザーヒント
- レシピ候補
- 生成中状態
- 追加生成導線

結果ページは、識別APIのレスポンスをURL queryに詰めて遷移する設計。`ingredientId`, `generationRequestId`, `generationPending` を渡すことで、結果ページ側で生成状態とレシピ一覧を扱える。

### 13. 近隣スーパー検索

実装箇所:

- `app/api/supermarkets/route.ts`
- `components/nearby-stores-map.tsx`

Google Places API v1 の `places:searchText` を使い、ユーザーの緯度経度周辺4km以内の `mart` を最大5件取得する。

返す情報:

- placeId
- 店名
- 住所
- rating
- userRatingsTotal
- openNow
- Google Maps URL
- 緯度経度

ロケールに応じて `languageCode` を `ja` または `en` にする。

### 14. 多言語対応

`next-intl` で英日対応。URLは `[locale]` 配下で、`/ja` で日本語版、既定は英語。

対象:

- UI文言: `messages/en.json`, `messages/ja.json`
- レシピ名: `name`, `nameJa`
- レシピ説明: `description`, `descriptionJa`
- 手順: `instructions`, `instructionsJa`
- 食材名: `name`, `nameJa`, 日本語alias fallback
- 材料note: `en||ja` の形で持ち、表示時に分岐

実装上の課題として、過去には英語列・日本語列の扱い、文字化け、空文字による上書き、`nameEn`/`descriptionEn` の削除移行などがあった。Git履歴に多言語周りの修正が多い。

## DB設計

主要モデル:

- `Recipe`
  - レシピ本体
  - 英日名・説明・手順
  - `status`: `OFFICIAL` / `DRAFT`
  - 画像生成状態
  - 生成メタデータ
  - 生成元食材/生成リクエスト
- `Ingredient`
  - 食材本体
  - 英名・日本語名・aliases
  - 食材画像
  - `status`
- `RecipeIngredient`
  - レシピと食材の中間テーブル
  - amount/unit/noteを持つ
- `Review`
  - レシピレビュー
  - UI上は一部残存/未中心機能
- `GenerationRequest`
  - 生成入力条件の記録
  - `inputHash` で一意化
  - locale/region/params
- `GenerationRequestIngredient`
  - 生成リクエストと食材の中間テーブル

重要な制約:

- `Recipe` は `@@unique([generationIngredientId, normalizedTitle])` を持ち、同一食材に対する同名生成を防ぐ
- `GenerationRequest.inputHash` はunique
- `RecipeIngredient` は `@@id([recipeId, ingredientId])`
- `Recipe.generationRequestId` にindex
- `Recipe.generationIngredientId` にindex

## 画面構成

- `/[locale]/`
  - ホーム
  - 画像アップロード
  - 位置情報取得
  - 最近の履歴
- `/[locale]/scan`
  - カメラ起動
  - 撮影/ライブラリ選択
  - ヒント入力
- `/[locale]/results`
  - 食材識別結果
  - confidence
  - 候補名
  - レシピ一覧
  - 生成中表示
- `/[locale]/recipes`
  - レシピ探索
  - 検索
  - 履歴/一覧
- `/[locale]/recipes/[id]`
  - レシピ詳細
  - 材料スケール
  - 画像生成
  - 近隣店舗
- `/[locale]/history`
  - ゲスト履歴
- `/[locale]/settings`
  - 設定
- `/[locale]/signin`
  - サインイン画面。README上のMVPではユーザー管理はスコープ外なので、今後用/仮置きの可能性あり
