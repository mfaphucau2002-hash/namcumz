-- Namcumz Production Migration 016: 11-Game Login Top-up Catalog (165 packages) & Expanded Server Allowlist
-- Safe, idempotent, preserves AES-256 PGP credential encryption in create_topup_order.
BEGIN;
SET LOCAL lock_timeout = '5s';

-- 1. Update create_topup_order to accept multi-game Login servers while preserving PGP AES-256 encryption
CREATE OR REPLACE FUNCTION public.create_topup_order(
  p_request uuid,
  p_package uuid,
  p_server text,
  p_login_method text,
  p_account text,
  p_password text,
  p_phone text,
  p_notes text DEFAULT ''
) RETURNS public.orders LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE
  uid uuid := namcumz_private.require_user();
  o public.orders;
  pkg public.packages;
  clean_acc text := trim(p_account);
  clean_pass text := p_password;
  clean_phone text := trim(p_phone);
  clean_notes text := trim(coalesce(p_notes, ''));
  clean_method text := trim(coalesce(p_login_method, 'Hoyoverse'));
  order_summary text;
BEGIN
  IF p_request IS NULL OR p_package IS NULL THEN RAISE EXCEPTION 'Thiếu mã yêu cầu hoặc gói nạp'; END IF;
  IF p_server NOT IN (
    'Asia', 'America', 'Europe', 'TW/HK/MO',
    'SEA', 'Global', 'Dark Winter (Global)', 'Asia-Americas/Europe',
    'Steam PC', 'Android', 'iOS', 'Vietnam', 'Khác'
  ) THEN
    RAISE EXCEPTION 'Máy chủ không hợp lệ';
  END IF;
  IF char_length(clean_acc) NOT BETWEEN 1 AND 200 OR char_length(clean_pass) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION 'Tài khoản hoặc mật khẩu không hợp lệ';
  END IF;
  IF clean_phone !~ '^[0-9+ .()\-]{8,25}$' THEN RAISE EXCEPTION 'Số điện thoại Zalo liên hệ không hợp lệ'; END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(uid::text || p_request::text, 0));
  SELECT * INTO o FROM public.orders WHERE user_id = uid AND request_id = p_request;
  IF FOUND THEN RETURN o; END IF;

  PERFORM namcumz_private.rate_limit('topup:' || uid::text, 10, 3600);
  SELECT * INTO pkg FROM public.packages WHERE id = p_package AND active FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Gói nạp không tồn tại hoặc đã ngừng hỗ trợ'; END IF;

  order_summary := '[' || p_server || '] [' || pkg.game || '] ' || pkg.name ||
                   E'\nPhương thức: ' || clean_method ||
                   E'\nSĐT Zalo: ' || clean_phone ||
                   CASE WHEN clean_notes <> '' THEN E'\nGhi chú: ' || left(clean_notes, 500) ELSE '' END;

  INSERT INTO public.orders (content, game_server, request_id, kind, package_id)
  VALUES (order_summary, p_server, p_request, 'topup', pkg.id)
  RETURNING * INTO o;

  UPDATE public.orders
  SET price = pkg.price, required_amount = pkg.price, quote_accepted = true
  WHERE id = o.id
  RETURNING * INTO o;

  INSERT INTO public.order_credentials (
    order_id, login_method, account_username, account_password_ciphertext, contact_phone, notes
  ) VALUES (
    o.id, clean_method, clean_acc,
    encode(extensions.pgp_sym_encrypt(clean_pass, namcumz_private.credential_key(), 'cipher-algo=aes256'), 'base64'),
    clean_phone, clean_notes
  );

  RETURN o;
END $fn$;

REVOKE ALL ON FUNCTION public.create_topup_order(uuid, uuid, text, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_topup_order(uuid, uuid, text, text, text, text, text, text) TO authenticated;

-- 2. Upsert all 11 Login games (165 active packages)
INSERT INTO public.packages (id, game, name, price, active, type) VALUES
  ('10000000-0000-0000-0000-000000000001', 'Genshin Impact', 'Không Nguyệt Chúc Phúc (Thẻ Tháng)', 85000, true, 'login'),
  ('10000000-0000-0000-0000-000000000009', 'Genshin Impact', 'Nhật Ký Hành Trình Trân Châu', 190000, true, 'login'),
  ('10000000-0000-0000-0000-000000000010', 'Genshin Impact', 'Bài Ca Trân Châu', 380000, true, 'login'),
  ('10000000-0000-0000-0000-000000000002', 'Genshin Impact', '60 Đá Sáng Thế', 20000, true, 'login'),
  ('10000000-0000-0000-0000-000000000003', 'Genshin Impact', '300 + 30 Đá Sáng Thế', 90000, true, 'login'),
  ('10000000-0000-0000-0000-000000000004', 'Genshin Impact', '980 + 110 Đá Sáng Thế', 270000, true, 'login'),
  ('10000000-0000-0000-0000-000000000005', 'Genshin Impact', '1980 + 260 Đá Sáng Thế', 570000, true, 'login'),
  ('10000000-0000-0000-0000-000000000006', 'Genshin Impact', '3280 + 600 Đá Sáng Thế', 950000, true, 'login'),
  ('10000000-0000-0000-0000-000000000007', 'Genshin Impact', '6480 + 1600 Đá Sáng Thế', 1850000, true, 'login'),
  ('10000000-0000-0000-0000-000000000008', 'Genshin Impact', 'FULL PACK GENSHIN IMPACT', 3800000, true, 'login'),
  ('20000000-0000-0000-0000-000000000001', 'Honkai Star Rail', 'Thẻ Tháng (Chứng Nhận Tiếp Tế)', 105000, true, 'login'),
  ('20000000-0000-0000-0000-000000000008', 'Honkai Star Rail', 'Vinh Quang Khách Vô Danh (BP Thường)', 210000, true, 'login'),
  ('20000000-0000-0000-0000-000000000009', 'Honkai Star Rail', 'Huân Chương Khách Vô Danh (BP VIP)', 440000, true, 'login'),
  ('20000000-0000-0000-0000-000000000002', 'Honkai Star Rail', '60 Mộng Ước Viễn Cổ', 25000, true, 'login'),
  ('20000000-0000-0000-0000-000000000003', 'Honkai Star Rail', '300 + 30 Mộng Ước Viễn Cổ', 105000, true, 'login'),
  ('20000000-0000-0000-0000-000000000004', 'Honkai Star Rail', '980 + 110 Mộng Ước Viễn Cổ', 320000, true, 'login'),
  ('20000000-0000-0000-0000-000000000005', 'Honkai Star Rail', '1980 + 260 Mộng Ước Viễn Cổ', 635000, true, 'login'),
  ('20000000-0000-0000-0000-000000000006', 'Honkai Star Rail', '3280 + 600 Mộng Ước Viễn Cổ', 1060000, true, 'login'),
  ('20000000-0000-0000-0000-000000000007', 'Honkai Star Rail', '6480 + 1600 Mộng Ước Viễn Cổ', 2100000, true, 'login'),
  ('20000000-0000-0000-0000-000000000010', 'Honkai Star Rail', 'Full Combo Tất Cả Gói Mộng Ước Viễn Cổ', 4250000, true, 'login'),
  ('20000000-0000-0000-0000-000000000011', 'Honkai Star Rail', 'Trợ Giúp Khai Phá + Vé Tàu Ưu Đãi', 135000, true, 'login'),
  ('20000000-0000-0000-0000-000000000012', 'Honkai Star Rail', 'Hộp Quà Ưu Đãi Vé Đặc Biệt', 335000, true, 'login'),
  ('40000000-0000-0000-0000-000000000001', 'Wuthering Waves', 'Lunite Subscription (Thẻ Tháng)', 105000, true, 'login'),
  ('40000000-0000-0000-0000-000000000008', 'Wuthering Waves', 'Insider Channel (BP Thường)', 210000, true, 'login'),
  ('40000000-0000-0000-0000-000000000009', 'Wuthering Waves', 'Connoisseur Channel (BP VIP)', 420000, true, 'login'),
  ('40000000-0000-0000-0000-000000000012', 'Wuthering Waves', 'Reprise Bounty (BP Event 5$)', 105000, true, 'login'),
  ('40000000-0000-0000-0000-000000000002', 'Wuthering Waves', '60 Lunites', 25000, true, 'login'),
  ('40000000-0000-0000-0000-000000000003', 'Wuthering Waves', '300 + 30 Lunites', 105000, true, 'login'),
  ('40000000-0000-0000-0000-000000000004', 'Wuthering Waves', '980 + 110 Lunites', 315000, true, 'login'),
  ('40000000-0000-0000-0000-000000000005', 'Wuthering Waves', '1980 + 260 Lunites', 630000, true, 'login'),
  ('40000000-0000-0000-0000-000000000006', 'Wuthering Waves', '3280 + 600 Lunites', 1050000, true, 'login'),
  ('40000000-0000-0000-0000-000000000007', 'Wuthering Waves', '6480 + 1600 Lunites', 2050000, true, 'login'),
  ('40000000-0000-0000-0000-000000000010', 'Wuthering Waves', 'Full Combo Tất Cả Các Gói Lunites', 4150000, true, 'login'),
  ('40000000-0000-0000-0000-000000000011', 'Wuthering Waves', 'Flaming Sakura (Skin Hiyuki 4$)', 85000, true, 'login'),
  ('40000000-0000-0000-0000-000000000013', 'Wuthering Waves', 'Jade Steed''s Radiant Chest (10$)', 215000, true, 'login'),
  ('40000000-0000-0000-0000-000000000014', 'Wuthering Waves', 'Jade Steed''s Forging Chest (10$)', 210000, true, 'login'),
  ('40000000-0000-0000-0000-000000000015', 'Wuthering Waves', 'Dawn Upon Thorns (Skin Cánh 10$)', 215000, true, 'login'),
  ('40000000-0000-0000-0000-000000000016', 'Wuthering Waves', 'Shaftpost Yard''s Monthly Aid (20$)', 420000, true, 'login'),
  ('40000000-0000-0000-0000-000000000017', 'Wuthering Waves', 'Shaftpost Yard''s Tuning Collection (20$)', 420000, true, 'login'),
  ('40000000-0000-0000-0000-000000000018', 'Wuthering Waves', 'Voyaging Star Chassis Set (Skin Xe Aemeath 25$)', 525000, true, 'login'),
  ('40000000-0000-0000-0000-000000000019', 'Wuthering Waves', 'Crystal Sky Chassis Set (Skin Xe Hiyuki 25$)', 525000, true, 'login'),
  ('40000000-0000-0000-0000-000000000020', 'Wuthering Waves', 'Shaftpost Yard''s Radiant Chest (30$)', 630000, true, 'login'),
  ('30000000-0000-0000-0000-000000000001', 'Zenless Zone Zero', 'Hội Viên Inter-Knot (Thẻ Tháng)', 105000, true, 'login'),
  ('30000000-0000-0000-0000-000000000008', 'Zenless Zone Zero', 'Kế Hoạch Trưởng Thành (BP Thường)', 210000, true, 'login'),
  ('30000000-0000-0000-0000-000000000009', 'Zenless Zone Zero', 'Kế Hoạch Cao Cấp (BP VIP)', 420000, true, 'login'),
  ('30000000-0000-0000-0000-000000000002', 'Zenless Zone Zero', '60 Film Trắng Đen', 25000, true, 'login'),
  ('30000000-0000-0000-0000-000000000003', 'Zenless Zone Zero', '300 + 30 Film Trắng Đen', 105000, true, 'login'),
  ('30000000-0000-0000-0000-000000000004', 'Zenless Zone Zero', '980 + 110 Film Trắng Đen', 315000, true, 'login'),
  ('30000000-0000-0000-0000-000000000005', 'Zenless Zone Zero', '1980 + 260 Film Trắng Đen', 630000, true, 'login'),
  ('30000000-0000-0000-0000-000000000006', 'Zenless Zone Zero', '3280 + 600 Film Trắng Đen', 1050000, true, 'login'),
  ('30000000-0000-0000-0000-000000000007', 'Zenless Zone Zero', '6480 + 1600 Film Trắng Đen', 2050000, true, 'login'),
  ('30000000-0000-0000-0000-000000000010', 'Zenless Zone Zero', 'Full Combo Tất Cả Gói x2 Film Trắng Đen', 4200000, true, 'login'),
  ('30000000-0000-0000-0000-000000000011', 'Zenless Zone Zero', 'Phiếu Thưởng Truy Tìm Ánh Sáng (4$)', 85000, true, 'login'),
  ('30000000-0000-0000-0000-000000000012', 'Zenless Zone Zero', 'Hộp "Lời Mời Chân Thành"', 105000, true, 'login'),
  ('30000000-0000-0000-0000-000000000013', 'Zenless Zone Zero', 'Hộp "Lời Mời Yêu Thích"', 210000, true, 'login'),
  ('30000000-0000-0000-0000-000000000014', 'Zenless Zone Zero', 'Hộp "Lời Mời Độc Quyền"', 315000, true, 'login'),
  ('30000000-0000-0000-0000-000000000015', 'Zenless Zone Zero', 'Lời Mời Thịnh Cảnh (15$)', 320000, true, 'login'),
  ('50000000-0000-0000-0000-000000000001', 'Girls'' Frontline 2: Exilium', 'Monthly Incremental Contract (2$)', 50000, true, 'login'),
  ('50000000-0000-0000-0000-000000000002', 'Girls'' Frontline 2: Exilium', 'Monthly Crystal Contract (Thẻ Tháng 5$)', 115000, true, 'login'),
  ('50000000-0000-0000-0000-000000000003', 'Girls'' Frontline 2: Exilium', 'Hunter''s Path (BP Thường)', 230000, true, 'login'),
  ('50000000-0000-0000-0000-000000000004', 'Girls'' Frontline 2: Exilium', 'Broker''s Path (BP VIP)', 460000, true, 'login'),
  ('50000000-0000-0000-0000-000000000005', 'Girls'' Frontline 2: Exilium', '60 Credit Token', 25000, true, 'login'),
  ('50000000-0000-0000-0000-000000000006', 'Girls'' Frontline 2: Exilium', '300 + 30 Credit Token', 115000, true, 'login'),
  ('50000000-0000-0000-0000-000000000007', 'Girls'' Frontline 2: Exilium', '980 + 110 Credit Token', 345000, true, 'login'),
  ('50000000-0000-0000-0000-000000000008', 'Girls'' Frontline 2: Exilium', '1980 + 260 Credit Token', 690000, true, 'login'),
  ('50000000-0000-0000-0000-000000000009', 'Girls'' Frontline 2: Exilium', '3280 + 600 Credit Token', 1150000, true, 'login'),
  ('50000000-0000-0000-0000-000000000010', 'Girls'' Frontline 2: Exilium', '6480 + 1600 Credit Token', 2300000, true, 'login'),
  ('60000000-0000-0000-0000-000000000001', 'Arknights: Endfield', 'Thẻ Tháng', 105000, true, 'login'),
  ('60000000-0000-0000-0000-000000000002', 'Arknights: Endfield', 'Giao Thức Tuỳ Chỉnh (Battle Pass)', 220000, true, 'login'),
  ('60000000-0000-0000-0000-000000000003', 'Arknights: Endfield', '6 Origeometry (2$)', 50000, true, 'login'),
  ('60000000-0000-0000-0000-000000000004', 'Arknights: Endfield', '21 Origeometry (9$)', 210000, true, 'login'),
  ('60000000-0000-0000-0000-000000000005', 'Arknights: Endfield', '34 Origeometry (13$)', 290000, true, 'login'),
  ('60000000-0000-0000-0000-000000000006', 'Arknights: Endfield', '57 Origeometry (21$)', 465000, true, 'login'),
  ('60000000-0000-0000-0000-000000000007', 'Arknights: Endfield', '92 Origeometry (34$)', 750000, true, 'login'),
  ('60000000-0000-0000-0000-000000000008', 'Arknights: Endfield', '194 Origeometry (70$)', 1550000, true, 'login'),
  ('60000000-0000-0000-0000-000000000009', 'Arknights: Endfield', 'Kho Vũ Khí Tầm Nhìn Lớn (1$)', 25000, true, 'login'),
  ('60000000-0000-0000-0000-000000000010', 'Arknights: Endfield', 'Gói Sưu Tập (1$)', 25000, true, 'login'),
  ('60000000-0000-0000-0000-000000000011', 'Arknights: Endfield', 'Gói Vật Tư Hàng Tuần (5$)', 110000, true, 'login'),
  ('60000000-0000-0000-0000-000000000012', 'Arknights: Endfield', 'Gói Cập Nhật Thông Tin Định Danh (5$)', 110000, true, 'login'),
  ('60000000-0000-0000-0000-000000000013', 'Arknights: Endfield', 'Gói Phiếu Kho Vũ Khí Giá Trị (14$)', 320000, true, 'login'),
  ('60000000-0000-0000-0000-000000000014', 'Arknights: Endfield', 'Gói Hỗ Trợ HR (15$)', 335000, true, 'login'),
  ('60000000-0000-0000-0000-000000000015', 'Arknights: Endfield', 'Gói Vật Tư Tháng (15$)', 340000, true, 'login'),
  ('60000000-0000-0000-0000-000000000016', 'Arknights: Endfield', 'Gói Chiêu Mộ (15$)', 340000, true, 'login'),
  ('60000000-0000-0000-0000-000000000017', 'Arknights: Endfield', 'Gói Kho Vũ Khí Lễ Hội Giảm Giá (17$)', 385000, true, 'login'),
  ('60000000-0000-0000-0000-000000000018', 'Arknights: Endfield', 'Gói Đa Năng (20$)', 450000, true, 'login'),
  ('60000000-0000-0000-0000-000000000019', 'Arknights: Endfield', 'Gói Dòng Giao Thức (30$)', 680000, true, 'login'),
  ('60000000-0000-0000-0000-000000000020', 'Arknights: Endfield', 'Gói Mừng Đồng Hành (45$)', 990000, true, 'login'),
  ('70000000-0000-0000-0000-000000000001', 'Where Winds Meet', 'Monthly Pass (Thẻ Tháng)', 100000, true, 'login'),
  ('70000000-0000-0000-0000-000000000002', 'Where Winds Meet', 'Elite Battle Pass (BP Thường)', 205000, true, 'login'),
  ('70000000-0000-0000-0000-000000000003', 'Where Winds Meet', 'Premium Battle Pass (BP VIP)', 405000, true, 'login'),
  ('70000000-0000-0000-0000-000000000004', 'Where Winds Meet', 'Bộ Ngoại Hình Thanh Ngọc Ấn (10$ - Cần mở BP)', 210000, true, 'login'),
  ('70000000-0000-0000-0000-000000000005', 'Where Winds Meet', '60 Echo Beads', 25000, true, 'login'),
  ('70000000-0000-0000-0000-000000000006', 'Where Winds Meet', '180 Echo Beads', 65000, true, 'login'),
  ('70000000-0000-0000-0000-000000000007', 'Where Winds Meet', '300 + 30 Echo Beads', 105000, true, 'login'),
  ('70000000-0000-0000-0000-000000000008', 'Where Winds Meet', '600 + 68 Echo Beads', 205000, true, 'login'),
  ('70000000-0000-0000-0000-000000000009', 'Where Winds Meet', '900 + 115 Echo Beads', 305000, true, 'login'),
  ('70000000-0000-0000-0000-000000000010', 'Where Winds Meet', '1800 + 268 Echo Beads', 610000, true, 'login'),
  ('70000000-0000-0000-0000-000000000011', 'Where Winds Meet', '3000 + 458 Echo Beads (Xếp hàng ưu đãi)', 950000, true, 'login'),
  ('70000000-0000-0000-0000-000000000012', 'Where Winds Meet', '3000 + 458 Echo Beads (Nạp nhanh)', 1010000, true, 'login'),
  ('70000000-0000-0000-0000-000000000013', 'Where Winds Meet', '6000 + 1200 Echo Beads (Xếp hàng ưu đãi)', 1900000, true, 'login'),
  ('70000000-0000-0000-0000-000000000014', 'Where Winds Meet', '6000 + 1200 Echo Beads (Nạp nhanh)', 2020000, true, 'login'),
  ('70000000-0000-0000-0000-000000000015', 'Where Winds Meet', 'Full Tất Cả Các Gói Echo Beads', 4250000, true, 'login'),
  ('70000000-0000-0000-0000-000000000016', 'Where Winds Meet', 'Combo 3 Gói [6000 + 1200] Echo Beads', 5950000, true, 'login'),
  ('70000000-0000-0000-0000-000000000017', 'Where Winds Meet', 'Combo 5 Gói [6000 + 1200] Echo Beads', 9850000, true, 'login'),
  ('70000000-0000-0000-0000-000000000018', 'Where Winds Meet', 'Combo 10 Gói [6000 + 1200] Echo Beads', 19500000, true, 'login'),
  ('80000000-0000-0000-0000-000000000001', 'Reverse: 1999', 'Roaring Month (Thẻ Tháng)', 115000, true, 'login'),
  ('80000000-0000-0000-0000-000000000002', 'Reverse: 1999', 'Collector''s Edition (BP Thường)', 230000, true, 'login'),
  ('80000000-0000-0000-0000-000000000003', 'Reverse: 1999', 'Deluxe Edition (BP VIP)', 345000, true, 'login'),
  ('80000000-0000-0000-0000-000000000004', 'Reverse: 1999', 'Skin Brume', 230000, true, 'login'),
  ('80000000-0000-0000-0000-000000000005', 'Reverse: 1999', 'Skin Enigma', 230000, true, 'login'),
  ('80000000-0000-0000-0000-000000000006', 'Reverse: 1999', 'Skin Ms.Stranger', 230000, true, 'login'),
  ('80000000-0000-0000-0000-000000000007', 'Reverse: 1999', '60 Crystal Drops', 25000, true, 'login'),
  ('80000000-0000-0000-0000-000000000008', 'Reverse: 1999', '300 + 30 Crystal Drops', 115000, true, 'login'),
  ('80000000-0000-0000-0000-000000000009', 'Reverse: 1999', '980 + 150 Crystal Drops', 345000, true, 'login'),
  ('80000000-0000-0000-0000-000000000010', 'Reverse: 1999', '1980 + 400 Crystal Drops', 690000, true, 'login'),
  ('80000000-0000-0000-0000-000000000011', 'Reverse: 1999', '3280 + 800 Crystal Drops', 1150000, true, 'login'),
  ('80000000-0000-0000-0000-000000000012', 'Reverse: 1999', '6480 + 1900 Crystal Drops', 2250000, true, 'login'),
  ('80000000-0000-0000-0000-000000000013', 'Reverse: 1999', 'Gói nạp 1$ bất kỳ (Ghi tên gói ở ghi chú)', 25000, true, 'login'),
  ('80000000-0000-0000-0000-000000000014', 'Reverse: 1999', 'Gói nạp 3$ bất kỳ (Ghi tên gói ở ghi chú)', 70000, true, 'login'),
  ('80000000-0000-0000-0000-000000000015', 'Reverse: 1999', 'Gói nạp 4$ bất kỳ (Ghi tên gói ở ghi chú)', 95000, true, 'login'),
  ('80000000-0000-0000-0000-000000000016', 'Reverse: 1999', 'Gói nạp 5$ bất kỳ (Ghi tên gói ở ghi chú)', 115000, true, 'login'),
  ('80000000-0000-0000-0000-000000000017', 'Reverse: 1999', 'Gói nạp 9$ bất kỳ (Ghi tên gói ở ghi chú)', 210000, true, 'login'),
  ('80000000-0000-0000-0000-000000000018', 'Reverse: 1999', 'Gói nạp 10$ bất kỳ (Ghi tên gói ở ghi chú)', 230000, true, 'login'),
  ('80000000-0000-0000-0000-000000000019', 'Reverse: 1999', 'Gói nạp 11$ bất kỳ (Ghi tên gói ở ghi chú)', 255000, true, 'login'),
  ('80000000-0000-0000-0000-000000000020', 'Reverse: 1999', 'Gói nạp 15$ bất kỳ (Ghi tên gói ở ghi chú)', 330000, true, 'login'),
  ('90000000-0000-0000-0000-000000000001', 'Neverness to Everness', 'Riftcrystal Permit (Thẻ Tháng)', 100000, true, 'login'),
  ('90000000-0000-0000-0000-000000000002', 'Neverness to Everness', 'Elite Hunter Supplies (Battle Pass 10$)', 200000, true, 'login'),
  ('90000000-0000-0000-0000-000000000003', 'Neverness to Everness', 'Honor Hunter Supplies (Battle Pass 20$)', 400000, true, 'login'),
  ('90000000-0000-0000-0000-000000000004', 'Neverness to Everness', '60 Riftcrystal', 25000, true, 'login'),
  ('90000000-0000-0000-0000-000000000005', 'Neverness to Everness', '300 Riftcrystal', 100000, true, 'login'),
  ('90000000-0000-0000-0000-000000000006', 'Neverness to Everness', '980 Riftcrystal', 300000, true, 'login'),
  ('90000000-0000-0000-0000-000000000007', 'Neverness to Everness', '1980 Riftcrystal', 600000, true, 'login'),
  ('90000000-0000-0000-0000-000000000008', 'Neverness to Everness', '3280 Riftcrystal', 1000000, true, 'login'),
  ('90000000-0000-0000-0000-000000000009', 'Neverness to Everness', '6480 Riftcrystal', 1950000, true, 'login'),
  ('90000000-0000-0000-0000-000000000010', 'Neverness to Everness', 'Single Roll Bundle (1$)', 25000, true, 'login'),
  ('90000000-0000-0000-0000-000000000011', 'Neverness to Everness', 'Limited Press Arc Pack (3$)', 60000, true, 'login'),
  ('90000000-0000-0000-0000-000000000012', 'Neverness to Everness', 'Diversified Assets Pack (5$)', 100000, true, 'login'),
  ('90000000-0000-0000-0000-000000000013', 'Neverness to Everness', 'Connection Bond Bundle (6$)', 120000, true, 'login'),
  ('90000000-0000-0000-0000-000000000014', 'Neverness to Everness', 'Treasure Bond Bundle (6$)', 120000, true, 'login'),
  ('90000000-0000-0000-0000-000000000015', 'Neverness to Everness', 'De-noise Sustain Pack (10$)', 200000, true, 'login'),
  ('90000000-0000-0000-0000-000000000016', 'Neverness to Everness', 'Forward Momentum Skin Bundle (10$)', 200000, true, 'login'),
  ('90000000-0000-0000-0000-000000000017', 'Neverness to Everness', 'Dial Dice Pack (15$)', 300000, true, 'login'),
  ('90000000-0000-0000-0000-000000000018', 'Neverness to Everness', 'Echo Research Pack (15$)', 300000, true, 'login'),
  ('90000000-0000-0000-0000-000000000019', 'Neverness to Everness', 'Resolve Research Pack (15$)', 300000, true, 'login'),
  ('90000000-0000-0000-0000-000000000020', 'Neverness to Everness', 'Resolve Dice Pack (15$)', 300000, true, 'login'),
  ('a0000000-0000-0000-0000-000000000001', 'Đấu La Đại Lục: Thế Giới Săn Hồn', 'Thẻ Tháng Cổ Điển (5$)', 120000, true, 'login'),
  ('a0000000-0000-0000-0000-000000000002', 'Đấu La Đại Lục: Thế Giới Săn Hồn', 'Thẻ Tháng Đặc Quyền (10$)', 240000, true, 'login'),
  ('a0000000-0000-0000-0000-000000000003', 'Đấu La Đại Lục: Thế Giới Săn Hồn', 'Thẻ Vĩnh Viễn (20$)', 460000, true, 'login'),
  ('a0000000-0000-0000-0000-000000000004', 'Đấu La Đại Lục: Thế Giới Săn Hồn', 'Quà Tháng Bậc Linh (6$)', 145000, true, 'login'),
  ('a0000000-0000-0000-0000-000000000005', 'Đấu La Đại Lục: Thế Giới Săn Hồn', 'Quà Tháng Bậc Thiên (15$)', 360000, true, 'login'),
  ('a0000000-0000-0000-0000-000000000006', 'Đấu La Đại Lục: Thế Giới Săn Hồn', '6 Xu Hải Thần (1$)', 25000, true, 'login'),
  ('a0000000-0000-0000-0000-000000000007', 'Đấu La Đại Lục: Thế Giới Săn Hồn', '18 Xu Hải Thần (3$)', 75000, true, 'login'),
  ('a0000000-0000-0000-0000-000000000008', 'Đấu La Đại Lục: Thế Giới Săn Hồn', '30 Xu Hải Thần (5$)', 120000, true, 'login'),
  ('a0000000-0000-0000-0000-000000000009', 'Đấu La Đại Lục: Thế Giới Săn Hồn', '45 Xu Hải Thần (7$)', 170000, true, 'login'),
  ('a0000000-0000-0000-0000-000000000010', 'Đấu La Đại Lục: Thế Giới Săn Hồn', '68 Xu Hải Thần (10$)', 240000, true, 'login'),
  ('a0000000-0000-0000-0000-000000000011', 'Đấu La Đại Lục: Thế Giới Săn Hồn', '78 Xu Hải Thần (12$)', 290000, true, 'login'),
  ('a0000000-0000-0000-0000-000000000012', 'Đấu La Đại Lục: Thế Giới Săn Hồn', '128 Xu Hải Thần (20$)', 480000, true, 'login'),
  ('a0000000-0000-0000-0000-000000000013', 'Đấu La Đại Lục: Thế Giới Săn Hồn', '198 Xu Hải Thần (30$)', 720000, true, 'login'),
  ('a0000000-0000-0000-0000-000000000014', 'Đấu La Đại Lục: Thế Giới Săn Hồn', '328 Xu Hải Thần (50$)', 1200000, true, 'login'),
  ('a0000000-0000-0000-0000-000000000015', 'Đấu La Đại Lục: Thế Giới Săn Hồn', '648 Xu Hải Thần (100$)', 2350000, true, 'login'),
  ('b0000000-0000-0000-0000-000000000002', 'Umamusume: Pretty Derby', 'Daily Carats Pack', 160000, true, 'login'),
  ('b0000000-0000-0000-0000-000000000001', 'Umamusume: Pretty Derby', 'Rookie Starter Pack A', 90000, true, 'login'),
  ('b0000000-0000-0000-0000-000000000003', 'Umamusume: Pretty Derby', '1500 Carats (Limited)', 310000, true, 'login'),
  ('b0000000-0000-0000-0000-000000000004', 'Umamusume: Pretty Derby', 'Any 20.99$ Pack', 470000, true, 'login'),
  ('b0000000-0000-0000-0000-000000000005', 'Umamusume: Pretty Derby', '7500 Carats (Limited)', 1500000, true, 'login')
ON CONFLICT (id) DO UPDATE SET
  game = EXCLUDED.game,
  name = EXCLUDED.name,
  price = EXCLUDED.price,
  active = EXCLUDED.active,
  type = EXCLUDED.type,
  updated_at = now();

INSERT INTO namcumz_private.migrations(version) VALUES ('production_016_topup_catalog')
ON CONFLICT (version) DO UPDATE SET applied_at = now();

NOTIFY pgrst, 'reload schema';
COMMIT;
SELECT 'production_016_topup_catalog installed (165 packages across 11 games)' AS result;
