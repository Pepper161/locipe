# 2026-01-23 DB修正＋レシピ生成速度改善の総括（ローカル動作確認済み）

## 背景 / 目的
- 体感 3〜5秒（遅くても10秒以内）で結果画面に到達させる  
- 生成中でもユーザーが待てる体験を提供  
- レシピ重複や生成失敗の原因を潰し、運用上の再発を防止  

---

## 以前のボトルネック
- `/api/identify-ingredient` がレシピ生成を同期的に待つ構造  
  AI生成が遅いとAPIレスポンスが重くなり、結果ページ到達が不安定（4〜5秒以上になりやすい）  
- DB側の「同一食材 + 同名レシピ」重複防止が弱い  
  生成の度に重複が溜まる可能性  
- Geminiの `responseSchema` 指定がSDK/モデル仕様と不一致で400（生成全滅）  
  `additionalProperties` / `union type` 等が原因でリクエストが弾かれる  

---

## 対応内容（設計としての解決）

### A. DB重複防止（仕組みで止める）
- Recipe に `normalizedTitle` を追加  
- `(generationIngredientId, normalizedTitle)` をユニーク制約に設定  
- 生成時に `titleEn` を正規化して `normalizedTitle` に保存  
- ユニーク違反（P2002）時は既存レシピを返して重複生成を回避  
- マイグレーション/seed側でも `normalizedTitle` が空にならないフォールバックを実装  
- **健全性チェック結果**  
  - `normalizedTitle=''`  0件  
  - ユニーク重複  0件  

### B. 生成品質ガード（repair暴走防止）
- repair後に以下が勝手に変わる場合は `repair_failed` で停止（diff guard）  
  - 材料数  
  - 材料名（多重集合）  
  - 手順数  
  - タイトル  
- 量の妥当性（上限/単位）をチェック  
- STRICT時の単位を絞り込み  
- 壊れた修正の混入を抑制、失敗理由をログに残す  
- **追加の軽微緩和**  
  - `150g` / `5 leaves` / `1かけ` / `pinch` などを許容するよう数量パースを拡張  

### C. 速度改善（生成をレスポンスから切り離す）
- `/api/identify-ingredient` のレシピ生成を `after()` に移し、即レス化  
- レスポンスに `ingredientId` / `generationPending` を追加  
- `/results` はClientで最大10秒ポーリングして自動差し替え  
  - `GET /api/recipes?ingredientId=...` を最小追加  
  - 2秒間隔  最大5回  
  - 増えたら自動更新、増えなければタイムアウト文言  
- 「すぐ結果画面へ」＋「あとから増える」を実現  

### D. Geminiスキーマ問題の修正（400全滅対策）
- `responseSchema` をGeminiが受け付ける形式（OpenAPI系サブセット想定）に修正  
  - `additionalProperties` 削除  
  - `nullable` 対応  
  - 非対応制約を外す  
- `responseSchema` が原因で弾かれた場合のみ、1回だけ schema無しで再試行する保険を追加  
- 以前の `response_schema` 起因400で生成が止まる問題は復旧  

---

## 現状
- DBの重複対策健全性チェック  OK  
- 速度改善（即レス + 最大10秒自動更新）  導線実装済み  
- Geminiのスキーマ400対策  反映済み  
- 生成の数量バリデーション緩和により成功率改善  

---

## 補足
- Next.js 16.1.4 では `after()` はデフォルトで利用可能。`next.config.ts` の experimental 設定は不要。  
