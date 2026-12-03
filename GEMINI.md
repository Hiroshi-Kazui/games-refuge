# REFUGE 開発ガイド（Antigravity コンテキスト最適化版）

Web 3D オープンワールド・アクション × 聖句サバイバルゲーム『REFUGE 〜嵐の夜、エホバの避難所へ〜』（Vite 6 / TypeScript 5 Strict / Three.js / Vitest 3）。
公開先: `https://hiroshi-kazui.github.io/games-refuge/`（`main` への push で GitHub Actions から自動デプロイ）。

## 必須コマンド

```powershell
npm test           # Vitest 単体テスト全実行（tests/*.test.ts）
npm run build      # tsc --noEmit && vite build（dist/ 出力）
npm run dev        # 開発サーバー起動
npm run preview    # 本番ビルドのプレビュー（--host 付き）
```

## ディレクトリ構成マップ

- `index.html` — 全画面レイアウト（タイトル / プロローグ / HUD / エンディング動画 / リザルト / モーダル）＋ OGP
- `src/main.ts` — アプリ起動・アセット読込・URL パラメータ（`?blessing=...&from=...`）解析
- `src/core/` — DOM・Three.js 非依存の純粋ロジック（`types`, `controls`, `combat`, `deck`, `exploration`, `sanctuary`, `blessing`, `storage`）
- `src/data/` — 静的マスタ（`attributes`, `scriptures` 全 20 句, `stages`）
- `src/engine/` — 進行・入力・AI・音響・カットイン（`gameEngine`, `input`, `enemyAI`, `audio`, `cutin`, `renderer`）
- `src/engine/scene3d/` — Three.js 3D 描画層（`renderer3d`, `environment`, `models`, `types3d`）
- `src/ui/` — DOM UI（`hud`, `screens`, `codex`, `share`）
- `src/styles/main.css` — 全スタイル（モバイル縦画面基準 ＋ `@media (min-width: 768px)` で PC 拡張）
- `tests/` — `src/core/` 向け Vitest 単体テスト
- `public/` — 静的配信アセット（`ogp.jpg`, `assets/`, `media/intro.mp4`, `media/ending.mp4`）
- `.github/workflows/deploy-pages.yml` — GitHub Pages 自動テスト＆デプロイ
- `docs/verification-and-assets.md` — **必要時のみ読む**実機 WebGL 検証・動画/画像加工手順（Progressive Disclosure）

## プロジェクト固有の制約・落とし穴（コードからは自明でない仕様）

1. **聖句と表記ルール**:
   - 聖句はすべて **JW.org 掲載の新世界訳聖書（2019 年改訂版）** に統一し、神の名は「エホバ」を使う。
   - **禁則語**: 「御言葉」「み言葉」はソース・HTML・ドキュメントのどこにも一切使用しない（変更後に検索で 0 件確認すること）。
2. **サブパス配信（`base: './'`）**:
   - GitHub Pages の `/games-refuge/` 配下で動作するため、HTML/JS のアセット参照は必ず `./assets/...`・`./media/...` を使う。
   - CSS 内の `url("/assets/...")` はサブパス環境で 404 になるため禁止（背景画像は `index.html` 側で `./` 相対パス指定）。
   - ただし LINE OGP 用メタタグ（`og:image` / `og:url` / `twitter:image`）のみクローラー対策で絶対 URL を維持する。
3. **3D 座標系と操作仕様**:
   - `PlayerState.x / y` が Three.js のワールド `(X, Z)` に対応。`yaw = 0` が北（`-Z`）、正方向が右旋回、高さは `jumpHeight`。
   - 操作は「左右で向き変更・上で前進・下でジャンプ・Space で回避」。ミニマップは `-player.yaw` のヘディングアップ回転。
4. **純粋ロジック分離とテスト**:
   - 戦闘・手札・探索・移動物理などの計算は `src/core/` に純粋関数として置き、`tests/` に単体テストを追加する。
5. **素材・動画の扱い**:
   - `sample/` は未圧縮の元素材置き場（`.gitignore` 除外）。本番反映する画像・動画は最適化して `public/` へ配置し、ブラウザキャッシュが残る動画差し替え時は `index.html` のクエリ（`?v=N`）も更新する。

## コンテキスト節約・運用ルール

### 1. 読む前に検索する（Read Only What You Need）
- `read_file` を呼ぶ前に、文字列検索・シンボル検索で対象ファイルと正確な行番号を特定し、`StartLine` / `EndLine` を指定して必要な範囲だけ読む。
- 以下の大型ソースファイルは **丸読み禁止**（必ず検索して該当メソッド範囲のみ読む）：
  - `src/styles/main.css` (1,494 行) / `src/engine/scene3d/renderer3d.ts` (1,242 行) / `src/engine/gameEngine.ts` (1,233 行) / `src/engine/audio.ts` (1,115 行) / `src/engine/scene3d/environment.ts` (966 行) / `src/ui/screens.ts` (728 行) / `src/engine/cutin.ts` (708 行)

### 2. 探索・読み込み禁止（除外対象）
以下のディレクトリ・ファイルは検索対象・読み込み対象から常に除外し、絶対に開かない：
- `node_modules/`（78 MB超・依存パッケージ）
- `dist/`（ビルド生成物）
- `.git/`（Git 内部オブジェクト）
- `sample/`（未圧縮の元素材）
- `package-lock.json`（1,685 行のロックファイル）
- `public/media/*`・`public/assets/*`（画像・動画バイナリ。目視確認が必要な場合のみ対象単体を指定）

### 3. サブエージェント委譲と要約原則
- 広範なコードベース横断調査、複数ファイル比較、ドキュメント調査、長大なログ解析は `invoke_subagent`（読み取り専用の `research` サブエージェント優先）に委譲する。
- サブエージェントには「50 ファイル読んでも 10 行以内の結論要約のみ返す」よう明示し、生のファイル内容や長大なダンプをメイン会話へ持ち込まない。

### 4. 1 セッション 1 タスク ＆ `/compact`
- 1 会話につき 1 機能・1 改修を原則とし、無関係な作業へ移るときは新しい会話を開始する。
- 複数ステップにわたる長い作業が折り返しを過ぎたら `/compact` の実行を推奨・活用し、古いツール出力の持ち越しを防ぐ。

### 5. モデル使い分け（Model Routing）
作業の難易度に応じてモデル（およびサブエージェントの `Model` 引数）を使い分ける：
- **`flash_lite` / `flash`**: リネーム、単純な文字列・シンボル検索、フォーマット修正、軽量調査
- **標準（`inherit`）**: 日常的な UI/ゲーム実装、単体テスト作成、通常のバグ修正
- **`pro`**: アーキテクチャ設計、難解な 3D/物理デバッグ、複雑な実装計画の立案

### 6. コードで事前フィルタリング（Filter With Code）
- 大量データ（ビルドログ、検索結果、計測一覧、JSON/表データ）を直接出力させず、PowerShell / Python のワンライナーで集計・絞り込みしたサマリーだけを会話へ返す。

### 7. ツール・知識はオンデマンド（Tools On Demand）
- 本リポジトリで使わないグローバル MCP・プラグイン（Canva、Google Workspace 群など）は無効化を推奨。
- 詳細な実機検証・動画加工手順が必要なときだけ `docs/verification-and-assets.md` を読む。
