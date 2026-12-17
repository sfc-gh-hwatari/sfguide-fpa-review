-- 予実レビュー (Live): precompute the AI commentary (AI_COMPLETE, claude-sonnet-4-5).
--   snow sql -c <connection> -f sql/06_generate.sql
-- 12 account comments, 7 department comments and 8 monthly reports (about 27 calls, a few minutes).
USE ROLE FPA_REVIEW_APP_ROLE;
USE WAREHOUSE FPA_REVIEW_WH;
USE DATABASE FPA_REVIEW_DB;

CALL PLAN.GENERATE_COMMENTARY('ACCOUNT', NULL);
CALL PLAN.GENERATE_COMMENTARY('DEPT', NULL);
CALL PLAN.GENERATE_COMMENTARY('REPORT', NULL);

SELECT KIND, COUNT(*) N, MIN(GENERATED_AT), MAX(GENERATED_AT) FROM PLAN.AI_COMMENTARY GROUP BY 1 ORDER BY 1;
