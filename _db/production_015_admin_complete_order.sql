-- =====================================================================
-- NAMCUMZ PRODUCTION MIGRATION: 015_ADMIN_COMPLETE_ORDER
-- Allows admin / super_admin to directly mark topup and boost orders
-- as completed (hoan_thanh) without requiring customer acceptance,
-- while keeping deposit orders locked to bank webhook settlement and
-- preserving booster restrictions.
-- Non-destructive, idempotent, preserves public.app_contract_version().
-- =====================================================================

BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '60s';

-- 1. Preflight: require 009 launch access foundation
DO $preflight$
BEGIN
  IF to_regclass('namcumz_private.migrations') IS NULL THEN
    RAISE EXCEPTION 'Migration ledger namcumz_private.migrations missing';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM namcumz_private.migrations WHERE version = 'production_009_launch_access'
  ) THEN
    RAISE EXCEPTION 'Migration production_009_launch_access required before production_015_admin_complete_order';
  END IF;
END $preflight$;

-- 2. Update public.order_action WHEN 'complete' branch
CREATE OR REPLACE FUNCTION public.order_action(
  p_order uuid,
  p_version integer,
  p_action text,
  p_data jsonb,
  p_request uuid
) RETURNS public.orders LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE
  uid uuid := namcumz_private.require_user();
  o public.orders;
  role_name text;
  admin_ok boolean := namcumz_private.is_admin();
  receipt namcumz_private.receipts;
  fp jsonb := jsonb_build_object('order', p_order, 'version', p_version, 'action', p_action, 'data', p_data);
  amount bigint;
  needed bigint;
  why text := trim(coalesce(p_data->>'reason', ''));
  target uuid;
BEGIN
  IF p_order IS NULL OR p_version IS NULL OR p_version < 1 OR p_action IS NULL OR p_request IS NULL OR p_data IS NULL OR jsonb_typeof(p_data) <> 'object' THEN
    RAISE EXCEPTION 'Yêu cầu không hợp lệ';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(uid::text || p_request::text, 0));
  SELECT * INTO receipt FROM namcumz_private.receipts WHERE actor = uid AND request_id = p_request;
  IF FOUND THEN
    IF receipt.operation <> 'order' OR receipt.fingerprint <> fp THEN RAISE EXCEPTION 'Mã yêu cầu trùng'; END IF;
    RETURN jsonb_populate_record(NULL::public.orders, receipt.result);
  END IF;
  SELECT role INTO role_name FROM public.user_roles WHERE id = uid;
  SELECT * INTO o FROM public.orders WHERE id = p_order FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Không tìm thấy đơn'; END IF;
  IF NOT admin_ok AND o.user_id <> uid AND o.booster_id IS DISTINCT FROM uid AND p_action <> 'claim' THEN
    RAISE EXCEPTION 'Không có quyền thao tác đơn này' USING ERRCODE = '42501';
  END IF;
  IF o.version <> p_version THEN RAISE EXCEPTION 'Đơn đã thay đổi. Tải lại trước khi thao tác'; END IF;
  IF o.cancelled THEN RAISE EXCEPTION 'Đơn đã hủy'; END IF;

  CASE p_action
  WHEN 'quote' THEN
    IF NOT admin_ok OR o.status <> 'cho_xu_ly' OR o.paid_amount > 0 OR o.kind <> 'boost' THEN RAISE EXCEPTION 'Không thể báo giá đơn này'; END IF;
    amount := (p_data->>'price')::bigint; needed := (p_data->>'required_amount')::bigint;
    IF amount IS NULL OR needed IS NULL OR amount <= 0 OR amount > 1000000000 OR needed <= 0 OR needed > amount OR why = '' THEN
      RAISE EXCEPTION 'Giá, số tiền cần thu và lý do không hợp lệ';
    END IF;
    o.price := amount; o.required_amount := needed; o.quote_accepted := false;
  WHEN 'approve_quote' THEN
    IF o.user_id <> uid OR o.price <= 0 OR o.status <> 'cho_xu_ly' THEN RAISE EXCEPTION 'Không thể chấp thuận giá'; END IF;
    IF o.quote_accepted THEN RAISE EXCEPTION 'Quote already accepted'; END IF;
    o.quote_accepted := true; o.expires_at := now()+interval '15 minutes'; o.payment_status := 'PENDING';
  WHEN 'payment' THEN
    IF NOT admin_ok OR NOT o.quote_accepted OR o.status <> 'cho_xu_ly' THEN RAISE EXCEPTION 'Chưa đủ điều kiện xác nhận tiền'; END IF;
    amount := (p_data->>'amount')::bigint;
    IF amount IS NULL OR amount <= 0 OR o.paid_amount + amount > o.price OR why = '' THEN
      RAISE EXCEPTION 'Số tiền hoặc tham chiếu không hợp lệ';
    END IF;
    o.paid_amount := o.paid_amount + amount;
  WHEN 'claim' THEN
    IF role_name <> 'booster' OR o.booster_id IS NOT NULL OR o.status <> 'cho_xu_ly' OR NOT o.quote_accepted
       OR o.required_amount <= 0 OR o.paid_amount < o.required_amount THEN
      RAISE EXCEPTION 'Đơn chưa đủ điều kiện hoặc đã có người nhận';
    END IF;
    o.booster_id := uid; o.status := 'dang_cay';
    SELECT coalesce(nullif(display_name, ''), username) INTO o.booster_name FROM public.user_roles WHERE id = uid;
  WHEN 'assign' THEN
    target := (p_data->>'booster_id')::uuid;
    IF NOT admin_ok OR o.status NOT IN ('cho_xu_ly', 'dang_cay', 'tam_dung') OR NOT o.quote_accepted
       OR o.required_amount <= 0 OR o.paid_amount < o.required_amount OR why = '' THEN
      RAISE EXCEPTION 'Chưa đủ điều kiện giao đơn';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE id = target AND role = 'booster' AND active) THEN
      RAISE EXCEPTION 'Booster không hợp lệ';
    END IF;
    o.booster_id := target; o.status := 'dang_cay';
    SELECT coalesce(nullif(display_name, ''), username) INTO o.booster_name FROM public.user_roles WHERE id = target;
  WHEN 'progress' THEN
    IF NOT admin_ok AND o.booster_id IS DISTINCT FROM uid THEN RAISE EXCEPTION 'Không có quyền cập nhật tiến độ'; END IF;
    IF o.status <> 'dang_cay' THEN RAISE EXCEPTION 'Đơn chưa đang thực hiện'; END IF;
    amount := (p_data->>'progress')::integer;
    IF amount IS NULL OR amount < 0 OR amount > 99 OR why = '' THEN RAISE EXCEPTION 'Tiến độ 0-99 và ghi chú là bắt buộc'; END IF;
    o.progress := amount;
  WHEN 'submit' THEN
    IF (NOT admin_ok AND o.booster_id IS DISTINCT FROM uid) OR o.status <> 'dang_cay' OR why = '' THEN
      RAISE EXCEPTION 'Không thể gửi nghiệm thu';
    END IF;
    o.status := 'cho_nghiem_thu'; o.result_note := left(why, 5000);
  WHEN 'complete' THEN
    IF o.kind = 'deposit' THEN
      RAISE EXCEPTION 'Đơn nạp ví chỉ được hoàn thành tự động qua đối soát ngân hàng';
    END IF;
    IF o.status = 'hoan_thanh' THEN
      RAISE EXCEPTION 'Đơn hàng đã hoàn thành trước đó';
    END IF;
    IF admin_ok THEN
      IF o.status NOT IN ('cho_xu_ly', 'dang_cay', 'cho_nghiem_thu', 'tam_dung') THEN
        RAISE EXCEPTION 'Không thể hoàn thành đơn ở trạng thái hiện tại';
      END IF;
      IF why <> '' THEN
        o.result_note := left(why, 5000);
      ELSIF coalesce(trim(o.result_note), '') = '' THEN
        o.result_note := 'Admin xác nhận hoàn thành';
      END IF;
    ELSE
      IF o.user_id <> uid OR o.status <> 'cho_nghiem_thu' THEN
        RAISE EXCEPTION 'Chỉ chủ đơn được nghiệm thu kết quả';
      END IF;
    END IF;
    o.status := 'hoan_thanh';
    o.progress := 100;
    IF o.booster_id IS NOT NULL THEN
      UPDATE public.user_roles SET orders_completed = orders_completed + 1 WHERE id = o.booster_id;
    END IF;
  WHEN 'rework' THEN
    IF o.user_id <> uid OR o.status <> 'cho_nghiem_thu' OR why = '' THEN RAISE EXCEPTION 'Không thể yêu cầu làm lại'; END IF;
    o.status := 'dang_cay';
  WHEN 'pause' THEN
    IF (NOT admin_ok AND o.booster_id IS DISTINCT FROM uid) OR o.status <> 'dang_cay' OR why = '' THEN
      RAISE EXCEPTION 'Không thể tạm dừng';
    END IF;
    o.status := 'tam_dung';
  WHEN 'resume' THEN
    IF NOT admin_ok OR o.status <> 'tam_dung' OR o.booster_id IS NULL OR why = '' THEN RAISE EXCEPTION 'Admin cần xác nhận tiếp tục'; END IF;
    o.status := 'dang_cay';
  WHEN 'cancel' THEN
    IF NOT admin_ok OR o.paid_amount > 0 OR o.status <> 'cho_xu_ly' OR why = '' THEN
      RAISE EXCEPTION 'Chỉ hủy đơn chưa nhận tiền; trường hợp khác cần đối soát hỗ trợ';
    END IF;
    o.cancelled := true;
  WHEN 'review' THEN
    amount := (p_data->>'rating')::integer;
    IF o.user_id <> uid OR o.status <> 'hoan_thanh' OR o.rating IS NOT NULL OR amount IS NULL OR amount NOT BETWEEN 1 AND 5 THEN
      RAISE EXCEPTION 'Không thể đánh giá';
    END IF;
    o.rating := amount; o.review_comment := left(coalesce(p_data->>'comment', ''), 2000);
  ELSE
    RAISE EXCEPTION 'Thao tác không hỗ trợ';
  END CASE;

  UPDATE public.orders SET
    price = o.price, required_amount = o.required_amount, paid_amount = o.paid_amount,
    expires_at = o.expires_at, payment_status = o.payment_status, quote_accepted = o.quote_accepted, booster_id = o.booster_id, booster_name = o.booster_name, status = o.status,
    progress = o.progress, result_note = o.result_note, cancelled = o.cancelled, rating = o.rating, review_comment = o.review_comment,
    version = version + 1, updated_at = now()
  WHERE id = o.id RETURNING * INTO o;

  INSERT INTO public.order_logs(order_id, user_id, action) VALUES(
    o.id, uid, p_action || ': ' || left(CASE
      WHEN p_action = 'payment' THEN amount::text || ' VND; ' || why
      WHEN p_action = 'quote' THEN o.price::text || ' VND; minimum ' || o.required_amount::text || '; ' || why
      ELSE why END, 2000)
  );

  INSERT INTO public.notifications(user_id, order_id, title, content)
  SELECT target_user, o.id, 'Cập nhật đơn hàng', p_action
  FROM (SELECT o.user_id AS target_user UNION SELECT o.booster_id) a
  WHERE target_user IS NOT NULL AND target_user <> uid;

  INSERT INTO namcumz_private.receipts(actor, request_id, operation, fingerprint, result)
  VALUES(uid, p_request, 'order', fp, to_jsonb(o));

  RETURN o;
END $fn$;

REVOKE ALL ON FUNCTION public.order_action(uuid, integer, text, jsonb, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.order_action(uuid, integer, text, jsonb, uuid) TO authenticated;

INSERT INTO namcumz_private.migrations(version)
VALUES ('production_015_admin_complete_order')
ON CONFLICT (version) DO NOTHING;

NOTIFY pgrst, 'reload schema';
COMMIT;
