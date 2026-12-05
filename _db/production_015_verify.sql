-- =====================================================================
-- NAMCUMZ READ-ONLY VERIFICATION: 015_ADMIN_COMPLETE_ORDER
-- Verifies migration marker, SECURITY DEFINER, empty search_path,
-- strict EXECUTE grants, deposit block, and admin completion logic.
-- =====================================================================

BEGIN TRANSACTION READ ONLY;
DO $verify$
DECLARE
  v_proc record;
  v_def text;
  v_sig constant text := 'public.order_action(uuid,integer,text,jsonb,uuid)';
BEGIN
  IF to_regclass('namcumz_private.migrations') IS NULL THEN
    RAISE EXCEPTION 'Missing migration ledger';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM namcumz_private.migrations WHERE version = 'production_009_launch_access'
  ) THEN
    RAISE EXCEPTION 'Missing 009 migration marker';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM namcumz_private.migrations WHERE version = 'production_015_admin_complete_order'
  ) THEN
    RAISE EXCEPTION 'Missing 015 migration marker';
  END IF;

  IF to_regprocedure(v_sig) IS NULL THEN
    RAISE EXCEPTION 'Missing RPC signature: %', v_sig;
  END IF;

  SELECT p.prosecdef, p.proconfig
  INTO v_proc
  FROM pg_proc p
  WHERE p.oid = to_regprocedure(v_sig);

  IF NOT v_proc.prosecdef THEN
    RAISE EXCEPTION 'public.order_action must be SECURITY DEFINER';
  END IF;

  IF v_proc.proconfig IS NULL OR NOT EXISTS (
    SELECT 1 FROM unnest(v_proc.proconfig) setting
    WHERE setting IN ('search_path=""', 'search_path=')
  ) THEN
    RAISE EXCEPTION 'public.order_action missing empty search_path';
  END IF;

  IF has_function_privilege('anon', v_sig, 'EXECUTE') THEN
    RAISE EXCEPTION 'anon must not have EXECUTE on %', v_sig;
  END IF;

  IF NOT has_function_privilege('authenticated', v_sig, 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated missing EXECUTE on %', v_sig;
  END IF;

  v_def := pg_get_functiondef(to_regprocedure(v_sig));
  IF position('o.kind = ''deposit''' IN v_def) = 0 THEN
    RAISE EXCEPTION 'public.order_action missing deposit completion guard';
  END IF;

  IF position('Admin xác nhận hoàn thành' IN v_def) = 0 THEN
    RAISE EXCEPTION 'public.order_action missing admin complete fallback note';
  END IF;

  RAISE NOTICE 'PASS: 015 admin complete order verified';
END $verify$;
COMMIT;
