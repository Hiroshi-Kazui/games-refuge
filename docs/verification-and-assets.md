# 検証・アセット加工・デプロイ詳細ガイド（オンデマンド参照）

> このファイルは毎セッション自動読み込みされません。Headless Chrome での WebGL 実機検証や画像・動画アセットの加工を行う作業時のみ参照してください。

## 1. WebGL 実機検証（Headless Chrome / SwiftShader）

Windows 環境の Headless Chrome で Three.js WebGL を正常に描画・撮影するには、`--disable-gpu` ではなく以下のフラグを使用する。

```text
--headless=new
--use-gl=angle
--use-angle=swiftshader
--enable-unsafe-swiftshader
--ignore-gpu-blocklist
--autoplay-policy=no-user-gesture-required
```

- 配信テスト時は GitHub Pages の本番サブパス（`/games-refuge/` 等）を模した静的 HTTP サーバー経由で起動し、コンソールエラー 0 件・HTTP 4xx/5xx 0 件・縦スクロール溢れなし（`overflowY === false`）を確認する。
- 確認する解像度：スマホ縦画面 `390×844`（DPR 2）および PC ワイド `1280×720`（DPR 1）。

## 2. 動画・画像アセットの Web 最適化基準

- **動画（`public/media/*.mp4`）**: H.264 (`libx264`, `yuv420p`, `bt709`) + AAC 128kbps、解像度 `960×540`、`24fps`、`-movflags +faststart` を付与してスマホ LINE 内ブラウザでの即時再生を保証する。
- **透過スプライト（`public/assets/*.png`）**: `#00FF00` 単色背景で生成後、4 辺フラッドフィル＋内部ポケット抜き＋緑スピル除去＋オートトリムで緑フリンジ 0 の透過 PNG を出力する。
- **キャッシュ対策**: `public/media/ending.mp4` を差し替えた場合は `index.html` の `src="./media/ending.mp4?v=N"` のバージョン番号をインクリメントする。

## 3. 表記・禁則語チェック

```powershell
Select-String -Path "src\**\*.ts","index.html","README.md" -Pattern "御言葉|み言葉" | Measure-Object | Select-Object -ExpandProperty Count
```

結果が `0` であることをコミット前に確認する。

## 4. GitHub Pages デプロイ確認

- `.github/workflows/deploy-pages.yml` が `main` ブランチへの push 時に `npm ci` → `npm test` → `npm run build` → Pages デプロイを自動実行する。
- デプロイ完了後、`https://hiroshi-kazui.github.io/games-refuge/`・`ogp.jpg`・`media/ending.mp4` が HTTP 200 で返ることを確認する。
