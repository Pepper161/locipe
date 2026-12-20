# 実装と運用の参照先

[README](../README.md) に環境構築と初期MVPの概要がある。動作を調べるときは、対象ブランチのコードとスキーマを開く。このページの参照先はローカルの `main`（`55c0204`）で確認した。

| 確認したいこと | 参照先 |
| --- | --- |
| 画面と要件 | [アプリ設計](app-design.md)・[詳細要件定義](詳細要件定義.md) |
| 写真から食材を特定する処理 | [食材識別API](../app/api/identify-ingredient/route.ts)・[食材と同義語の処理](../lib/ingredients.ts) |
| 既存レシピの検索と不足分の生成 | [検索API](../app/api/recipes/search/route.ts)・[生成API](../app/api/recipes/generate/route.ts)・[生成リクエストの状態管理](../lib/generation-request.ts) |
| 生成の待ち時間と重複排除を見直した経緯 | [2026年1月の改修記録](2026-01-23-db-fix-recipe-gen-speed.md) |
| 料理画像と近隣店舗 | [料理画像の生成API](../app/api/recipes/%5Bid%5D/generate-image/route.ts)・[店舗検索API](../app/api/supermarkets/route.ts) |
| テーブル・制約・初期データ | [Prismaスキーマ](../prisma/schema.prisma)・[マイグレーション](../prisma/migrations/)・[DBユースケース](db-usecase.md) |
| 手動での動作確認 | [P0スモークテスト](p0-smoke-test.md) |

`ui/scan-first-offline` にはスキャンと結果表示などの差分がある。再現時はブランチ名とコミットを記録する。

2026年8月時点の画面・API・DBの詳細は [実装の棚卸し](implementation-inventory-2026-08.md) にある。
