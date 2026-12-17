-- 予実レビュー (Live): remove everything sql/00..06 and `snow app deploy` created. Run from the
-- repository root:
--   snow sql -c <connection> -f sql/cleanup.sql
-- Only objects named FPA_REVIEW_* are dropped. The ML model, tables, procedures and the AI
-- commentary live in FPA_REVIEW_DB and go with it.

USE ROLE ACCOUNTADMIN;
-- The App Runtime app and its code stage / artifact repository (created by `snow app deploy`).
DROP APPLICATION SERVICE IF EXISTS FPA_REVIEW_DB.APP.FPA_REVIEW_APP;
DROP DATABASE IF EXISTS FPA_REVIEW_DB;
DROP WAREHOUSE IF EXISTS FPA_REVIEW_WH;

-- The app's roles (their grants, including the AI function grants, go with them).
DROP ROLE IF EXISTS FPA_REVIEW_VIEWER;
DROP ROLE IF EXISTS FPA_REVIEW_APP_ROLE;

SHOW DATABASES LIKE 'FPA_REVIEW%';
SHOW WAREHOUSES LIKE 'FPA_REVIEW%';
SHOW ROLES LIKE 'FPA_REVIEW%';
