-- 予実レビュー (Live): roles, database, warehouse and grants. Run from the repository root:
--   snow sql -c <connection> -f sql/00_setup.sql
-- Creates only objects named FPA_REVIEW_*; nothing existing is changed except the grants below.
-- sql/cleanup.sql removes all of it. The next files (01..05) run as FPA_REVIEW_APP_ROLE.

-- 1. Roles. The app runs with the owner's rights: every query it makes runs as FPA_REVIEW_APP_ROLE.
USE ROLE USERADMIN;
CREATE ROLE IF NOT EXISTS FPA_REVIEW_APP_ROLE COMMENT = '予実レビュー: owns the data and runs the app.';
CREATE ROLE IF NOT EXISTS FPA_REVIEW_VIEWER COMMENT = '予実レビュー: may open the app.';
GRANT ROLE FPA_REVIEW_APP_ROLE TO ROLE SYSADMIN;
GRANT ROLE FPA_REVIEW_VIEWER TO ROLE SYSADMIN;
SET ME = CURRENT_USER();
GRANT ROLE FPA_REVIEW_APP_ROLE TO USER IDENTIFIER($ME);
GRANT ROLE FPA_REVIEW_VIEWER TO USER IDENTIFIER($ME);

-- 2. Database, the app schema and an XSMALL warehouse that stops after 60 seconds.
USE ROLE SYSADMIN;
CREATE DATABASE IF NOT EXISTS FPA_REVIEW_DB COMMENT = '予実レビュー (synthetic data)';
CREATE SCHEMA IF NOT EXISTS FPA_REVIEW_DB.APP COMMENT = 'App Runtime app, its code stage and artifact repository';
CREATE WAREHOUSE IF NOT EXISTS FPA_REVIEW_WH
  WAREHOUSE_SIZE = XSMALL AUTO_SUSPEND = 60 AUTO_RESUME = TRUE INITIALLY_SUSPENDED = TRUE
  COMMENT = '予実レビュー';
GRANT USAGE ON WAREHOUSE FPA_REVIEW_WH TO ROLE FPA_REVIEW_APP_ROLE;
-- The app role creates and owns the FIN (actuals, budget) and PLAN (forecasts, submissions, AI) schemas.
GRANT USAGE, CREATE SCHEMA ON DATABASE FPA_REVIEW_DB TO ROLE FPA_REVIEW_APP_ROLE;
-- What `snow app deploy` needs: the app, its artifact repository and its code stage.
GRANT USAGE, CREATE APPLICATION SERVICE, CREATE ARTIFACT REPOSITORY, CREATE STAGE ON SCHEMA FPA_REVIEW_DB.APP TO ROLE FPA_REVIEW_APP_ROLE;
GRANT USAGE ON DATABASE FPA_REVIEW_DB TO ROLE FPA_REVIEW_VIEWER;
GRANT USAGE ON SCHEMA FPA_REVIEW_DB.APP TO ROLE FPA_REVIEW_VIEWER;

-- 3. Cortex AI Functions: only AI_COMPLETE and one model (comments and the monthly report).
--    claude-sonnet-4-5 may need cross-region inference (CORTEX_ENABLED_CROSS_REGION) in your region.
USE ROLE ACCOUNTADMIN;
GRANT USE AI FUNCTION AI_COMPLETE ON ACCOUNT TO ROLE FPA_REVIEW_APP_ROLE;
GRANT DATABASE ROLE SNOWFLAKE.AI_FUNCTIONS_USER TO ROLE FPA_REVIEW_APP_ROLE;
GRANT APPLICATION ROLE SNOWFLAKE."CORTEX-MODEL-ROLE-CLAUDE-SONNET-4-5" TO ROLE FPA_REVIEW_APP_ROLE;
-- ML Functions (FORECAST) need no account-level grant: the app role owns the PLAN schema, where the
-- model is created (CREATE SNOWFLAKE.ML.FORECAST is part of schema ownership).
