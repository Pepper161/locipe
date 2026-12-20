# Locipe (Local + Recipe)

実装・設計・運用資料は[実装と運用の参照先](docs/implementation-reference.md)から開く。

## Environment Variables (Required)
- `DATABASE_URL` (Prisma schema connection string)
- `GOOGLE_GEMINI_API_KEY` (ingredient identification + draft generation)

## Environment Variables (Optional)
- `locipe_POSTGRES_URL_NON_POOLING` (direct DB connection)
- `GEMINI_MODEL` (defaults to `gemini-2.5-flash`)
- `IMAGEN_MODEL` (defaults to `gemini-2.5-flash-image`)
- `IMAGEN_FALLBACK_MODEL` (optional fallback)
- `IMAGEN_API_KEY` (falls back to `GOOGLE_GEMINI_API_KEY` if empty)
- `BLOB_READ_WRITE_TOKEN` (missing -> placeholder image URL)
- `GOOGLE_MAPS_API_KEY` (supermarket search)
- `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` (map rendering)
- `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID` (optional map styling)
- `PRISMA_MIGRATE_SKIP_SHADOW_DATABASE` / `SHADOW_DATABASE_URL` (migrate options)

海外移住者向けに、見慣れない食材の写真を撮るとローカル料理のレシピを提案してくれるアプリ

## 🎯 コンセプト

使い方がわからない食材でも、写真を撮るとレシピが提案されてローカルフードが作れるようになる

## 🚀 技術スタック

- **フロントエンド & バックエンド**: Next.js 15 (App Router)
- **データベース**: PostgreSQL (Supabase / Neon)
- **ORM**: Prisma
- **AI**: Google Gemini API
- **スタイリング**: Tailwind CSS
- **言語**: TypeScript

## 📋 セットアップ

### 1. 依存関係のインストール

```bash
npm install
```

### 2. 環境変数の設定

`.env.example` を `.env` にコピーして、必要な値を設定してください：

```bash
cp .env.example .env
```

設定が必要な環境変数：
- `locipe_POSTGRES_URL_NON_POOLING`: Prismaマイグレーション用のPostgreSQL接続URL（Direct connection/5432）
- `GOOGLE_GEMINI_API_KEY`: Gemini APIキー（[こちら](https://makersuite.google.com/app/apikey)から取得）
- `GEMINI_MODEL`（任意）: 使用する Gemini モデル名。未設定の場合は `gemini-2.5-flash` を利用します。

### 3. データベースのセットアップ

```bash
# Prismaマイグレーションを実行
npx prisma migrate dev --name init

# サンプルデータを投入
npm run db:seed

# Prisma Clientを生成（必要に応じて）
npx prisma generate
```

### 4. 開発サーバーの起動

```bash
npm run dev
```

ブラウザで [http://localhost:3000](http://localhost:3000) を開いてください。

## 📁 プロジェクト構成

```
locipe/
├── app/                    # Next.js App Router
│   ├── api/               # API Routes
│   │   ├── identify-ingredient/ # 食材識別API（Gemini利用）
│   │   ├── ingredients/  # 食材関連API
│   │   └── recipes/      # レシピ関連API
│   └── ...
├── components/            # Reactコンポーネント
│   └── ui/               # UIコンポーネント
├── lib/                  # ユーティリティ・ヘルパー
│   ├── prisma.ts        # Prismaクライアント
│   └── types.ts         # TypeScript型定義
├── prisma/              # Prismaスキーマ
│   └── schema.prisma
├── public/              # 静的ファイル
│   └── images/
└── docs/                # ドキュメント
    └── app-design.md    # アプリ設計書
```

## 🎨 主な機能（MVP）

1. **食材の特定**
   - 写真アップロード
   - Gemini AIによる食材識別
   - ユーザーヒント入力（色、形など）

2. **レシピ提案**
   - 食材から4つのローカル料理を提案
   - 写真付きで表示

3. **レシピ詳細**
   - 材料リスト
   - 調理手順
   - 人数調整機能（1人前 → 2人前 → 3人前）

## 📝 開発用コマンド

```bash
# 開発サーバー起動
npm run dev

# ビルド
npm run build

# 本番環境で起動
npm start

# Prisma Studio（DBビューア）起動
npx prisma studio

# Prismaマイグレーション
npx prisma migrate dev

# Reset database (drops and re-seeds)
npx prisma migrate reset
```

## 🌐 多言語対応

- 既定の表示は英語で、URL に `/ja` を付けると日本語版を表示できます（例: `/ja/results`）。
- 画面右上の言語切替ボタンから、どのページでも英語/日本語を即時に変更できます。
- 文言は `messages/en.json` / `messages/ja.json` で管理しているため、翻訳の追加や調整はこのファイルを編集してください。

## 🔮 将来の展開

- レシピのお気に入り機能
- ローカル料理一覧
- 代替食材の提案
- アレルギー・ハラル対応
- 料理の種類フィルター（スープ、炒め物、揚げ物）
- 辛さレベル表示
- ユーザー投稿レシピ

## 📄 ライセンス

MIT
