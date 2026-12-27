-- Rollback para 20261227120000_audit_hardening_578.sql
DROP TRIGGER IF EXISTS trg_guard_push_subscriptions ON public.push_subscriptions;
DROP FUNCTION IF EXISTS private.guard_push_subscriptions();
ALTER TABLE public.push_subscriptions DROP CONSTRAINT IF EXISTS push_subscriptions_endpoint_https_check;

-- Para reverter rpc_course_commit_practice, reaplicar a definição de
-- supabase/migrations/20261226200000_audit_hardening_574.sql.
