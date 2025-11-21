# 実装スケジュール

## 1. 事前準備 (Day 1)
- Prisma スキーマ確定と `npx prisma migrate dev` の実行。
- `prisma/seed.ts` に食材・同義語・10件のレシピを登録し、`npm run db:seed` 相当のスクリプトを `package.json` に追記。
- `.env` を整備し、ローカル環境で Supabase/Neon 接続を確認。

## 2. Gemini 連携と画像アップロード (Day 2-3)
- `app/api/gemini/route.ts` で画像＋ヒントを受け付け、Gemini API へ送信する処理を実装。
- `lib/gemini.ts` にプロンプト組み立て関数を切り出し、同義語リストを渡して主要食材を特定。
- フロント側でアップロード UI（1 枚限定）、ヒント入力フォーム、送信時のローディング/エラー表示を実装。

## 3. レシピ検索と一覧表示 (Day 4)
- `lib/ingredients.ts` で `Ingredient.name` / `aliases` を検索し、`Recipe` を 4 件返すクエリを実装。
- `app/api/ingredients/route.ts` で Gemini 結果→DB照合→レシピ候補返却の API を構築。
- `app/(recipes)/results` でカード一覧 UI（4 件固定、画像＋概要＋辛さレベル表示）を作成。

## 4. レシピ詳細と人数スケール (Day 5)
- `app/api/recipes/[id]/route.ts` で詳細取得 API を実装し、`RecipeIngredient` 情報を付与。
- `app/(recipes)/[id]/page.tsx` で Cookpad 風詳細（ヒーロー画像、材料リスト、作り方）を描画。
- 人数切り替えボタンを実装し、`baseServings` を基準に分量を 1→2→3 人前へ動的換算。

## 5. QA とドキュメント (Day 6)
- 手動 E2E（アップロード→候補→詳細→人数切替→同義語検索）を実施し、軽微なバグを修正。
- `README.md` と `docs/app-design.md` にセットアップ手順・スクリーンショット・既知の制約を追記。
- `AGENTS.md` の該当箇所を最新仕様に合わせて微修正し、PR 作成。
