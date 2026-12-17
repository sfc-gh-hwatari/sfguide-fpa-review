# 予実レビュー：しくみと作り直し方（BUILD-GUIDE）

このパックのしくみを理解し、自社のデータに合わせて作り直す人のための文書です。動かし方（前提条件・手順・作られる
オブジェクト・費用・撤去）は [README](README.md#live-版) に、合成データの筋書きは [data/README.md](data/README.md) にあります。

## 1. 成果と使う人

月次決算が締まった翌朝から経営会議までの予実レビューを、同じ定義の数字で回せるようにします。

| 使う人 | いつ | 下す判断 | 使う画面 |
| --- | --- | --- | --- |
| 経営企画（FP&A） | 締めた翌朝〜経営会議の前 | どの差異を部門に聞くか、部門の見込みを承認するか差し戻すか、会議で何を話すか | サマリ、差異ブリッジ、科目×部門、部門の見込み、月次レポート |
| 部門長 | 経営企画から問い合わせが来たとき | 残りの月の見込みをいくらにするか、理由をどう書くか | 科目の詳細、部門の見込み（部門長） |
| CFO・経営層 | 経営会議 | 通期の着地をどう見るか、どの打ち手で戻すか | サマリ（通期着地）、着地見込み、月次レポート |

## 2. アーキテクチャ

```mermaid
flowchart LR
  subgraph SRC["元のデータ（このパックでは data/*.csv）"]
    GL["試算表・予算<br>（月×科目×部門×セグメント）"]
    SD["販売明細・為替・人数<br>委託先別・媒体別の費用"]
  end
  subgraph SF["Snowflake（FPA_REVIEW_DB）"]
    FIN["FIN のテーブル"]
    V["ビュー<br>V_PL_PERIODS・V_BRIDGE"]
    ML["ML Functions<br>PLAN.PL_FORECAST → ML_FORECAST"]
    WF["Snowflake Scripting<br>SAVE / REVIEW_SUBMISSION"]
    SUB["PLAN.FORECAST_SUBMISSIONS<br>SUBMISSION_LOG"]
    AI["AI_COMPLETE<br>GENERATE_COMMENTARY → AI_COMMENTARY"]
  end
  subgraph APP["Snowflake App Runtime"]
    NX["Next.js（所有者の権限：FPA_REVIEW_APP_ROLE）<br>lib/finance.ts が着地を足し算"]
  end
  GL --> FIN
  SD --> FIN
  FIN --> V
  FIN --> ML
  V --> AI
  ML --> AI
  SUB --> AI
  WF --> SUB
  V --> NX
  ML --> NX
  SUB --> NX
  AI --> NX
  NX -- "バインド変数で CALL" --> WF
  NX -- "作り直す" --> AI
  U["経営企画・部門長<br>（FPA_REVIEW_VIEWER）"] --> NX
```

| Snowflake の機能 | 使っている場所 | 何をするか |
| --- | --- | --- |
| テーブル・ビュー（SQL） | `sql/01_tables.sql`、`sql/02_views.sql` | 予算・実績・前年を同じ定義で並べ（`V_PL_PERIODS`）、営業利益の差異を 9 要因に分ける（`V_BRIDGE_DETAIL`・`V_BRIDGE`） |
| ML Functions（`SNOWFLAKE.ML.FORECAST`） | `sql/03_forecast.sql` | 科目 × 部門の 29 系列を 44 か月の実績から学習し、12〜3月を 80% の予測区間つきで予測。交差検証の誤差を `ML_FORECAST_METRICS` に残す |
| Snowflake Scripting | `sql/04_workflow.sql` | 見込みの保存・提出・承認・差し戻し。状態の遷移を確かめ、履歴を `SUBMISSION_LOG` に書く |
| Cortex AI Functions（`AI_COMPLETE`） | `sql/05_ai.sql`、`sql/06_generate.sql` | 計算済みの数字（`V_AI_FACTS_*`）と部門の理由だけを JSON で渡し、構造化出力でコメントと月次レポートを作る |
| Snowflake App Runtime | `fpa-review/app.yml` | Next.js アプリを配る。アプリはオーナーのロールで問い合わせ、閲覧者には USAGE だけを付ける |

ガバナンスのしかた:

- **所有者の権限で問い合わせる**: アプリの問い合わせはすべて `FPA_REVIEW_APP_ROLE` で動きます。閲覧者のロール `FPA_REVIEW_VIEWER` はアプリの USAGE だけを持ち、テーブルを直接は読めません
- **入力はバインド変数で**: 画面からの月・科目・部門・金額・理由・コメントは、`lib/sql.ts` の SQL にバインド変数で渡します。SQL の文に入る識別子はコードの定数（`FPA_REVIEW_DB`）だけで、要求から来る値を文字列として連結しません。アプリが DDL を流すことはありません
- **AI に渡すものを絞る**: プロンプトには、ビューで計算した数字と部門が書いた理由だけを入れます。モデルには「渡した数字だけを引用し、渡した要因以外を原因にしない」と指示しています
- **実データで使うときに足すもの**: 部門ごとに見られる行を絞る行アクセスポリシー、承認できる人をロールで決めること（今は画面の切り替えだけ）、AI の下書きを人が確かめてから資料に使う手順

## 3. 指標

金額はテーブルでは千円、画面では百万円（小数第 1 位）。「合成データでは」の列は 2026年4〜11月の累計です。

| 指標 | 定義 | 計算式（コードのとおり） | 元 | 画面 | 合成データでは |
| --- | --- | --- | --- | --- | --- |
| 差異・有利差異 | 実績と予算の差。有利差異は営業利益に効く向きにそろえた差 | `VARIANCE = ACTUAL - BUDGET`、`FAVORABLE = VARIANCE * IFF(ACCOUNT_TYPE IN ('REVENUE','PROFIT'), 1, -1)` | `FIN.V_PL_PERIODS` | 全画面 | 営業利益 1,808.5 − 1,970.3 = △161.8 |
| 差異率 | 予算に対する差異の割合 | `(ACTUAL - BUDGET) / ABS(BUDGET)` | `FIN.V_PL_PERIODS` | サマリ、月次レポート | 営業利益 △8.2% |
| 売上数量 | 数量の差を、予算の平均単価と予算の粗利率で利益に直したもの | `(Va - Vb) * (ΣSb / ΣVb) * (1 - r_s)`（セグメントごと） | `FIN.V_BRIDGE_DETAIL`（`VOLUME`） | 差異ブリッジ | △40.2（新シリーズの発売のずれ） |
| 構成 | 数量の内訳（製品の組み合わせ）が予算と違うことによる差 | `((S_FLEX - Sb) - (Va - Vb) * ΣSb / ΣVb) * (1 - r_s)`、`S_FLEX = Va * Pb * Fb` | 同（`MIX`） | 差異ブリッジ | △36.8 |
| 売上単価 | 実際の数量で、単価だけを実績にした差 | `S_PFX - S_FLEX`、`S_PFX = Va * Pa * Fb` | 同（`PRICE`） | 差異ブリッジ | +87.1（10月の値上げ +3%） |
| 為替 | 海外の売上を、予算レートと実績レートで換算した差 | `Sa - S_PFX`（`SEGMENT_CODE = 'INTL'`） | 同（`FX`） | 差異ブリッジ | +107.9（予算 145 円、実績 148.6〜155.3 円） |
| 原価率 | 実際の数量での予算の原価と、実績の原価の差 | `-(Σ CA - Σ S_FLEX * r_{s,a})`（原価の科目ごと） | 同（`COST_RATE`） | 差異ブリッジ、科目の詳細 | △234.9（うち材料費 △203.5。樹脂 +4%） |
| 物流費・広告宣伝費・人件費 | その科目の差（費用なので符号を反転） | `-(ACTUAL - BUDGET)`（委託先・媒体・部門ごと） | 同（`LOGISTICS`・`ADVERTISING`・`PERSONNEL`） | 差異ブリッジ、科目の詳細 | △26.6・△71.6・+51.2 |
| その他 | 残りの販管費と、千円に丸めた端数 | `営業利益の差異 - 上の 8 要因の合計` | 同（`OTHER`） | 差異ブリッジ | +2.1 |
| 着地 | 通期の見込み | `YTD 実績 + Σ 残りの月（承認済みの見込み、なければ ML の予測、なければ予算）`（`leafLandings`・`lineLandings`） | `PLAN.V_LANDING_COMPONENTS` → `lib/finance.ts`（SQL では `PLAN.V_LANDING`） | サマリ（通期着地）、着地見込み、部門の見込み | 営業利益 2,986.4（予算 3,293.9、△307.5）。ML の予測だけなら 2,846.5 |
| 予測の幅 | 着地の上下の目安 | `YTD 実績 + Σ 下限 〜 YTD 実績 + Σ 上限`（月ごとの 80% 区間。費用の科目は上下を入れ替えて利益に足す） | 同 | 着地見込み | 営業利益 2,662.2〜3,304.5 |
| 見込みの影響 | 見込みを承認すると、ML の予測に比べて営業利益がいくら動くか | `Σ (見込み - (ML の予測 ?? 予算)) * goodSign(科目)`（`submissionEffect`） | `lib/finance.ts` | 部門の見込み、着地見込み | S01 +357.2、S02 △134.1、S04 △66.7 |
| 予測の誤差 | ML の予測の、学習データの外での誤差 | `SHOW_EVALUATION_METRICS()` の MAPE（`n_splits = 2`、`test_size = 4`）の系列平均 | `PLAN.ML_FORECAST_METRICS` | 着地見込み | 2.9%（29 系列） |

記号: `Va`/`Vb` 実績・予算の数量、`Sa`/`Sb` 実績・予算の売上、`Pa`/`Pb` 実績・予算の単価、`Fb` 予算の為替、`r_s` セグメントの予算の原価率、`r_{s,a}` 原価の科目ごとの予算の原価率、`CA` 実績の原価。ブリッジの要因は千円に丸め、端数は「その他」が受けるので、9 要因の合計は営業利益の差異と必ず一致します（`sql/02_views.sql` の最後の確認クエリが 0 行になること）。

## 4. CoCo で作り直す

段階ごとに、CoCo へのプロンプトの例と、できたことの確かめ方を書きます。

| 段階 | CoCo へのプロンプトの例 | 確かめ方 |
| --- | --- | --- |
| 1. パックを理解する | 「`sql/02_views.sql` の差異ブリッジの式を、`data/README.md` の筋書きと突き合わせて説明して」 | 差異ブリッジの 9 要因の値が、説明と同じ符号・大きさになる |
| 2. そのままデプロイする | 「README の Live 版の手順を、自分の接続 `<接続名>` で上から実行して。Serverless が使えなければ target `managed` で」 | `SHOW APPLICATION SERVICES IN SCHEMA FPA_REVIEW_DB.APP` が RUNNING。画面の営業利益が 1,808.5 |
| 3. 自社データを対応させる | 「自社の試算表 `<DB>.<SCHEMA>.<TABLE>` と予算を、`FIN.ACTUALS` と `FIN.BUDGET` の形（月・科目・部門・セグメント・千円）に合わせるビューを作って。部門と科目のマスタも作って」 | `V_PL_PERIODS` の全社の売上高・営業利益が、会計システムの月次の帳票と一致する |
| 4. 指標と画面を合わせる | 「自社の管理会計の科目体系に合わせて `FIN.ACCOUNTS` を作り直し、差異ブリッジの要因を自社の費目で分けて。標準原価があれば原価率の式をそれに置き換えて」 | `02_views.sql` の最後の確認クエリが 0 行（要因の合計 ＝ 差異）。経営企画がふだん説明に使う要因と名前がそろう |
| 5. 予測と AI を合わせる | 「ML Functions の予測の系列を科目 × 部門から科目 × セグメントに変えて、誤差を比べて」「月次レポートの節立てと文体を自社の経営会議の資料に合わせて `GENERATE_COMMENTARY` のプロンプトを直して」 | `ML_FORECAST_METRICS` の MAPE が悪くならない。AI の下書きに、渡した数字以外の数字が出てこない |
| 6. ガバナンスを強める | 「部門長が自部門の行だけを見られる行アクセスポリシーを `FIN.ACTUALS` などに付けて、アプリを呼び出し元の権限で問い合わせる形にする方法を説明して」 | 部門長のロールで開くと、自部門の行だけが出る |
| 7. 検証する | 「`tools/smoke.mjs` と同じ要領で、Live 版の全画面にエラーが出ないことを確かめるスクリプトを書いて」 | 全画面でエラーがなく、下の「検証」の突き合わせが合う |

## 5. 自社データの対応表

指標と画面が使う列だけを挙げます。

| パックのテーブル・列 | 意味 | 自社の元データ（例） | 備考 |
| --- | --- | --- | --- |
| `FIN.ACTUALS`（`MONTH`・`ACCOUNT_CODE`・`DEPT_CODE`・`SEGMENT_CODE`・`AMOUNT`） | 月 × 科目 × 部門 × セグメントの実績（千円） | 会計システムの試算表・部門別損益 | 月は月初日。費用は正の数 |
| `FIN.BUDGET`（同じ列） | 予算 | 予算管理システム・Excel の予算表 | 年度の 12 か月分 |
| `FIN.ACCOUNTS`（`ACCOUNT_CODE`・`PARENT_CODE`・`ACCOUNT_TYPE`） | 科目の階層と種類（`REVENUE`・`COST`・`SUBTOTAL_COST`・`PROFIT`） | 管理会計の科目体系 | 有利・不利の符号は `ACCOUNT_TYPE` で決まる |
| `FIN.DEPARTMENTS`（`DEPT_CODE`・`DEPT_NAME`・`MANAGER`） | 部門と部門長 | 組織マスタ | |
| `FIN.SALES_DETAIL`（`SCENARIO`・`SEGMENT_CODE`・`CATEGORY_CODE`・`VOLUME`・`UNIT_PRICE`・`FX_RATE`・`SALES_AMOUNT`） | 製品カテゴリ別の数量・単価・為替（実績と予算） | 販売管理システム・販売計画 | 売上数量・構成・単価・為替の要因に使う |
| `FIN.FX_RATES` | 月平均の為替（実績）と予算レート | 財務の為替レート表 | |
| `FIN.VENDOR_SPEND`（`ACCOUNT_CODE`・`VENDOR`・`AMOUNT`） | 費用の科目の取引先・媒体別の内訳 | 支払明細・購買データ | 物流費・広告宣伝費の内訳に使う |
| `FIN.HEADCOUNT` | 部門別の人数（実績と予算） | 人事システム | 人件費の説明に使う |
| `FIN.APP_CONFIG`（`AS_OF`・`FY_START`・`LAST_CLOSED`・`BUDGET_FX`） | 基準日・期首・締めた最後の月・予算レート | — | 毎月の締めで `LAST_CLOSED` を進める |
| `PLAN.FORECAST_SUBMISSIONS` | 部門の見込み（残りの月の金額・理由・状態） | 部門の見込みの Excel | アプリから入力する |

## 6. 検証

人が頼る前に、すでに信頼している数字と突き合わせます。

- **合計の一致**: `V_PL_PERIODS` の全社（`DEPT_CODE = 'ALL'`）の売上高・売上総利益・営業利益が、会計システムの月次の帳票と月ごとに一致すること。部門の合計が全社と一致すること
- **ブリッジの一致**: `sql/02_views.sql` の最後の確認クエリ（要因の合計 ≠ 差異の期間）が 0 行であること。「その他」が大きいときは、要因に入っていない費目を見直す
- **要因の妥当さ**: 値上げ・為替・原材料の値上がりなど、経営企画がすでに知っている出来事が、差異ブリッジの該当する要因に出ること（合成データでは、売上単価 +87.1・為替 +107.9・原価率 △234.9）
- **予測の誤差**: `PLAN.ML_FORECAST_METRICS` の MAPE を系列ごとに見て、誤差の大きい系列は部門の見込みを優先する運用にする。過去の月で予測を作り直し、実績と比べる
- **AI の下書き**: コメントに出てくる数字が、画面の「元にした数字」と一致すること。渡していない原因が書かれていないこと。資料に使う前に、経営企画が必ず読んで直す
- **サンプル版との一致**: このパックでは、`scripts/record-snapshot.mjs` が Live 版の応答をそのまま記録し、`tools/facts.mjs` が説明ページと README の数字を記録から数え直します
