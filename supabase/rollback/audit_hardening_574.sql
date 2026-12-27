-- Rollback para 20261226200000_audit_hardening_574.sql
-- Preserva dados existentes e restaura assinaturas/comportamento anteriores se necessário.
DROP TABLE IF EXISTS private.canonical_lexicon_rate_limits;

-- Para reverter as funções, reaplicar as definições de:
-- - 20261119170000_canonical_lexicon_private_contexts.sql (get_or_cache_canonical_lexicon)
-- - 20260913113000_admin_session_token_and_lockout_fix.sql (admin_verify_pin)
-- - 20261007113458_course_review_method.sql (rpc_course_commit_practice)
-- - 20261005200000_course_review_debt.sql (rpc_get_course_hub_summary)
