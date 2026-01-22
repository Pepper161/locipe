P0 Smoke Test (GenerationRequest)

1) 画像アップロード → 食材特定 → 4件のレシピ候補が返る
2) 同一食材で「追加生成」を2回実行 → GenerationRequestが再利用され、生成レシピがぶら下がる
3) レシピ詳細表示 → Cookpad風詳細が表示される
4) 人数切替（1→2→3）で分量が比例する
5) 画像生成ボタン → PENDING→READYへ遷移する
