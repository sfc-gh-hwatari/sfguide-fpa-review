-- 予実レビュー (Live): AI_COMPLETE commentary from the computed numbers.
--   snow sql -c <connection> -f sql/05_ai.sql
-- Facts are built in SQL (numbers in 百万円, one decimal) and passed to AI_COMPLETE as JSON; the
-- prompt asks the model to quote only those numbers and to name only causes found in the facts
-- (bridge drivers, drill-down, department submission reasons). Precomputed here for the last closed
-- month; the app regenerates one comment on demand with PLAN.GENERATE_COMMENTARY.
USE ROLE FPA_REVIEW_APP_ROLE;
USE WAREHOUSE FPA_REVIEW_WH;
USE DATABASE FPA_REVIEW_DB;

CREATE OR REPLACE FUNCTION PLAN.M(X NUMBER) RETURNS NUMBER(18,1) AS 'ROUND(X / 1000, 1)';
CREATE OR REPLACE FUNCTION PLAN.MON(D DATE) RETURNS VARCHAR AS 'MONTH(D) || ''月''';

-- Facts per leaf account, from April to the last closed month (YTD).
CREATE OR REPLACE VIEW PLAN.V_AI_FACTS_ACCOUNT AS
WITH c AS (SELECT * FROM FIN.APP_CONFIG),
p AS (SELECT * FROM FIN.V_PL_PERIODS WHERE END_MONTH = (SELECT LAST_CLOSED FROM c)),
drill AS (
  -- 売上高: product categories
  SELECT '4000' ACCOUNT_CODE, ARRAY_AGG(OBJECT_CONSTRUCT('item', pc.CATEGORY_NAME, 'segment', sg.SEGMENT_NAME,
      'budget', PLAN.M(x.SB), 'actual', PLAN.M(x.SA), 'variance', PLAN.M(x.SA - x.SB),
      'volume_budget_k', x.VB, 'volume_actual_k', x.VA)) WITHIN GROUP (ORDER BY ABS(x.SA - x.SB) DESC) DRILL
  FROM (SELECT CATEGORY_CODE, SUM(IFF(SCENARIO = 'BUDGET', SALES_AMOUNT, 0)) SB, SUM(IFF(SCENARIO = 'ACTUAL', SALES_AMOUNT, 0)) SA,
          SUM(IFF(SCENARIO = 'BUDGET', VOLUME, 0)) VB, SUM(IFF(SCENARIO = 'ACTUAL', VOLUME, 0)) VA
        FROM FIN.SALES_DETAIL, c WHERE MONTH BETWEEN c.FY_START AND c.LAST_CLOSED GROUP BY 1) x
  JOIN FIN.PRODUCT_CATEGORIES pc USING (CATEGORY_CODE) JOIN FIN.SEGMENTS sg ON sg.SEGMENT_CODE = pc.SEGMENT_CODE
  UNION ALL
  -- 広告宣伝費 / 物流費: media and carriers
  SELECT v.ACCOUNT_CODE, ARRAY_AGG(OBJECT_CONSTRUCT('item', v.VENDOR, 'budget', PLAN.M(v.B), 'actual', PLAN.M(v.A),
      'variance', PLAN.M(v.A - v.B))) WITHIN GROUP (ORDER BY ABS(v.A - v.B) DESC)
  FROM (SELECT ACCOUNT_CODE, VENDOR, SUM(IFF(SCENARIO = 'BUDGET', AMOUNT, 0)) B, SUM(IFF(SCENARIO = 'ACTUAL', AMOUNT, 0)) A
        FROM FIN.VENDOR_SPEND, c WHERE MONTH BETWEEN c.FY_START AND c.LAST_CLOSED GROUP BY 1, 2) v
  GROUP BY 1
  UNION ALL
  -- 売上原価の科目: the cost-rate driver of the bridge, by segment
  SELECT b.ITEM, ARRAY_AGG(OBJECT_CONSTRUCT('item', '原価率の差異（実際の数量で予算の原価率に置き直した額との差）', 'favorable', PLAN.M(b.AMOUNT)))
  FROM FIN.V_BRIDGE_DETAIL b, c WHERE b.END_MONTH = c.LAST_CLOSED AND b.PERIOD_TYPE = 'YTD' AND b.DRIVER = 'COST_RATE'
  GROUP BY 1
  UNION ALL
  -- 人件費: headcount at the last closed month
  SELECT '7100', ARRAY_AGG(OBJECT_CONSTRUCT('item', d.DEPT_NAME, 'headcount_budget', h.B, 'headcount_actual', h.A))
  FROM (SELECT DEPT_CODE, SUM(IFF(SCENARIO = 'BUDGET', HEADCOUNT, 0)) B, SUM(IFF(SCENARIO = 'ACTUAL', HEADCOUNT, 0)) A
        FROM FIN.HEADCOUNT, c WHERE MONTH = c.LAST_CLOSED GROUP BY 1) h JOIN FIN.DEPARTMENTS d USING (DEPT_CODE)
  WHERE h.DEPT_CODE <> 'D50'
),
monthly AS (
  SELECT ACCOUNT_CODE, ARRAY_AGG(OBJECT_CONSTRUCT('month', PLAN.MON(END_MONTH), 'budget', PLAN.M(BUDGET), 'actual', PLAN.M(ACTUAL),
      'variance', PLAN.M(VARIANCE))) WITHIN GROUP (ORDER BY END_MONTH) MONTHLY
  FROM FIN.V_PL_PERIODS WHERE PERIOD_TYPE = 'MONTH' AND DEPT_CODE = 'ALL' GROUP BY 1
),
depts AS (
  SELECT p.ACCOUNT_CODE, ARRAY_AGG(OBJECT_CONSTRUCT('department', d.DEPT_NAME, 'budget', PLAN.M(p.BUDGET), 'actual', PLAN.M(p.ACTUAL),
      'variance', PLAN.M(p.VARIANCE))) WITHIN GROUP (ORDER BY ABS(p.VARIANCE) DESC) DEPTS
  FROM p JOIN FIN.DEPARTMENTS d USING (DEPT_CODE) WHERE p.PERIOD_TYPE = 'YTD' GROUP BY 1
),
subs AS (
  SELECT s.ACCOUNT_CODE, ARRAY_AGG(OBJECT_CONSTRUCT('department', d.DEPT_NAME, 'status', s.STATUS, 'reason', s.REASON,
      'review_comment', s.REVIEW_COMMENT, 'dec_to_mar', PLAN.M(s.TOTAL))) SUBS
  FROM (SELECT SUBMISSION_ID, ACCOUNT_CODE, DEPT_CODE, MAX(STATUS) STATUS, MAX(REASON) REASON, MAX(REVIEW_COMMENT) REVIEW_COMMENT, SUM(AMOUNT) TOTAL
        FROM PLAN.FORECAST_SUBMISSIONS GROUP BY 1, 2, 3) s JOIN FIN.DEPARTMENTS d USING (DEPT_CODE)
  GROUP BY 1
)
SELECT y.ACCOUNT_CODE, OBJECT_CONSTRUCT_KEEP_NULL(
  'company', (SELECT COMPANY FROM c), 'unit', '百万円',
  'period', '2026年4月〜' || PLAN.MON((SELECT LAST_CLOSED FROM c)) || '累計',
  'account', y.ACCOUNT_NAME, 'account_type', IFF(y.ACCOUNT_TYPE = 'REVENUE', '収益（実績が予算を上回ると有利）', '費用（実績が予算を下回ると有利）'),
  'ytd', OBJECT_CONSTRUCT('budget', PLAN.M(y.BUDGET), 'actual', PLAN.M(y.ACTUAL), 'prior_year', PLAN.M(y.PRIOR_YEAR),
         'variance', PLAN.M(y.VARIANCE), 'variance_pct', ROUND(y.VARIANCE_PCT * 100, 1), 'favorable', PLAN.M(y.FAVORABLE)),
  'last_month', OBJECT_CONSTRUCT('budget', PLAN.M(m.BUDGET), 'actual', PLAN.M(m.ACTUAL), 'variance', PLAN.M(m.VARIANCE)),
  'monthly', mo.MONTHLY, 'by_department', dp.DEPTS, 'drill_down', dr.DRILL, 'submissions', sb.SUBS
) AS FACTS
FROM p y JOIN p m ON m.ACCOUNT_CODE = y.ACCOUNT_CODE AND m.DEPT_CODE = 'ALL' AND m.PERIOD_TYPE = 'MONTH'
LEFT JOIN monthly mo ON mo.ACCOUNT_CODE = y.ACCOUNT_CODE
LEFT JOIN depts dp ON dp.ACCOUNT_CODE = y.ACCOUNT_CODE
LEFT JOIN drill dr ON dr.ACCOUNT_CODE = y.ACCOUNT_CODE
LEFT JOIN subs sb ON sb.ACCOUNT_CODE = y.ACCOUNT_CODE
WHERE y.PERIOD_TYPE = 'YTD' AND y.DEPT_CODE = 'ALL' AND y.ACCOUNT_TYPE IN ('REVENUE', 'COST');

-- Facts per department: its accounts year-to-date, headcount and its submissions.
CREATE OR REPLACE VIEW PLAN.V_AI_FACTS_DEPT AS
WITH c AS (SELECT * FROM FIN.APP_CONFIG),
acc AS (
  SELECT p.DEPT_CODE, ARRAY_AGG(OBJECT_CONSTRUCT('account', p.ACCOUNT_NAME, 'budget', PLAN.M(p.BUDGET), 'actual', PLAN.M(p.ACTUAL),
      'variance', PLAN.M(p.VARIANCE), 'favorable', PLAN.M(p.FAVORABLE))) WITHIN GROUP (ORDER BY p.SORT_ORDER) ACCS,
    PLAN.M(SUM(p.FAVORABLE)) TOTAL_FAVORABLE
  FROM FIN.V_PL_PERIODS p, c WHERE p.END_MONTH = c.LAST_CLOSED AND p.PERIOD_TYPE = 'YTD' AND p.DEPT_CODE <> 'ALL'
    AND p.ACCOUNT_TYPE IN ('REVENUE', 'COST')
  GROUP BY 1
),
hc AS (
  SELECT DEPT_CODE, SUM(IFF(SCENARIO = 'BUDGET', HEADCOUNT, 0)) B, SUM(IFF(SCENARIO = 'ACTUAL', HEADCOUNT, 0)) A
  FROM FIN.HEADCOUNT, c WHERE MONTH = c.LAST_CLOSED GROUP BY 1
),
subs AS (
  SELECT s.DEPT_CODE, ARRAY_AGG(OBJECT_CONSTRUCT('account', a.ACCOUNT_NAME, 'status', s.STATUS, 'reason', s.REASON,
      'review_comment', s.REVIEW_COMMENT, 'dec_to_mar', PLAN.M(s.TOTAL))) SUBS
  FROM (SELECT SUBMISSION_ID, ACCOUNT_CODE, DEPT_CODE, MAX(STATUS) STATUS, MAX(REASON) REASON, MAX(REVIEW_COMMENT) REVIEW_COMMENT, SUM(AMOUNT) TOTAL
        FROM PLAN.FORECAST_SUBMISSIONS GROUP BY 1, 2, 3) s JOIN FIN.ACCOUNTS a USING (ACCOUNT_CODE)
  GROUP BY 1
)
SELECT d.DEPT_CODE, OBJECT_CONSTRUCT_KEEP_NULL(
  'company', (SELECT COMPANY FROM c), 'unit', '百万円',
  'period', '2026年4月〜' || PLAN.MON((SELECT LAST_CLOSED FROM c)) || '累計',
  'department', d.DEPT_NAME, 'manager', d.MANAGER,
  'note', 'favorable は営業利益への影響（正が有利）',
  'accounts', acc.ACCS, 'total_favorable', acc.TOTAL_FAVORABLE,
  'headcount_last_month', OBJECT_CONSTRUCT('budget', hc.B, 'actual', hc.A),
  'submissions', subs.SUBS
) AS FACTS
FROM FIN.DEPARTMENTS d JOIN acc USING (DEPT_CODE) LEFT JOIN hc USING (DEPT_CODE) LEFT JOIN subs USING (DEPT_CODE);

-- Facts for the monthly management report, one per closed month.
CREATE OR REPLACE VIEW PLAN.V_AI_FACTS_REPORT AS
WITH c AS (SELECT * FROM FIN.APP_CONFIG),
kpi AS (
  SELECT END_MONTH, PERIOD_TYPE, ARRAY_AGG(OBJECT_CONSTRUCT('line', ACCOUNT_NAME, 'budget', PLAN.M(BUDGET), 'actual', PLAN.M(ACTUAL),
      'prior_year', PLAN.M(PRIOR_YEAR), 'variance', PLAN.M(VARIANCE), 'variance_pct', ROUND(VARIANCE_PCT * 100, 1))) WITHIN GROUP (ORDER BY SORT_ORDER) LINES
  FROM FIN.V_PL_PERIODS WHERE DEPT_CODE = 'ALL' AND ACCOUNT_CODE IN ('4000', '6000', '7000', '8000') GROUP BY 1, 2
),
bridge AS (
  SELECT END_MONTH, ARRAY_AGG(OBJECT_CONSTRUCT('driver', DRIVER_NAME, 'effect_on_operating_profit', PLAN.M(AMOUNT))) WITHIN GROUP (ORDER BY SORT_ORDER) DRIVERS
  FROM FIN.V_BRIDGE WHERE PERIOD_TYPE = 'YTD' GROUP BY 1
),
top AS (
  SELECT END_MONTH, ARRAY_AGG(OBJECT_CONSTRUCT('account', ACCOUNT_NAME, 'department', DEPT_NAME, 'variance', PLAN.M(VARIANCE),
      'favorable', PLAN.M(FAVORABLE))) WITHIN GROUP (ORDER BY ABS(FAVORABLE) DESC) TOP5
  FROM (SELECT p.*, d.DEPT_NAME FROM FIN.V_PL_PERIODS p JOIN FIN.DEPARTMENTS d USING (DEPT_CODE)
        WHERE p.PERIOD_TYPE = 'YTD' AND p.ACCOUNT_TYPE IN ('REVENUE', 'COST')
        QUALIFY ROW_NUMBER() OVER (PARTITION BY p.END_MONTH ORDER BY ABS(p.FAVORABLE) DESC) <= 5)
  GROUP BY 1
),
fy AS (  -- full-year budget per line
  SELECT ACCOUNT_CODE, FY_BUDGET, FY_PRIOR_YEAR, LANDING, LANDING_ML_ONLY FROM PLAN.V_LANDING WHERE ACCOUNT_CODE IN ('4000', '8000')
),
rest_budget AS (  -- for months before the last closed one: the rest of the year at budget
  SELECT p.END_MONTH, r.LINE_CODE ACCOUNT_CODE, SUM(b.AMOUNT * r.FACTOR) REST
  FROM (SELECT DISTINCT END_MONTH FROM FIN.V_PERIODS) p JOIN FIN.BUDGET b ON b.MONTH > p.END_MONTH
  JOIN FIN.V_ACCOUNT_ROLLUP r ON r.LEAF_CODE = b.ACCOUNT_CODE WHERE r.LINE_CODE IN ('4000', '8000') GROUP BY 1, 2
),
landing AS (
  SELECT y.END_MONTH, ARRAY_AGG(OBJECT_CONSTRUCT(
      'line', y.ACCOUNT_NAME, 'fy_budget', PLAN.M(fy.FY_BUDGET), 'fy_prior_year', PLAN.M(fy.FY_PRIOR_YEAR),
      'landing', PLAN.M(IFF(y.END_MONTH = c.LAST_CLOSED, fy.LANDING, y.ACTUAL + COALESCE(rb.REST, 0))),
      'landing_vs_budget', PLAN.M(IFF(y.END_MONTH = c.LAST_CLOSED, fy.LANDING, y.ACTUAL + COALESCE(rb.REST, 0)) - fy.FY_BUDGET),
      'landing_ml_only', IFF(y.END_MONTH = c.LAST_CLOSED, PLAN.M(fy.LANDING_ML_ONLY), NULL))) WITHIN GROUP (ORDER BY y.ACCOUNT_CODE) LANDING,
    MAX(IFF(y.END_MONTH = c.LAST_CLOSED,
      '累計実績に、残りの月は承認済みの部門見込み（なければ ML Functions の予測）を足した着地',
      '累計実績に、残りの月は予算を足した着地（ML の予測は最新の締め月でだけ作る）')) LANDING_METHOD
  FROM FIN.V_PL_PERIODS y CROSS JOIN c JOIN fy ON fy.ACCOUNT_CODE = y.ACCOUNT_CODE
  LEFT JOIN rest_budget rb ON rb.END_MONTH = y.END_MONTH AND rb.ACCOUNT_CODE = y.ACCOUNT_CODE
  WHERE y.PERIOD_TYPE = 'YTD' AND y.DEPT_CODE = 'ALL'
  GROUP BY 1
),
subs AS (
  SELECT ARRAY_AGG(OBJECT_CONSTRUCT('department', d.DEPT_NAME, 'account', a.ACCOUNT_NAME, 'status', s.STATUS, 'reason', s.REASON)) SUBS
  FROM (SELECT SUBMISSION_ID, ACCOUNT_CODE, DEPT_CODE, MAX(STATUS) STATUS, MAX(REASON) REASON FROM PLAN.FORECAST_SUBMISSIONS GROUP BY 1, 2, 3) s
  JOIN FIN.DEPARTMENTS d USING (DEPT_CODE) JOIN FIN.ACCOUNTS a USING (ACCOUNT_CODE)
)
SELECT k.END_MONTH, OBJECT_CONSTRUCT_KEEP_NULL(
  'company', c.COMPANY, 'unit', '百万円', 'month', '2026年' || PLAN.MON(k.END_MONTH),
  'this_month', k.LINES, 'year_to_date', y.LINES,
  'bridge_year_to_date', br.DRIVERS, 'top_variances_year_to_date', t.TOP5,
  'full_year', l.LANDING, 'landing_method', l.LANDING_METHOD,
  'department_submissions', IFF(k.END_MONTH = c.LAST_CLOSED, (SELECT SUBS FROM subs), NULL)
) AS FACTS
FROM kpi k JOIN kpi y ON y.END_MONTH = k.END_MONTH AND y.PERIOD_TYPE = 'YTD' CROSS JOIN c
JOIN bridge br ON br.END_MONTH = k.END_MONTH JOIN top t ON t.END_MONTH = k.END_MONTH JOIN landing l ON l.END_MONTH = k.END_MONTH
WHERE k.PERIOD_TYPE = 'MONTH';

CREATE TABLE IF NOT EXISTS PLAN.AI_COMMENTARY (
  KIND VARCHAR COMMENT 'ACCOUNT / DEPT / REPORT', KEY_CODE VARCHAR COMMENT 'account code, department code or YYYY-MM',
  CONTENT VARIANT, FACTS VARIANT, MODEL VARCHAR, GENERATED_AT TIMESTAMP_NTZ);

-- Generates (or regenerates) commentary. P_KEY NULL = every key of that kind.
CREATE OR REPLACE PROCEDURE PLAN.GENERATE_COMMENTARY(P_KIND VARCHAR, P_KEY VARCHAR)
RETURNS NUMBER
LANGUAGE SQL
EXECUTE AS OWNER
AS
$$
DECLARE
  rules VARCHAR DEFAULT '決まり: (1) JSON にある数字だけを使い、使う数字は JSON の値をそのまま引用する（単位は百万円、小数第1位まで。率は %）。足し算などで新しい数字を作らない。'
    || '(2) 原因は、JSON の drill_down・bridge・submissions・headcount に書かれていることだけから述べる。書かれていない原因を推測しない。分からないことは「部門に確認が必要」と書く。'
    || '(3) 有利・不利は favorable の符号で判断する（正が有利、負が不利）。'
    || '(4) です・ます調。短い文。誇張しない。社名・部門名・人名は JSON のとおり。';
  n NUMBER DEFAULT 0;
BEGIN
  IF (P_KIND = 'ACCOUNT') THEN
    MERGE INTO PLAN.AI_COMMENTARY t USING (
      SELECT 'ACCOUNT' KIND, ACCOUNT_CODE KEY_CODE, FACTS,
        AI_COMPLETE(
          model => 'claude-sonnet-4-5',
          prompt => 'あなたは製造業の経営企画の担当です。次の JSON は、ある会社の管理会計の数字です。科目「' || FACTS:account::STRING
            || '」の予実差異について、経営会議の資料に載せるコメントを日本語で書いてください。headline は 40 字以内、comment は 150〜250 字、'
            || 'points は根拠の箇条書き 2〜3 個（各 60 字以内）、questions は部門に確認したいこと 1〜2 個。' || :rules || ' JSON: ' || TO_JSON(FACTS),
          model_parameters => {'temperature': 0.3, 'max_tokens': 1500},
          response_format => {'type': 'json', 'schema': {'type': 'object', 'properties': {
            'headline': {'type': 'string'}, 'comment': {'type': 'string'},
            'points': {'type': 'array', 'items': {'type': 'string'}}, 'questions': {'type': 'array', 'items': {'type': 'string'}}},
            'required': ['headline', 'comment', 'points', 'questions']}}
        ) CONTENT
      FROM PLAN.V_AI_FACTS_ACCOUNT WHERE :P_KEY IS NULL OR ACCOUNT_CODE = :P_KEY
    ) s ON t.KIND = s.KIND AND t.KEY_CODE = s.KEY_CODE
    WHEN MATCHED THEN UPDATE SET CONTENT = s.CONTENT, FACTS = s.FACTS, MODEL = 'claude-sonnet-4-5', GENERATED_AT = CURRENT_TIMESTAMP()::TIMESTAMP_NTZ
    WHEN NOT MATCHED THEN INSERT VALUES (s.KIND, s.KEY_CODE, s.CONTENT, s.FACTS, 'claude-sonnet-4-5', CURRENT_TIMESTAMP()::TIMESTAMP_NTZ);
    n := SQLROWCOUNT;
  ELSEIF (P_KIND = 'DEPT') THEN
    MERGE INTO PLAN.AI_COMMENTARY t USING (
      SELECT 'DEPT' KIND, DEPT_CODE KEY_CODE, FACTS,
        AI_COMPLETE(
          model => 'claude-sonnet-4-5',
          prompt => 'あなたは製造業の経営企画の担当です。次の JSON は、ある会社の部門「' || FACTS:department::STRING
            || '」の予実の数字です。この部門の差異と見込みについて、経営会議の資料に載せるコメントを日本語で書いてください。headline は 40 字以内、'
            || 'comment は 150〜250 字、points は根拠の箇条書き 2〜3 個（各 60 字以内）、questions は部門長に確認したいこと 1〜2 個。' || :rules || ' JSON: ' || TO_JSON(FACTS),
          model_parameters => {'temperature': 0.3, 'max_tokens': 1500},
          response_format => {'type': 'json', 'schema': {'type': 'object', 'properties': {
            'headline': {'type': 'string'}, 'comment': {'type': 'string'},
            'points': {'type': 'array', 'items': {'type': 'string'}}, 'questions': {'type': 'array', 'items': {'type': 'string'}}},
            'required': ['headline', 'comment', 'points', 'questions']}}
        ) CONTENT
      FROM PLAN.V_AI_FACTS_DEPT WHERE :P_KEY IS NULL OR DEPT_CODE = :P_KEY
    ) s ON t.KIND = s.KIND AND t.KEY_CODE = s.KEY_CODE
    WHEN MATCHED THEN UPDATE SET CONTENT = s.CONTENT, FACTS = s.FACTS, MODEL = 'claude-sonnet-4-5', GENERATED_AT = CURRENT_TIMESTAMP()::TIMESTAMP_NTZ
    WHEN NOT MATCHED THEN INSERT VALUES (s.KIND, s.KEY_CODE, s.CONTENT, s.FACTS, 'claude-sonnet-4-5', CURRENT_TIMESTAMP()::TIMESTAMP_NTZ);
    n := SQLROWCOUNT;
  ELSEIF (P_KIND = 'REPORT') THEN
    MERGE INTO PLAN.AI_COMMENTARY t USING (
      SELECT 'REPORT' KIND, TO_CHAR(END_MONTH, 'YYYY-MM') KEY_CODE, FACTS,
        AI_COMPLETE(
          model => 'claude-sonnet-4-5',
          prompt => 'あなたは製造業の経営企画の担当です。次の JSON は ' || FACTS:company::STRING || ' の ' || FACTS:month::STRING
            || ' の月次決算の数字です。経営会議に出す月次レポートの下書きを日本語で書いてください。全体で 400〜700 字。'
            || 'overview（概況）は当月と累計の売上高・営業利益を予算・前年と比べる。variances（主な差異）は bridge_year_to_date と top_variances_year_to_date から大きい順に 3〜4 点。'
            || 'landing（着地見込み）は full_year と landing_method に沿って書く。questions（確認したいこと）は部門に確認したいことを 2〜3 個の配列で。'
            || '「時期のずれ」と説明されている差異は、使いすぎと書かずに時期のずれと書く。' || :rules || ' JSON: ' || TO_JSON(FACTS),
          model_parameters => {'temperature': 0.3, 'max_tokens': 3000},
          response_format => {'type': 'json', 'schema': {'type': 'object', 'properties': {
            'title': {'type': 'string'}, 'overview': {'type': 'string'}, 'variances': {'type': 'string'},
            'landing': {'type': 'string'}, 'questions': {'type': 'array', 'items': {'type': 'string'}}},
            'required': ['title', 'overview', 'variances', 'landing', 'questions']}}
        ) CONTENT
      FROM PLAN.V_AI_FACTS_REPORT WHERE :P_KEY IS NULL OR TO_CHAR(END_MONTH, 'YYYY-MM') = :P_KEY
    ) s ON t.KIND = s.KIND AND t.KEY_CODE = s.KEY_CODE
    WHEN MATCHED THEN UPDATE SET CONTENT = s.CONTENT, FACTS = s.FACTS, MODEL = 'claude-sonnet-4-5', GENERATED_AT = CURRENT_TIMESTAMP()::TIMESTAMP_NTZ
    WHEN NOT MATCHED THEN INSERT VALUES (s.KIND, s.KEY_CODE, s.CONTENT, s.FACTS, 'claude-sonnet-4-5', CURRENT_TIMESTAMP()::TIMESTAMP_NTZ);
    n := SQLROWCOUNT;
  END IF;
  RETURN n;
END;
$$;
