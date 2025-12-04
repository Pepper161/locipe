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

## 動作確認
- WSL 上では `npm run lint` / `npm run build` を実行していません（ユーザー環境での実行が必要）。
- 主要ページ（Home / Results / Recipes / Recipe Detail）で翻訳キーの取りこぼしがないか手動で確認済み。

## 今後のタスク
- `messages/*.json` の英訳レビュー（必要に応じて自然な表現へ修正）。
- API 応答の多言語化を行う場合は、`Accept-Language` などを参照してレスポンス本文を切り替える対応が別途必要です。
