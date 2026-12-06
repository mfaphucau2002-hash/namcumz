-- Verification for production_016_topup_catalog
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM namcumz_private.migrations WHERE version = 'production_016_topup_catalog') THEN
    RAISE EXCEPTION 'Missing migration marker production_016_topup_catalog';
  END IF;
  IF (SELECT count(*) FROM public.packages WHERE game = 'Genshin Impact' AND active AND type = 'login') < 10 THEN RAISE EXCEPTION 'Missing packages for Genshin Impact'; END IF;
  IF (SELECT count(*) FROM public.packages WHERE game = 'Honkai Star Rail' AND active AND type = 'login') < 12 THEN RAISE EXCEPTION 'Missing packages for Honkai Star Rail'; END IF;
  IF (SELECT count(*) FROM public.packages WHERE game = 'Wuthering Waves' AND active AND type = 'login') < 20 THEN RAISE EXCEPTION 'Missing packages for Wuthering Waves'; END IF;
  IF (SELECT count(*) FROM public.packages WHERE game = 'Zenless Zone Zero' AND active AND type = 'login') < 15 THEN RAISE EXCEPTION 'Missing packages for Zenless Zone Zero'; END IF;
  IF (SELECT count(*) FROM public.packages WHERE game = 'Girls'' Frontline 2: Exilium' AND active AND type = 'login') < 10 THEN RAISE EXCEPTION 'Missing packages for Girls'' Frontline 2: Exilium'; END IF;
  IF (SELECT count(*) FROM public.packages WHERE game = 'Arknights: Endfield' AND active AND type = 'login') < 20 THEN RAISE EXCEPTION 'Missing packages for Arknights: Endfield'; END IF;
  IF (SELECT count(*) FROM public.packages WHERE game = 'Where Winds Meet' AND active AND type = 'login') < 18 THEN RAISE EXCEPTION 'Missing packages for Where Winds Meet'; END IF;
  IF (SELECT count(*) FROM public.packages WHERE game = 'Reverse: 1999' AND active AND type = 'login') < 20 THEN RAISE EXCEPTION 'Missing packages for Reverse: 1999'; END IF;
  IF (SELECT count(*) FROM public.packages WHERE game = 'Neverness to Everness' AND active AND type = 'login') < 20 THEN RAISE EXCEPTION 'Missing packages for Neverness to Everness'; END IF;
  IF (SELECT count(*) FROM public.packages WHERE game = 'Đấu La Đại Lục: Thế Giới Săn Hồn' AND active AND type = 'login') < 15 THEN RAISE EXCEPTION 'Missing packages for Đấu La Đại Lục: Thế Giới Săn Hồn'; END IF;
  IF (SELECT count(*) FROM public.packages WHERE game = 'Umamusume: Pretty Derby' AND active AND type = 'login') < 5 THEN RAISE EXCEPTION 'Missing packages for Umamusume: Pretty Derby'; END IF;
  IF (SELECT price FROM public.packages WHERE id = '10000000-0000-0000-0000-000000000001') <> 85000 THEN
    RAISE EXCEPTION 'Genshin Welkin price must remain 85000';
  END IF;
  IF (SELECT price FROM public.packages WHERE id = '20000000-0000-0000-0000-000000000001') <> 105000 THEN
    RAISE EXCEPTION 'HSR Monthly Pass price mismatch';
  END IF;
  IF has_function_privilege('anon', 'public.create_topup_order(uuid,uuid,text,text,text,text,text,text)', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'public.create_topup_order(uuid,uuid,text,text,text,text,text,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'create_topup_order grants are incorrect';
  END IF;
END $$;
SELECT 'production_016_verify passed' AS result;
