# 予実レビュー：差異の要因と着地見込みの例

**月次の予実を、要因と着地まで一度に。**

月次決算が締まった後の予実レビューを 1 つのアプリで回す、経営企画（FP&A）向けの業務アプリの例です。架空の家庭用品メーカー「藍凪生活用品株式会社」の管理会計の損益で、予算・実績・前年を同じ定義で並べ、営業利益の差異を 9 つの要因に分け、ML Functions の予測と部門の見込みで通期の着地を出し、経営会議向けのコメントを `AI_COMPLETE` で下書きします。Live 版は Snowflake App Runtime の上で動く Next.js アプリで、サンプル版は同じ画面をブラウザだけで動かします。

- **パックの説明ページ**: https://sfc-gh-hwatari.github.io/sfguide-fpa-review/
- **ブラウザで試す（アカウント不要）**: https://sfc-gh-hwatari.github.io/sfguide-fpa-review/try/
- **Live 版の手順**: [Live 版](#live-版)

![差異ブリッジ。営業利益の予算 1,970.3 百万円から実績 1,808.5 百万円まで、9 つの要因で積み上げたウォーターフォール](docs/images/bridge.jpg)

> **合成データ・説明用のロジックです。** 会社・部門・人名・委託先・数字は、すべてスクリプトで作った架空のものです。実在の企業・人物とは関係ありません。Snowflake の公式製品ではなく、Snowflake サポートの対象外です。
>
> **AI の出力はサンプルです。** サンプル版の差異のコメントと月次レポートは、Live 版の `AI_COMPLETE` で一度生成した結果を記録したもので、画面に「【サンプル】」と表示します。ブラウザでは生成しません。ML Functions の予測も Live 版で計算した結果を記録したものです。

## クレジット

元のデモはありません。データモデル・差異ブリッジ・着地の計算・画面・合成データは、作成者がこのパックのために作りました（Apache 2.0）。

## 画面（7 画面）

左のレールで決算月（4〜11月）と画面を選びます。ログインの画面はありません。承認する人は架空の経営企画の担当（山本 彩）で、「部門の見込み」の右上で部門長に切り替えると見込みを入力できます（Live 版も同じです）。

| 画面 | 中身 | Live 版で使う Snowflake の機能 |
| --- | --- | --- |
| サマリ `/` | 当月・累計・通期着地の切り替え、売上高・売上総利益・販管費・営業利益の予算差と前年差、月次の推移、差異の大きい科目×部門の上位 5 | ビュー `FIN.V_PL_PERIODS`・`V_PL_TREND`、`PLAN.V_LANDING_COMPONENTS` |
| 差異ブリッジ `/bridge/` | 営業利益の予算 → 実績のウォーターフォール（9 要因）、要因の計算式、要因の内訳 | ビュー `FIN.V_BRIDGE`・`V_BRIDGE_DETAIL` |
| 科目×部門 `/matrix/` | 12 科目 × 7 部門の差異のヒートマップ、部門の表と部門のコメント | `FIN.V_PL_PERIODS`、Cortex AI Functions（`AI_COMPLETE`） |
| 科目の詳細 `/accounts/[code]/` | 月次の予算・実績・前年、部門別・製品カテゴリ別・委託先別の内訳、ブリッジの要因、AI のコメントと「作り直す」 | `FIN.SALES_DETAIL`・`VENDOR_SPEND`、`AI_COMPLETE`（構造化出力） |
| 着地見込み `/forecast/` | 通期の着地（承認済みを反映／ML の予測だけ／提出済みも反映）、予測の幅、着地を動かしている科目×部門、損益の着地の表 | ML Functions（`SNOWFLAKE.ML.FORECAST`）、`PLAN.V_LANDING_COMPONENTS` |
| 部門の見込み `/submissions/` | 下書き・提出済み・差し戻し・承認のボード、見込みの詳細と ML の予測との差、承認・差し戻し、部門長の入力 | Snowflake Scripting（`PLAN.SAVE_SUBMISSION`・`REVIEW_SUBMISSION`・`RESET_SUBMISSIONS`） |
| 月次レポート `/report/` | 経営会議向けのコメントの下書き（概況・主な差異・着地見込み・確認したいこと）、元にした数字、Markdown でコピー | `AI_COMPLETE`（構造化出力）、`PLAN.V_AI_FACTS_REPORT` |

## サンプル版を手元で動かす

Node.js 22 が必要です。Snowflake のアカウントは使いません。

```bash
git clone https://github.com/sfc-gh-hwatari/sfguide-fpa-review
cd sfguide-fpa-review/fpa-review
npm ci
npm run dev:sample   # http://localhost:3413/sfguide-fpa-review/try/
```

GitHub Pages 用の静的ビルドを作り直すときは、`fpa-review/` で `npm run build:try` を実行します。結果は `docs/try/` と `docs/404.html` に出ます。GitHub Pages と同じ配信（404 の扱いを含む）で確かめるには、リポジトリ直下で `node tools/serve-pages.mjs docs sfguide-fpa-review 4413` を実行し、http://localhost:4413/sfguide-fpa-review/try/ を開きます。

検査とスクリーンショットは `tools/` にあります（Playwright）。上の `serve-pages.mjs` を動かしたまま実行します。

```bash
cd tools && npm install
node smoke.mjs                 # 7 画面。all screens clean になること
node deeplink.mjs              # 奥の画面の URL を直接開けること
node capture-screenshots.mjs   # docs/images/*.jpg（1440×900）
node facts.mjs                 # 説明ページと README に書いた数字
```

## サンプル版のしくみ

- **画面は Live 版と同じ**: 画面ごとに `app/<画面>/page.tsx`（Live 版）と `page.sample.tsx`（サンプル版）があり、どちらも `components/*-view.tsx` の同じ部品を表示します。サンプル版のビルドは `next.config.mjs` の `NEXT_PUBLIC_SAMPLE_MODE=1` の分岐（`output: "export"`、`pageExtensions: ["sample.tsx", "sample.ts"]`）で、Live 版の設定は変えていません。
- **API はブラウザ内で答える**: 画面は `fetch("/api/...")` でデータを取ります。サンプル版では `lib/sample/install.ts` が同じオリジンの `/api/*` を受け取り、`lib/sample/api.ts` が答えます。
- **答えは Live 版の記録**: `lib/sample/snapshot.json`（約 716 KB）は、`scripts/record-snapshot.mjs` が Live 版の開発サーバー（Snowflake に接続）の API を、画面が出せるすべての組み合わせ（決算月 4〜11月 × 当月・累計、科目、部門）で呼んで記録したものです。`RECORD_REDACT_USER` に自分の Snowflake のユーザー名を渡すと、記録から消して `<YOUR_USER>` に置き換えます。
- **AI の出力**: 記録した AI のコメントと月次レポートの先頭に、`lib/sample/api.ts` が「【サンプル】」を付けます。「作り直す」は、Live 版で一度作り直した結果（27 件）を 0.7〜1.2 秒待ってから返します。
- **書き込み**: 見込みの保存・提出・承認・差し戻しは、ブラウザのメモリ上の状態だけを変えます。着地の足し算は Live 版と同じ `lib/finance.ts` が行うので、承認すると着地見込みが同じ式で変わります。再読み込みで初期状態に戻ります。
- **データの作り直し**: `node data/generate.mjs` で CSV を作り直し（固定シード）、Live 版のセットアップを流してから `RECORD_REDACT_USER=<ユーザー名> npm run record`（Live 版の開発サーバーを `http://localhost:3513` で動かした状態）で記録を取り直します。筋書きと行数は [data/README.md](data/README.md) にあります。

## Live 版

### 前提条件

- アカウント: ML Functions・Cortex AI Functions・Snowflake App Runtime が使える Snowflake のアカウント。2026年12月に、SE のデモ用アカウント（AWS 東京）でセットアップからデプロイ・撤去まで確かめました
- ロール: `sql/00_setup.sql` は USERADMIN・SYSADMIN・ACCOUNTADMIN を使います（ACCOUNTADMIN は AI の権限の付与だけ）。`01`〜`06` は作られたロール `FPA_REVIEW_APP_ROLE` で動きます
- 機能: ML Functions（`SNOWFLAKE.ML.FORECAST`）、Cortex AI Functions（`AI_COMPLETE`、モデル claude-sonnet-4-5）、Snowflake Scripting、Snowflake App Runtime
- claude-sonnet-4-5 がリージョンにない場合は、[クロスリージョン推論](https://docs.snowflake.com/ja/user-guide/snowflake-cortex/cross-region-inference)（`CORTEX_ENABLED_CROSS_REGION`）の有効化が必要です
- App Runtime: `app.yml` の既定は Serverless のコンピュート（`compute_resource: SERVERLESS`、パブリックプレビュー。アカウントで有効になっている必要があります）。有効でないアカウントは、マネージドのコンピュート（一般提供）の target `managed` でデプロイします
- 手元の道具: Snowflake CLI（`snow app` が使える版）、Node.js 22
- 確かめた版: Snowflake CLI 3.33.0、Next.js 16.5、React 19.3、`@snowflake/sar-sdk` 0.1.0、`snowflake-sdk` 3.5（2026年12月）

### 手順

リポジトリ直下で、上から順に実行します（`<接続名>` は Snowflake CLI の接続）。

```bash
snow sql -c <接続名> -f sql/00_setup.sql     # ロール 2 つ・DB・ウェアハウス・権限
snow sql -c <接続名> -f sql/01_tables.sql    # テーブル。data/*.csv を PUT と COPY INTO で読み込む
snow sql -c <接続名> -f sql/02_views.sql     # 予実のビューと差異ブリッジ（最後に、要因の合計＝差異の確認）
snow sql -c <接続名> -f sql/03_forecast.sql  # ML Functions の FORECAST（29 系列、XSMALL で数分）
snow sql -c <接続名> -f sql/04_workflow.sql  # 見込みのワークフロー（Snowflake Scripting）と着地のビュー
snow sql -c <接続名> -f sql/05_ai.sql        # AI に渡す数字のビューと、コメントを作るプロシージャ
snow sql -c <接続名> -f sql/06_generate.sql  # AI のコメントを作り置き（AI_COMPLETE 約 27 回、数分）

cd fpa-review
snow app deploy -c <接続名> --role FPA_REVIEW_APP_ROLE                     # Serverless が使えるアカウント
snow app deploy --target managed -c <接続名> --role FPA_REVIEW_APP_ROLE    # Serverless が使えないアカウント

# 開ける人を決める（使う人に FPA_REVIEW_VIEWER を付ける）
snow sql -c <接続名> --role FPA_REVIEW_APP_ROLE -q "GRANT USAGE ON APPLICATION SERVICE FPA_REVIEW_DB.APP.FPA_REVIEW_APP TO ROLE FPA_REVIEW_VIEWER"
snow app open -c <接続名> --role FPA_REVIEW_APP_ROLE
```

デプロイせずに手元で Live 版を動かすときは、同じ接続で開発サーバーを起動します（Snowflake のデータを読みます）。

```bash
cd fpa-review
npm ci
SNOWFLAKE_CONNECTION_NAME=<接続名> SNOWFLAKE_ROLE=FPA_REVIEW_APP_ROLE SNOWFLAKE_WAREHOUSE=FPA_REVIEW_WH npm run dev   # http://localhost:3513/
```

### 作られるオブジェクト

| 種類 | 名前 | 作るもの |
| --- | --- | --- |
| ロール | `FPA_REVIEW_APP_ROLE`（データを持ち、アプリを動かす）、`FPA_REVIEW_VIEWER`（アプリを開ける） | `sql/00_setup.sql` |
| データベース・スキーマ | `FPA_REVIEW_DB`（`FIN`：実績・予算・マスタ・ビュー、`PLAN`：予測・見込み・AI のコメント、`APP`：アプリ） | `00`・`01` |
| ウェアハウス | `FPA_REVIEW_WH`（XSMALL、60 秒で自動停止、作成時は停止） | `00` |
| テーブル | `FIN.ACCOUNTS`・`DEPARTMENTS`・`SEGMENTS`・`PRODUCT_CATEGORIES`・`ACTUALS`・`BUDGET`・`SALES_DETAIL`・`FX_RATES`・`HEADCOUNT`・`VENDOR_SPEND`・`APP_CONFIG`、`PLAN.FORECAST_SUBMISSIONS`・`SUBMISSION_LOG`・`ML_FORECAST`・`ML_FORECAST_METRICS`・`AI_COMMENTARY` | `01`・`03`・`05` |
| ステージ・ファイル形式 | `FIN.SEED`、`FIN.CSV_FMT` | `01` |
| ビュー | `FIN.V_PL_MONTHLY`・`V_PL_PERIODS`・`V_PL_TREND`・`V_BRIDGE_DETAIL`・`V_BRIDGE` ほか、`PLAN.V_LANDING_COMPONENTS`・`V_LANDING`・`V_AI_FACTS_*` | `02`〜`05` |
| ML のモデル | `PLAN.PL_FORECAST`（`SNOWFLAKE.ML.FORECAST`） | `03` |
| プロシージャ・関数 | `PLAN.SAVE_SUBMISSION`・`REVIEW_SUBMISSION`・`RESET_SUBMISSIONS`・`GENERATE_COMMENTARY`、`PLAN.M`・`MON` | `04`・`05` |
| App Runtime のアプリ | `FPA_REVIEW_DB.APP.FPA_REVIEW_APP` と、その成果物のリポジトリ | `snow app deploy` |

### 最小権限

アプリは所有者の権限で動き、すべての問い合わせを `FPA_REVIEW_APP_ROLE` として実行します。このロールに付けるのは次だけです（`sql/00_setup.sql`）。

- ウェアハウス `FPA_REVIEW_WH` の USAGE
- `FPA_REVIEW_DB` の USAGE と CREATE SCHEMA（`FIN`・`PLAN` を作って持つ。ML のモデルも自分のスキーマに作るので、アカウント単位の権限は要りません）
- `FPA_REVIEW_DB.APP` の USAGE・CREATE APPLICATION SERVICE・CREATE ARTIFACT REPOSITORY・CREATE STAGE（`snow app deploy` がアプリ・成果物のリポジトリ・コードのステージを作るため）
- AI: `USE AI FUNCTION AI_COMPLETE`（関数単位の権限）、データベースロール `SNOWFLAKE.AI_FUNCTIONS_USER`、モデルのアプリケーションロール `SNOWFLAKE."CORTEX-MODEL-ROLE-CLAUDE-SONNET-4-5"`

`FPA_REVIEW_VIEWER` は、DB と `APP` スキーマの USAGE と、デプロイ後に付けるアプリの USAGE だけを持ちます。データのテーブルは読めません。画面からの入力（見込みの金額・理由・コメント）は、すべてバインド変数でプロシージャに渡します。アプリが DDL を流すことはありません。

### 費用と所要時間の目安

- 所要時間: セットアップ（`00`〜`06`）で 15〜25 分、デプロイで 5〜15 分
- 課金されるもの: `FPA_REVIEW_WH`（XSMALL）のクエリ、ML Functions の学習と予測（`03` で 1 回）、`AI_COMPLETE` のトークン（作り置きで約 27 回、「作り直す」1 回ごとに 1 回）、App Runtime のアプリが動いているあいだのコンピュート、ステージと成果物のストレージ
- **アプリは撤去するまで課金が続きます。** マネージドのコンピュートは止めるまで動き続け、Serverless は使われないと 1 時間で止まります。使い終わったら次の「撤去」を実行してください

### 撤去

```bash
snow sql -c <接続名> -f sql/cleanup.sql
```

アプリ・`FPA_REVIEW_DB`（テーブル・ビュー・ML のモデル・AI のコメントを含む）・`FPA_REVIEW_WH`・2 つのロールを消し、最後に `SHOW … LIKE 'FPA_REVIEW%'` で何も残っていないことを確かめます。ほかのオブジェクトには触れません。

## 既知の制限

- 確かめたアカウントでは Serverless のコンピュートが有効でなかったため、App Runtime へのデプロイはマネージドのコンピュート（target `managed`）で確かめました。Serverless の target（既定）でのデプロイは未確認です
- デプロイしたアプリはブラウザのサインインが要るため、画面は手元の `next dev`（Snowflake に接続、`FPA_REVIEW_APP_ROLE`）で確かめました。App Runtime ではアプリが RUNNING になり、サーバーが起動することまでを確かめています
- 部門長・経営企画の区別は画面の切り替えだけで、ロールや行アクセスポリシーで分けていません。実際に使うときは、部門ごとに見られる行と出せる見込みを権限で絞ってください
- 予測の幅は、月ごとの 80% 区間をそのまま足した目安です（月の間の相関を考えないので、通期の区間としては広めです）
- 差異ブリッジの「構成」と「原価率」はセグメント単位の予算の原価率で計算しています。製品別の標準原価がある会社では、その単価に置き換えると精度が上がります
- AI のコメントは計算済みの数字と部門の理由だけを渡して作りますが、言い回しや解釈を人が確かめてから使う前提です
- サンプル版の「作り直す」は、Live 版で一度作り直した結果を返すだけです。月次レポートの「作り直す」も同じです

## CoCo で自分のデータに合わせる

全体の進め方（段階ごとのプロンプトと確かめ方）は [BUILD-GUIDE.md](BUILD-GUIDE.md) にあります。

- 「自社の会計システムの試算表と予算のテーブルを、`FIN.ACTUALS` と `FIN.BUDGET` の形（月・科目・部門・セグメント・千円）に合わせるビューを作って」
- 「自社の管理会計の科目体系に合わせて `FIN.ACCOUNTS` を作り直し、差異ブリッジの要因（`V_BRIDGE_DETAIL`）を自社の費目で分けて」
- 「月次レポートの節立てと文体を、自社の経営会議の資料に合わせて `GENERATE_COMMENTARY` のプロンプトを直して」

## ディレクトリ構成

```text
sfguide-fpa-review/
├── README.md、BUILD-GUIDE.md、LICENSE
├── sql/               # Live 版のセットアップ（00〜06 を順に）と cleanup.sql
├── data/              # 合成データの生成スクリプト（generate.mjs）、CSV、README.md（シード・筋書き）
├── docs/              # GitHub Pages（説明ページ、スクリーンショット、try/ = サンプル版、404.html、DESIGN.md）
├── tools/             # 検査・スクリーンショット・数字の確認（Playwright）
└── fpa-review/        # Next.js アプリ（Snowflake App Runtime。app.yml）
    ├── app/           #   画面（page.tsx と page.sample.tsx）と API（app/api/**/route.ts）
    ├── components/    #   画面の部品（*-view.tsx）
    ├── lib/           #   SQL（sql.ts）、Snowflake への接続（snowflake.ts）、計算（finance.ts）
    ├── lib/sample/    #   サンプル版の API と記録（snapshot.json）
    └── scripts/       #   build-try.mjs、record-snapshot.mjs、write-404.mjs
```

## ライセンスと免責

[Apache License 2.0](LICENSE)。これは説明用の例で、現状のまま提供します。Snowflake の公式製品ではなく、Snowflake サポートの対象外です。データはすべて架空です。実際の会計データで使う前に、差異の定義と計算式を自社の管理会計の決まりと突き合わせ、見られる人の範囲と、AI の下書きを人が確かめてから使う手順を決めてください。

作成：Hiroki Watari（Snowflake）· 最終確認：2026年12月
