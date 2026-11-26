-- =====================================================================================
-- ReSkin Marketplace — Seed Data (Môi trường mô phỏng ĐH FTU)
-- -------------------------------------------------------------------------------------
-- Bao gồm:
--   * 5 tài khoản mẫu (Minh Anh - người mua chính tại ĐH FTU; Khánh Linh & Thảo Vy -
--     2 người bán uy tín tại FTU; Hải Yến - người mua phụ; Trọng tài ReSkin - admin).
--   * Digital Skin ID da hỗn hợp + Cool tone cho Minh Anh, 2 món tủ đồ cá nhân +
--     Personal Blacklist (Linalool, Fragrance).
--   * 50 sản phẩm mỹ phẩm pass đang mở bán (available) phủ đều 6 danh mục & có mảng INCI chuẩn.
--   * 2 giao dịch lịch sử đã hoàn tất (đi qua RPC Escrow) để hiển thị tag đánh giá
--     #HàngĐúngMôTả #GóiKỹ5Lớp #ChuẩnBillMall trên public_profiles và khớp 100% sổ cái.
--   * Voucher FREESHIP12 (QR Handshake >= 50.000đ), SHIPZERO16, RESKIN10.
--   * Dữ liệu Watchlists để kiểm thử Reverse Wishlist & Trigger thông báo tự động.
-- =====================================================================================

begin;

-- -------------------------------------------------------------------------------------
-- 1. TÀI KHOẢN MẪU (auth.users -> trigger tự tạo public.profiles)
--    Mật khẩu demo (nếu đăng nhập cục bộ): Reskin@2026
-- -------------------------------------------------------------------------------------
do $$
declare
  v_pw text := extensions.crypt('Reskin@2026', extensions.gen_salt('bf'));
begin
  insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) values
    (
      '11111111-1111-4111-8111-111111111111',
      '00000000-0000-0000-0000-000000000000',
      'authenticated', 'authenticated',
      'minhanh@ftu.edu.vn', v_pw, now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Minh Anh","avatar_url":"https://i.pravatar.cc/160?img=47"}'::jsonb,
      now() - interval '60 days', now()
    ),
    (
      '22222222-2222-4222-8222-222222222222',
      '00000000-0000-0000-0000-000000000000',
      'authenticated', 'authenticated',
      'khanhlinh@ftu.edu.vn', v_pw, now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Khánh Linh (FTU K62)","avatar_url":"https://i.pravatar.cc/160?img=32"}'::jsonb,
      now() - interval '120 days', now()
    ),
    (
      '33333333-3333-4333-8333-333333333333',
      '00000000-0000-0000-0000-000000000000',
      'authenticated', 'authenticated',
      'thaovy@ftu.edu.vn', v_pw, now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Thảo Vy (FTU K61)","avatar_url":"https://i.pravatar.cc/160?img=25"}'::jsonb,
      now() - interval '95 days', now()
    ),
    (
      '44444444-4444-4444-8444-444444444444',
      '00000000-0000-0000-0000-000000000000',
      'authenticated', 'authenticated',
      'arbiter@reskin.vn', v_pw, now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Trọng tài ReSkin","avatar_url":"https://api.dicebear.com/9.x/initials/png?seed=RS"}'::jsonb,
      now() - interval '180 days', now()
    ),
    (
      '55555555-5555-4555-8555-555555555555',
      '00000000-0000-0000-0000-000000000000',
      'authenticated', 'authenticated',
      'haiyen@ftu.edu.vn', v_pw, now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Hải Yến (FTU K63)","avatar_url":"https://i.pravatar.cc/160?img=44"}'::jsonb,
      now() - interval '45 days', now()
    )
  on conflict (id) do nothing;
end;
$$;

-- Cập nhật hồ sơ chi tiết + Digital Skin ID + chỉ số tín nhiệm
update public.profiles
set
  full_name   = 'Minh Anh',
  avatar_url  = 'https://i.pravatar.cc/160?img=47',
  campus_area = 'ĐH FTU',
  digital_skin_id = '{
    "skin_type": "combination",
    "undertone": "Cool",
    "irritation_history": ["Alcohol Denat", "Fragrance", "Linalool"],
    "active_ingredients": ["Niacinamide", "Retinol"],
    "skin_concerns": ["acne", "pores", "oil_control", "dark_spots"],
    "completed_at": "2026-11-20T09:00:00Z"
  }'::jsonb,
  trust_score = 100
where id = '11111111-1111-4111-8111-111111111111';

update public.profiles
set
  full_name              = 'Khánh Linh (FTU K62)',
  avatar_url             = 'https://i.pravatar.cc/160?img=32',
  campus_area            = 'ĐH FTU',
  trust_score            = 98,
  completed_orders_count = 13,
  total_orders_count     = 13,
  avg_packing_minutes    = 35
where id = '22222222-2222-4222-8222-222222222222';

update public.profiles
set
  full_name              = 'Thảo Vy (FTU K61)',
  avatar_url             = 'https://i.pravatar.cc/160?img=25',
  campus_area            = 'ĐH FTU',
  trust_score            = 96,
  completed_orders_count = 8,
  total_orders_count     = 9,
  avg_packing_minutes    = 48
where id = '33333333-3333-4333-8333-333333333333';

update public.profiles
set
  full_name   = 'Trọng tài ReSkin',
  campus_area = 'ĐH FTU',
  is_admin    = true
where id = '44444444-4444-4444-8444-444444444444';

update public.profiles
set
  full_name   = 'Hải Yến (FTU K63)',
  avatar_url  = 'https://i.pravatar.cc/160?img=44',
  campus_area = 'ĐH FTU',
  digital_skin_id = '{
    "skin_type": "oily",
    "undertone": "Warm",
    "irritation_history": ["Mineral Oil"],
    "active_ingredients": ["Salicylic Acid"],
    "skin_concerns": ["acne", "blackheads"],
    "completed_at": "2026-11-18T14:30:00Z"
  }'::jsonb
where id = '55555555-5555-4555-8555-555555555555';

-- Nạp số dư ban đầu qua RPC để 100% khớp sổ cái wallet_transactions
select public.sim_topup_wallet('11111111-1111-4111-8111-111111111111', 500000);
select public.sim_topup_wallet('22222222-2222-4222-8222-222222222222', 200000);
select public.sim_topup_wallet('33333333-3333-4333-8333-333333333333', 150000);
select public.sim_topup_wallet('55555555-5555-4555-8555-555555555555', 450000);

-- -------------------------------------------------------------------------------------
-- 2. TỦ ĐỒ CÁ NHÂN (2 MÓN) & PERSONAL BLACKLIST CỦA MINH ANH
--    * Món 1 (safe, PM): Paula's Choice Retinol mở nắp ~11 tháng -> còn <= 30 ngày PAO
--      (test cảnh báo PAO 30 ngày + Routine Conflict khi xem sản phẩm chứa AHA/BHA).
--    * Món 2 (irritated, BOTH): Tinh chất chứa Fragrance & Linalool -> test Cross-Elimination.
-- -------------------------------------------------------------------------------------
insert into public.user_cabinet_items (
  id, user_id, product_name, brand, inci_ingredients, reaction_status, usage_slot, opened_at, pao_months
) values
  (
    'c1111111-1111-4111-8111-111111111101',
    '11111111-1111-4111-8111-111111111111',
    'Paula''s Choice Clinical 0.3% Retinol + 2% Bakuchiol',
    'Paula''s Choice',
    array['Water', 'Dimethicone', 'Glycerin', 'Bakuchiol', 'Retinol', 'Peptides', 'Ceramide NP', 'Panthenol', 'Allantoin'],
    'safe', 'PM',
    (current_date - interval '11 months 10 days')::date,
    12
  ),
  (
    'c1111111-1111-4111-8111-111111111102',
    '11111111-1111-4111-8111-111111111111',
    'Innisfree Green Tea Seed Serum (bản cũ)',
    'Innisfree',
    array['Water', 'Propanediol', 'Glycerin', 'Camellia Sinensis Seed Extract', 'Alcohol Denat', 'Fragrance', 'Linalool', 'Limonene'],
    'irritated', 'BOTH',
    (current_date - interval '3 months')::date,
    12
  )
on conflict (id) do nothing;

insert into public.user_allergen_blacklist (user_id, inci_name, suspect_score, reason_note)
values
  (
    '11111111-1111-4111-8111-111111111111',
    'Linalool',
    92,
    'Xuất hiện trong Innisfree Green Tea Seed Serum (kích ứng), không có trong các sản phẩm hợp da.'
  ),
  (
    '11111111-1111-4111-8111-111111111111',
    'Fragrance',
    88,
    'Hương liệu tổng hợp có trong lịch sử kích ứng và sản phẩm gắn nhãn đỏ.'
  ),
  (
    '11111111-1111-4111-8111-111111111111',
    'Alcohol Denat',
    84,
    'Cồn khô gây châm chích vùng má da hỗn hợp.'
  )
on conflict (user_id, inci_name) do nothing;

-- -------------------------------------------------------------------------------------
-- 3. 50 SẢN PHẨM MỸ PHẨM PASS THỰC TẾ (ĐANG MỞ BÁN — PHỦ ĐỀU 6 DANH MỤC & ĐẦY ĐỦ INCI)
--    Đồng bộ 100% với src/data/catalog-50.ts
-- -------------------------------------------------------------------------------------
insert into public.products (
  id, seller_id, title, brand, category_slug, product_category, undertone,
  inci_ingredients, key_highlights, price, original_price,
  total_capacity_ml, remaining_capacity_ml, volume_tier, is_opened, opened_at,
  expiry_date, pao_months, pass_reason, meetup_area,
  cover_photo_url, verification_photo_url, invoice_url, batch_code_url,
  batch_code_text, retailer_source, is_verified, status
) values
  -- 1. SKIN1004 Madagascar Centella Air-Fit Suncream Plus SPF 50+ (165.000đ)
  (
    'a0000001-0000-4000-8000-000000000001',
    '22222222-2222-4222-8222-222222222222',
    'Madagascar Centella Air-Fit Suncream Plus SPF 50+',
    'SKIN1004',
    'sunscreen', 'skincare_liquid', 'None',
    array['Centella Asiatica Extract', 'Zinc Oxide', 'Niacinamide', 'Butylene Glycol', 'Glycerin', 'Madecassoside', 'Panthenol'],
    array['Chống nắng vật lý dịu nhẹ', 'Làm dịu da mụn', 'Không cồn & hương liệu', 'Soi đèn còn 90%'],
    165000, 360000, 50, 45, '90-95%', true, (current_date - interval '55 days')::date,
    (current_date + interval '620 days')::date,
    12,
    'Đổi sang kem chống nắng không nâng tone nên pass lại, mới dùng thử 4 lần.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1598440947619-2c35fc9aa908?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/00000001/invoice.webp', '22222222-2222-4222-8222-222222222222/products/00000001/batch.webp',
    'SK104E22', 'Hasaki', true, 'available'
  ),
  -- 2. Beauty of Joseon Relief Sun: Rice + Probiotics SPF 50+ (155.000đ)
  (
    'a0000001-0000-4000-8000-000000000002',
    '33333333-3333-4333-8333-333333333333',
    'Relief Sun: Rice + Probiotics SPF 50+',
    'Beauty of Joseon',
    'sunscreen', 'skincare_liquid', 'None',
    array['Water', 'Oryza Sativa (Rice) Extract', 'Dibutyl Adipate', 'Propanediol', 'Niacinamide', 'Glycerin', 'Tocopherol'],
    array['Nguyên seal 100%', 'Chiết xuất gạo & men vi sinh', 'Lành tính da hỗn hợp', 'Không hương liệu'],
    155000, 320000, 50, 50, 'unopened_100', false, null,
    (current_date + interval '680 days')::date,
    12,
    'Mua combo 2 tuýp ở Hàn về dùng không kịp, pass nguyên seal 1 tuýp.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1611930022073-b7a4ba5fcccd?auto=format&fit=crop&w=800&q=80',
    null, null,
    'BOJ26D14', null, false, 'available'
  ),
  -- 3. La Roche-Posay Anthelios UVMune 400 Invisible Fluid SPF 50+ (275.000đ)
  (
    'a0000001-0000-4000-8000-000000000003',
    '22222222-2222-4222-8222-222222222222',
    'Anthelios UVMune 400 Invisible Fluid SPF 50+',
    'La Roche-Posay',
    'sunscreen', 'skincare_liquid', 'None',
    array['Aqua', 'Alcohol Denat', 'Triethyl Citrate', 'Diisopropyl Sebacate', 'Silica', 'Glycerin', 'Tocopherol'],
    array['Màng lọc Mexoryl 400 chống UVA dài', 'Ráo mịn cực nhanh', 'Chống nước tốt', 'Bill Guardian'],
    275000, 535000, 50, 38, '60-80%', true, (current_date - interval '75 days')::date,
    (current_date + interval '590 days')::date,
    12,
    'Da mình hơi nhạy cảm với cồn khô nên pass cho bạn da dầu khỏe cần kiềm dầu.',
    'Cầu Giấy',
    'https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/00000003/invoice.webp', '22222222-2222-4222-8222-222222222222/products/00000003/batch.webp',
    'LRP400K9', 'Guardian', true, 'available'
  ),
  -- 4. Anessa Perfect UV Sunscreen Skincare Milk SPF 50+ (295.000đ)
  (
    'a0000001-0000-4000-8000-000000000013',
    '33333333-3333-4333-8333-333333333333',
    'Perfect UV Sunscreen Skincare Milk SPF 50+',
    'Anessa',
    'sunscreen', 'skincare_liquid', 'None',
    array['Dimethicone', 'Water', 'Zinc Oxide', 'Alcohol Denat', 'Talc', 'Glycerin', 'Sodium Hyaluronate', 'Fragrance'],
    array['Chống trôi mồ hôi siêu bền', 'Hợp đi biển & thể thao', 'Còn hơn 70% chai 60ml', 'Bill Shopee Mall'],
    295000, 695000, 60, 44, '60-80%', true, (current_date - interval '85 days')::date,
    (current_date + interval '610 days')::date,
    12,
    'Đi thực tập văn phòng ít ra nắng nên pass lại chai sữa vàng bản mới.',
    'Đống Đa',
    'https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80',
    '33333333-3333-4333-8333-333333333333/products/00000013/invoice.webp', '33333333-3333-4333-8333-333333333333/products/00000013/batch.webp',
    'AN26M03', 'Shopee Mall', true, 'available'
  ),
  -- 5. Bioré UV Aqua Rich Watery Essence SPF 50+ (75.000đ)
  (
    'a0000001-0000-4000-8000-000000000014',
    '22222222-2222-4222-8222-222222222222',
    'UV Aqua Rich Watery Essence SPF 50+',
    'Bioré',
    'sunscreen', 'skincare_liquid', 'None',
    array['Water', 'Alcohol Denat', 'Ethylhexyl Methoxycinnamate', 'Glycerin', 'Sodium Hyaluronate', 'Fragrance'],
    array['Chất essence mát lạnh thấm nhanh', 'Giá sinh viên trải nghiệm', 'Còn ~45% tuýp 50g'],
    75000, 215000, 50, 22, '30-50%', true, (current_date - interval '110 days')::date,
    (current_date + interval '520 days')::date,
    12,
    'Chuyển sang dùng kem chống nắng không cồn, pass rẻ cho bạn test kết cấu.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1611930022073-b7a4ba5fcccd?auto=format&fit=crop&w=800&q=80',
    null, null,
    'BR25W11', null, false, 'available'
  ),
  -- 6. MartiDerm The Originals Proteos Screen SPF 50+ Fluid (515.000đ)
  (
    'a0000001-0000-4000-8000-000000000015',
    '33333333-3333-4333-8333-333333333333',
    'The Originals Proteos Screen SPF 50+ Fluid',
    'MartiDerm',
    'sunscreen', 'skincare_liquid', 'None',
    array['Aqua', 'Propanediol', 'Niacinamide', 'Sodium Hyaluronate', 'Glycerin', 'Tocopherol', 'Panthenol'],
    array['Phổ rộng bảo vệ ánh sáng xanh', 'Chứa Proteoglycans & HA', 'Nguyên seal 100%', 'Bill chính hãng Hasaki'],
    515000, 1350000, 40, 40, 'unopened_100', false, null,
    (current_date + interval '700 days')::date,
    12,
    'Săn sale mua dư 1 tuýp nguyên hộp tem phụ, pass lại giá mềm cho chị em.',
    'Cầu Giấy',
    'https://images.unsplash.com/photo-1611930022073-b7a4ba5fcccd?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80',
    '33333333-3333-4333-8333-333333333333/products/00000015/invoice.webp', '33333333-3333-4333-8333-333333333333/products/00000015/batch.webp',
    'MD26P08', 'Hasaki', true, 'available'
  ),
  -- 7. Eucerin Sun Dry Touch Oil Control Gel-Cream SPF 50+ (265.000đ)
  (
    'a0000001-0000-4000-8000-000000000016',
    '22222222-2222-4222-8222-222222222222',
    'Sun Dry Touch Oil Control Gel-Cream SPF 50+',
    'Eucerin',
    'sunscreen', 'skincare_liquid', 'None',
    array['Aqua', 'Glycerin', 'Tapioca Starch', 'L-Carnitine', 'Glycyrrhetinic Acid', 'Niacinamide', 'Zinc PCA'],
    array['Kiềm dầu 8 tiếng cho da mụn', 'Không hương liệu', 'Mới dùng 3 lần còn 92%', 'Bill Watsons'],
    265000, 529000, 50, 46, '90-95%', true, (current_date - interval '40 days')::date,
    (current_date + interval '640 days')::date,
    12,
    'Mùa đông da hơi khô nên đổi sang dòng cấp ẩm, tuýp còn rất đầy.',
    'Đống Đa',
    'https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/00000016/invoice.webp', '22222222-2222-4222-8222-222222222222/products/00000016/batch.webp',
    'EU26C17', 'Watsons', true, 'available'
  ),
  -- 8. Cell Fusion C Laser Sunscreen 100 SPF 50+ PA+++ (130.000đ)
  (
    'a0000001-0000-4000-8000-000000000017',
    '33333333-3333-4333-8333-333333333333',
    'Laser Sunscreen 100 SPF 50+ PA+++',
    'Cell Fusion C',
    'sunscreen', 'skincare_liquid', 'None',
    array['Water', 'Zinc Oxide', 'Cyclopentasiloxane', 'Hydrolyzed Collagen', 'Panthenol', 'Centella Asiatica Extract'],
    array['An toàn cho da sau peel/laser', 'Nâng tone nhẹ tự nhiên', 'Còn ~45% tuýp 50ml'],
    130000, 420000, 50, 22, '30-50%', true, (current_date - interval '130 days')::date,
    (current_date + interval '500 days')::date,
    12,
    'Da phục hồi xong rồi nên pass lại phần còn để bạn mới peel dùng thử.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1598440947619-2c35fc9aa908?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80',
    '33333333-3333-4333-8333-333333333333/products/00000017/invoice.webp', '33333333-3333-4333-8333-333333333333/products/00000017/batch.webp',
    'CFC26L04', 'Shopee Mall', true, 'available'
  ),
  -- 9. The Ordinary Niacinamide 10% + Zinc 1% Serum (120.000đ)
  (
    'a0000001-0000-4000-8000-000000000004',
    '22222222-2222-4222-8222-222222222222',
    'Niacinamide 10% + Zinc 1% Serum',
    'The Ordinary',
    'serum', 'skincare_liquid', 'None',
    array['Aqua', 'Niacinamide', 'Pentylene Glycol', 'Zinc PCA', 'Dimethyl Isosorbide', 'Xanthan Gum', 'Phenoxyethanol'],
    array['Kiềm dầu thu nhỏ lỗ chân lông', 'Hỗ trợ giảm thâm mụn', 'Không cồn & hương liệu', 'Soi đèn gần đầy cổ chai'],
    120000, 230000, 30, 27, '90-95%', true, (current_date - interval '50 days')::date,
    (current_date + interval '540 days')::date,
    12,
    'Lên đời serum B3 20% nên pass lại chai mới mở, soi đèn còn ~90%.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1620916297397-a4a5402a3c6c?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/00000004/invoice.webp', '22222222-2222-4222-8222-222222222222/products/00000004/batch.webp',
    'TO26K09', 'Watsons', true, 'available'
  ),
  -- 10. Paula's Choice Skin Perfecting 2% BHA Liquid Exfoliant (185.000đ)
  (
    'a0000001-0000-4000-8000-000000000005',
    '33333333-3333-4333-8333-333333333333',
    'Skin Perfecting 2% BHA Liquid Exfoliant',
    'Paula''s Choice',
    'serum', 'skincare_liquid', 'None',
    array['Water', 'Methylpropanediol', 'Butylene Glycol', 'Salicylic Acid', 'Camellia Oleifera Leaf Extract', 'Polysorbate 20'],
    array['BHA 2% sạch sâu lỗ chân lông', 'Giảm mụn đầu đen & sợi bã nhờn', 'Không hương liệu', 'Còn 75% chai 118ml'],
    185000, 899000, 118, 88, '60-80%', true, (current_date - interval '115 days')::date,
    (current_date + interval '510 days')::date,
    12,
    'Đang dùng Retinol mỗi tối sợ xung đột BHA nên pass lại chai còn nhiều.',
    'Cầu Giấy',
    'https://images.unsplash.com/photo-1617897903246-719242758050?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=800&q=80',
    '33333333-3333-4333-8333-333333333333/products/00000005/invoice.webp', '33333333-3333-4333-8333-333333333333/products/00000005/batch.webp',
    'PC26BHA2', 'Shopee Mall', true, 'available'
  ),
  -- 11. Dear, Klairs Freshly Juiced Vitamin Drop 5% Vitamin C (135.000đ)
  (
    'a0000001-0000-4000-8000-000000000009',
    '33333333-3333-4333-8333-333333333333',
    'Freshly Juiced Vitamin Drop 5% Vitamin C',
    'Dear, Klairs',
    'serum', 'skincare_liquid', 'None',
    array['Water', 'Propylene Glycol', 'Ascorbic Acid', 'Centella Asiatica Extract', 'Sodium Ascorbyl Phosphate', 'Glycerin'],
    array['Vitamin C 5% dịu nhẹ', 'Giá trải nghiệm hoạt chất', 'Bảo quản tủ lạnh trong veo', 'PAO còn ~6 tuần'],
    135000, 350000, 35, 15, '30-50%', true, (current_date - interval '145 days')::date,
    (current_date + interval '420 days')::date,
    6,
    'Dùng gần hết muốn nâng lên Vitamin C 15%, pass rẻ cho bạn test hợp da.',
    'Cầu Giấy',
    'https://images.unsplash.com/photo-1611080626919-7cf5a9dbab5b?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=800&q=80',
    '33333333-3333-4333-8333-333333333333/products/00000009/invoice.webp', '33333333-3333-4333-8333-333333333333/products/00000009/batch.webp',
    'KL26F11', 'Hasaki', true, 'available'
  ),
  -- 12. Estée Lauder Advanced Night Repair Synchronized Multi-Recovery Complex (580.000đ)
  (
    'a0000001-0000-4000-8000-000000000018',
    '22222222-2222-4222-8222-222222222222',
    'Advanced Night Repair Synchronized Multi-Recovery Complex',
    'Estée Lauder',
    'serum', 'skincare_liquid', 'None',
    array['Water', 'Bifida Ferment Lysate', 'Propanediol', 'Sodium Hyaluronate', 'Tripeptide-32', 'Caffeine', 'Panthenol'],
    array['Serum phục hồi đêm huyền thoại', 'Không dầu khoáng & hương liệu', 'Còn ~70% chai 30ml', 'Bill chính hãng Mall'],
    580000, 2250000, 30, 21, '60-80%', true, (current_date - interval '95 days')::date,
    (current_date + interval '720 days')::date,
    24,
    'Được tặng chai 50ml mới nên pass chai 30ml đang dùng dở, soi đèn rất rõ.',
    'Đống Đa',
    'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/00000018/invoice.webp', '22222222-2222-4222-8222-222222222222/products/00000018/batch.webp',
    'EL26ANR4', 'Shopee Mall', true, 'available'
  ),
  -- 13. Torriden Dive-In Low Molecule Hyaluronic Acid Serum (215.000đ)
  (
    'a0000001-0000-4000-8000-000000000019',
    '33333333-3333-4333-8333-333333333333',
    'Dive-In Low Molecule Hyaluronic Acid Serum',
    'Torriden',
    'serum', 'skincare_liquid', 'None',
    array['Water', 'Butylene Glycol', 'Glycerin', 'Sodium Hyaluronate', 'Panthenol', 'Allantoin', 'Madecassoside'],
    array['Cấp ẩm 5D HA siêu thấm', 'Làm dịu da tức thì', 'Nguyên seal 100%', 'Bill Olive Young'],
    215000, 420000, 50, 50, 'unopened_100', false, null,
    (current_date + interval '710 days')::date,
    12,
    'Mua set 2 chai ở Olive Young dùng không hết, pass chai mới nguyên hộp.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1620916297397-a4a5402a3c6c?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=800&q=80',
    '33333333-3333-4333-8333-333333333333/products/00000019/invoice.webp', '33333333-3333-4333-8333-333333333333/products/00000019/batch.webp',
    'TR26HA07', 'Olive Young / Xách tay có bill', true, 'available'
  ),
  -- 14. GoodnDoc Hydra B5 Serum Phục Hồi Cấp Ẩm (195.000đ)
  (
    'a0000001-0000-4000-8000-000000000020',
    '22222222-2222-4222-8222-222222222222',
    'Hydra B5 Serum Phục Hồi Cấp Ẩm',
    'GoodnDoc',
    'serum', 'skincare_liquid', 'None',
    array['Water', 'Panthenol', 'Niacinamide', 'Sodium Hyaluronate', 'Adenosine', 'Allantoin', 'Glycerin'],
    array['Vitamin B5 + Niacinamide phục hồi da', 'Hợp da treatment Retinol', 'Còn 92% mới nhỏ vài giọt'],
    195000, 450000, 30, 28, '90-95%', true, (current_date - interval '30 days')::date,
    (current_date + interval '650 days')::date,
    12,
    'Đổi sang kem dưỡng B5 dạng đặc nên pass lại serum mới mở tháng trước.',
    'Cầu Giấy',
    'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/00000020/invoice.webp', '22222222-2222-4222-8222-222222222222/products/00000020/batch.webp',
    'GD26B512', 'Hasaki', true, 'available'
  ),
  -- 15. Balance Active Formula Niacinamide 15% Blemish Recovery Serum (55.000đ)
  (
    'a0000001-0000-4000-8000-000000000021',
    '33333333-3333-4333-8333-333333333333',
    'Niacinamide 15% Blemish Recovery Serum',
    'Balance Active Formula',
    'serum', 'skincare_liquid', 'None',
    array['Aqua', 'Niacinamide', 'Propylene Glycol', 'Butylene Glycol', 'Panthenol', 'Phenoxyethanol'],
    array['Niacinamide 15% giá sinh viên', 'Không hương liệu', 'Còn ~45% chai 30ml để test'],
    55000, 155000, 30, 14, '30-50%', true, (current_date - interval '100 days')::date,
    (current_date + interval '490 days')::date,
    12,
    'Pass rẻ cho bạn sinh viên muốn thử nồng độ B3 15% trước khi mua full.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1620916297397-a4a5402a3c6c?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=800&q=80',
    null, null,
    'BA25N15', null, false, 'available'
  ),
  -- 16. Garnier Bright Complete 30X Vitamin C Booster Serum (110.000đ)
  (
    'a0000001-0000-4000-8000-000000000022',
    '22222222-2222-4222-8222-222222222222',
    'Bright Complete 30X Vitamin C Booster Serum',
    'Garnier',
    'serum', 'skincare_liquid', 'None',
    array['Aqua', 'Glycerin', 'Alcohol Denat', 'Ethyl Ascorbic Acid', 'Niacinamide', 'Salicylic Acid', 'Fragrance', 'Limonene'],
    array['Sáng da mờ thâm nhanh', 'Thấm ráo không bết', 'Còn 70% chai 30ml'],
    110000, 259000, 30, 21, '60-80%', true, (current_date - interval '70 days')::date,
    (current_date + interval '560 days')::date,
    12,
    'Mình không hợp mùi hương chanh nên pass lại cho bạn cần mờ thâm nhanh.',
    'Đống Đa',
    'https://images.unsplash.com/photo-1611080626919-7cf5a9dbab5b?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/00000022/invoice.webp', '22222222-2222-4222-8222-222222222222/products/00000022/batch.webp',
    'GN26VC30', 'Guardian', true, 'available'
  ),
  -- 17. SkinCeuticals C E Ferulic Antioxidant Serum (bản 15ml) (680.000đ)
  (
    'a0000001-0000-4000-8000-000000000023',
    '33333333-3333-4333-8333-333333333333',
    'C E Ferulic Antioxidant Serum (bản 15ml)',
    'SkinCeuticals',
    'serum', 'skincare_liquid', 'None',
    array['Aqua', 'Ethoxydiglycol', 'Ascorbic Acid', 'Glycerin', 'Propylene Glycol', 'Tocopherol', 'Ferulic Acid'],
    array['15% L-Ascorbic Acid + Vitamin E + Ferulic', 'Bản 15ml cao cấp soi đèn còn 70%', 'Không hương liệu', 'Bill chính hãng'],
    680000, 2100000, 15, 10.5, '60-80%', true, (current_date - interval '45 days')::date,
    (current_date + interval '430 days')::date,
    6,
    'Bảo quản tủ lạnh từ ngày đầu, nước còn vàng nhạt chuẩn, pass vì đổi routine.',
    'Đống Đa',
    'https://images.unsplash.com/photo-1611080626919-7cf5a9dbab5b?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=800&q=80',
    '33333333-3333-4333-8333-333333333333/products/00000023/invoice.webp', '33333333-3333-4333-8333-333333333333/products/00000023/batch.webp',
    'SC26CEF1', 'Shopee Mall', true, 'available'
  ),
  -- 18. CeraVe Moisturizing Cream Phục Hồi Hàng Rào Da (175.000đ)
  (
    'a0000001-0000-4000-8000-000000000006',
    '22222222-2222-4222-8222-222222222222',
    'Moisturizing Cream Phục Hồi Hàng Rào Da',
    'CeraVe',
    'moisturizer', 'skincare_liquid', 'None',
    array['Aqua', 'Glycerin', 'Cetearyl Alcohol', 'Ceramide NP', 'Ceramide AP', 'Ceramide EOP', 'Sodium Hyaluronate'],
    array['3 Ceramides thiết yếu + HA', 'Không hương liệu', 'Còn ~75% hũ 177ml', 'Bill Guardian'],
    175000, 345000, 177, 132, '60-80%', true, (current_date - interval '80 days')::date,
    (current_date + interval '620 days')::date,
    12,
    'Hũ lớn dùng lâu hết, luôn lấy bằng thìa sạch nên rất vệ sinh.',
    'Đống Đa',
    'https://images.unsplash.com/photo-1570194065650-d99fb4b8ccb0?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/00000006/invoice.webp', '22222222-2222-4222-8222-222222222222/products/00000006/batch.webp',
    'CV26MC02', 'Guardian', true, 'available'
  ),
  -- 19. Dear, Klairs Midnight Blue Calming Cream 30ml (195.000đ)
  (
    'a0000001-0000-4000-8000-000000000024',
    '33333333-3333-4333-8333-333333333333',
    'Midnight Blue Calming Cream 30ml',
    'Dear, Klairs',
    'moisturizer', 'skincare_liquid', 'None',
    array['Water', 'Cetyl Ethylhexanoate', 'Butylene Glycol', 'Glycerin', 'Centella Asiatica Extract', 'Guaiazulene', 'Ceramide NP'],
    array['Làm dịu da đỏ sau nặn mụn/đi nắng', 'Không cồn & hương liệu', 'Mới mở còn 90%', 'Bill Hasaki'],
    195000, 365000, 30, 27, '90-95%', true, (current_date - interval '35 days')::date,
    (current_date + interval '600 days')::date,
    12,
    'Da đã hết kích ứng nên pass tuýp màu xanh lam còn gần như mới.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1570194065650-d99fb4b8ccb0?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1611930022073-b7a4ba5fcccd?auto=format&fit=crop&w=800&q=80',
    '33333333-3333-4333-8333-333333333333/products/00000024/invoice.webp', '33333333-3333-4333-8333-333333333333/products/00000024/batch.webp',
    'KL26MB09', 'Hasaki', true, 'available'
  ),
  -- 20. Illiyoon Ceramide Ato Concentrate Cream 200ml (260.000đ)
  (
    'a0000001-0000-4000-8000-000000000025',
    '22222222-2222-4222-8222-222222222222',
    'Ceramide Ato Concentrate Cream 200ml',
    'Illiyoon',
    'moisturizer', 'skincare_liquid', 'None',
    array['Water', 'Butylene Glycol', 'Glycerin', 'Ceramide NP', 'Squalane', 'Tocopherol', 'Allantoin'],
    array['Hạt Ceramide tan thấm mịn', 'Không hương liệu, cực lành tính', 'Nguyên seal 100% tuýp 200ml'],
    260000, 420000, 200, 200, 'unopened_100', false, null,
    (current_date + interval '740 days')::date,
    12,
    'Order dư từ Hàn, còn nguyên tem niêm phong nắp tuýp.',
    'Cầu Giấy',
    'https://images.unsplash.com/photo-1611930022073-b7a4ba5fcccd?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/00000025/invoice.webp', '22222222-2222-4222-8222-222222222222/products/00000025/batch.webp',
    'IL26AT04', 'Olive Young / Xách tay có bill', true, 'available'
  ),
  -- 21. Laneige Water Bank Blue Hyaluronic Cream Moisturizer (340.000đ)
  (
    'a0000001-0000-4000-8000-000000000026',
    '33333333-3333-4333-8333-333333333333',
    'Water Bank Blue Hyaluronic Cream Moisturizer',
    'Laneige',
    'moisturizer', 'skincare_liquid', 'None',
    array['Water', 'Butylene Glycol', 'Glycerin', 'Squalane', 'Hydrolyzed Hyaluronic Acid', 'Fragrance', 'Limonene', 'Linalool'],
    array['Cấp ẩm 100H kết cấu mềm mịn', 'Còn ~75% hũ 50ml', 'Bill Shopee Mall'],
    340000, 950000, 50, 38, '60-80%', true, (current_date - interval '90 days')::date,
    (current_date + interval '630 days')::date,
    12,
    'Mùi thơm dịu nhưng mình chuyển sang dòng không mùi nên pass lại.',
    'Đống Đa',
    'https://images.unsplash.com/photo-1612817288484-6f916006741a?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80',
    '33333333-3333-4333-8333-333333333333/products/00000026/invoice.webp', '33333333-3333-4333-8333-333333333333/products/00000026/batch.webp',
    'LN26WB05', 'Shopee Mall', true, 'available'
  ),
  -- 22. Neutrogena Hydro Boost Water Gel 50g (95.000đ)
  (
    'a0000001-0000-4000-8000-000000000027',
    '22222222-2222-4222-8222-222222222222',
    'Hydro Boost Water Gel 50g',
    'Neutrogena',
    'moisturizer', 'skincare_liquid', 'None',
    array['Water', 'Dimethicone', 'Glycerin', 'Sodium Hyaluronate', 'Fragrance'],
    array['Gel nước mát thấm tức thì cho da dầu', 'Còn ~45% hũ 50g', 'Giá mềm trải nghiệm'],
    95000, 349000, 50, 22, '30-50%', true, (current_date - interval '125 days')::date,
    (current_date + interval '510 days')::date,
    12,
    'Chuyển sang dùng kem dưỡng đặc hơn cho mùa lạnh.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1570194065650-d99fb4b8ccb0?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1611930022073-b7a4ba5fcccd?auto=format&fit=crop&w=800&q=80',
    null, null,
    'NG25HB19', null, false, 'available'
  ),
  -- 23. Bioderma Cicabio Crème Phục Hồi Da Tổn Thương 40ml (165.000đ)
  (
    'a0000001-0000-4000-8000-000000000028',
    '33333333-3333-4333-8333-333333333333',
    'Cicabio Crème Phục Hồi Da Tổn Thương 40ml',
    'Bioderma',
    'moisturizer', 'skincare_liquid', 'None',
    array['Aqua', 'Glycerin', 'Zinc Oxide', 'Centella Asiatica Extract', 'Sodium Hyaluronate', 'Copper Sulfate', 'Madecassoside'],
    array['Phục hồi da nặn mụn & kích ứng', 'Không hương liệu', 'Mới mở còn 90%', 'Bill Guardian'],
    165000, 345000, 40, 36, '90-95%', true, (current_date - interval '42 days')::date,
    (current_date + interval '580 days')::date,
    6,
    'Mua phòng khi peel da nhưng chỉ chấm vài lần, còn gần như mới.',
    'Cầu Giấy',
    'https://images.unsplash.com/photo-1598440947619-2c35fc9aa908?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80',
    '33333333-3333-4333-8333-333333333333/products/00000028/invoice.webp', '33333333-3333-4333-8333-333333333333/products/00000028/batch.webp',
    'BD26CB08', 'Guardian', true, 'available'
  ),
  -- 24. Embryolisse Lait-Crème Concentré Kem Dưỡng Lót Trang Điểm 75ml (145.000đ)
  (
    'a0000001-0000-4000-8000-000000000029',
    '22222222-2222-4222-8222-222222222222',
    'Lait-Crème Concentré Kem Dưỡng Lót Trang Điểm 75ml',
    'Embryolisse',
    'moisturizer', 'skincare_liquid', 'None',
    array['Aqua', 'Mineral Oil', 'Stearic Acid', 'Glyceryl Stearate', 'Butyrospermum Parkii (Shea) Butter', 'Fragrance'],
    array['Kem dưỡng kiêm kem lót ăn phấn của MUA', 'Còn ~45% tuýp nhôm 75ml'],
    145000, 495000, 75, 34, '30-50%', true, (current_date - interval '135 days')::date,
    (current_date + interval '530 days')::date,
    12,
    'Hợp da khô hoặc làm kem lót makeup, da mình hơi dầu nên pass rẻ.',
    'Đống Đa',
    'https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/00000029/invoice.webp', '22222222-2222-4222-8222-222222222222/products/00000029/batch.webp',
    'EM25LC77', 'Watsons', true, 'available'
  ),
  -- 25. Clinique Moisture Surge 100H Auto-Replenishing Hydrator 50ml (520.000đ)
  (
    'a0000001-0000-4000-8000-000000000030',
    '33333333-3333-4333-8333-333333333333',
    'Moisture Surge 100H Auto-Replenishing Hydrator 50ml',
    'Clinique',
    'moisturizer', 'skincare_liquid', 'None',
    array['Water', 'Dimethicone', 'Butylene Glycol', 'Glycerin', 'Aloe Barbadensis Leaf Extract', 'Sodium Hyaluronate', 'Caffeine'],
    array['100% không hương liệu, đã kiểm nghiệm dị ứng', 'Gel hồng cấp ẩm 100 giờ', 'Nguyên seal 100% 50ml', 'Bill Mall'],
    520000, 1250000, 50, 50, 'unopened_100', false, null,
    (current_date + interval '760 days')::date,
    24,
    'Hàng quà tặng chính hãng nguyên seal giấy bóng, pass giá tốt.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1570194065650-d99fb4b8ccb0?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1611930022073-b7a4ba5fcccd?auto=format&fit=crop&w=800&q=80',
    '33333333-3333-4333-8333-333333333333/products/00000030/invoice.webp', '33333333-3333-4333-8333-333333333333/products/00000030/batch.webp',
    'CQ26MS10', 'Shopee Mall', true, 'available'
  ),
  -- 26. Bioderma Sensibio H2O Micellar Water 500ml (Nắp hồng) (210.000đ)
  (
    'a0000001-0000-4000-8000-000000000010',
    '22222222-2222-4222-8222-222222222222',
    'Sensibio H2O Micellar Water 500ml (Nắp hồng)',
    'Bioderma',
    'cleanser', 'skincare_liquid', 'None',
    array['Aqua', 'PEG-6 Caprylic/Capric Glycerides', 'Fructooligosaccharides', 'Mannitol', 'Cucumis Sativus Fruit Extract'],
    array['Tẩy trang quốc dân da nhạy cảm', 'Không cồn, không hương liệu', 'Còn 75% chai lớn 500ml', 'Bill Guardian'],
    210000, 525000, 500, 375, '60-80%', true, (current_date - interval '65 days')::date,
    (current_date + interval '680 days')::date,
    12,
    'Chuyển sang dùng dầu tẩy trang nên pass chai 500ml còn rất nhiều.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1556228578-8c89e6adf883?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/00000010/invoice.webp', '22222222-2222-4222-8222-222222222222/products/00000010/batch.webp',
    'BD500H2O', 'Guardian', true, 'available'
  ),
  -- 27. Simple Kind to Skin Refreshing Facial Wash 150ml (55.000đ)
  (
    'a0000001-0000-4000-8000-000000000031',
    '33333333-3333-4333-8333-333333333333',
    'Kind to Skin Refreshing Facial Wash 150ml',
    'Simple',
    'cleanser', 'skincare_liquid', 'None',
    array['Aqua', 'Cocamidopropyl Betaine', 'Propylene Glycol', 'Panthenol', 'Tocopherol', 'Glycerin'],
    array['Gel rửa mặt dịu nhẹ không xà phòng', 'Không hương liệu & màu nhân tạo', 'Còn 45% giá siêu rẻ'],
    55000, 132000, 150, 68, '30-50%', true, (current_date - interval '95 days')::date,
    (current_date + interval '540 days')::date,
    12,
    'Pass rẻ cho bạn mang đi học quân sự / du lịch ngắn ngày.',
    'Cầu Giấy',
    'https://images.unsplash.com/photo-1556228578-8c89e6adf883?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1611930022073-b7a4ba5fcccd?auto=format&fit=crop&w=800&q=80',
    null, null,
    'SP25RF02', null, false, 'available'
  ),
  -- 28. La Roche-Posay Effaclar Purifying Foaming Gel 200ml (255.000đ)
  (
    'a0000001-0000-4000-8000-000000000032',
    '22222222-2222-4222-8222-222222222222',
    'Effaclar Purifying Foaming Gel 200ml',
    'La Roche-Posay',
    'cleanser', 'skincare_liquid', 'None',
    array['Aqua', 'Sodium Laureth Sulfate', 'PEG-8', 'Coco-Betaine', 'Zinc PCA', 'Citric Acid'],
    array['Sữa rửa mặt chuyên da dầu mụn', 'pH 5.5 dịu nhẹ không khô căng', 'Nguyên seal 100%', 'Bill Hasaki'],
    255000, 455000, 200, 200, 'unopened_100', false, null,
    (current_date + interval '710 days')::date,
    12,
    'Mua combo 2 tuýp ở Hasaki nên pass bớt 1 tuýp còn nguyên seal vòi.',
    'Đống Đa',
    'https://images.unsplash.com/photo-1556228578-8c89e6adf883?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/00000032/invoice.webp', '22222222-2222-4222-8222-222222222222/products/00000032/batch.webp',
    'LRP200EF', 'Hasaki', true, 'available'
  ),
  -- 29. Cocoon Nước Tẩy Trang Bí Đao Làm Sạch Giảm Dầu 500ml (145.000đ)
  (
    'a0000001-0000-4000-8000-000000000033',
    '33333333-3333-4333-8333-333333333333',
    'Nước Tẩy Trang Bí Đao Làm Sạch Giảm Dầu 500ml',
    'Cocoon',
    'cleanser', 'skincare_liquid', 'None',
    array['Aqua', 'Polyglyceryl-4 Laurate', 'Betaine', 'Benincasa Cerifera Fruit Extract', 'Centella Asiatica Extract', 'Niacinamide'],
    array['Thuần chay Việt Nam, không cồn', 'Làm sạch dịu nhẹ da dầu mụn', 'Mới mở còn 90%', 'Bill Shopee Mall'],
    145000, 295000, 500, 450, '90-95%', true, (current_date - interval '28 days')::date,
    (current_date + interval '660 days')::date,
    12,
    'Chai 500ml to quá mình ít makeup nên pass lại còn gần đầy nguyên.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1598440947619-2c35fc9aa908?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80',
    '33333333-3333-4333-8333-333333333333/products/00000033/invoice.webp', '33333333-3333-4333-8333-333333333333/products/00000033/batch.webp',
    'CC26BD50', 'Shopee Mall', true, 'available'
  ),
  -- 30. SVR Sebiaclear Gel Moussant 200ml (160.000đ)
  (
    'a0000001-0000-4000-8000-000000000034',
    '22222222-2222-4222-8222-222222222222',
    'Sebiaclear Gel Moussant 200ml',
    'SVR',
    'cleanser', 'skincare_liquid', 'None',
    array['Aqua', 'Disodium Laureth Sulfosuccinate', 'Coco-Betaine', 'Gluconolactone', 'Niacinamide', 'Lactic Acid'],
    array['Chứa PHA (Gluconolactone) & Niacinamide', 'Không xà phòng, sạch thoáng mụn ẩn', 'Còn 70% tuýp 200ml'],
    160000, 360000, 200, 140, '60-80%', true, (current_date - interval '75 days')::date,
    (current_date + interval '600 days')::date,
    12,
    'Đổi sang sữa rửa mặt CeraVe cho mùa đông, tuýp còn hơn 2/3.',
    'Cầu Giấy',
    'https://images.unsplash.com/photo-1556228578-8c89e6adf883?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/00000034/invoice.webp', '22222222-2222-4222-8222-222222222222/products/00000034/batch.webp',
    'SVR26GM2', 'Guardian', true, 'available'
  ),
  -- 31. MUJI Oil Cleansing Mild Dầu Tẩy Trang Dịu Nhẹ 200ml (85.000đ)
  (
    'a0000001-0000-4000-8000-000000000035',
    '33333333-3333-4333-8333-333333333333',
    'Oil Cleansing Mild Dầu Tẩy Trang Dịu Nhẹ 200ml',
    'MUJI',
    'cleanser', 'skincare_liquid', 'None',
    array['Hydrogenated Polyisobutene', 'PEG-7 Glyceryl Cocoate', 'Olea Europaea Fruit Oil', 'Simmondsia Chinensis Seed Oil', 'Tocopherol'],
    array['Nhũ hóa nhanh không cay mắt', 'Không cồn & hương liệu', 'Còn ~45% chai 200ml'],
    85000, 249000, 200, 90, '30-50%', true, (current_date - interval '115 days')::date,
    (current_date + interval '550 days')::date,
    12,
    'Pass lại phần còn cho bạn tập nhũ hóa dầu tẩy trang Nhật Bản.',
    'Đống Đa',
    'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80',
    null, null,
    'MJ25OC09', null, false, 'available'
  ),
  -- 32. Hada Labo Advanced Nourish Hyaluron Cleanser 80g (65.000đ)
  (
    'a0000001-0000-4000-8000-000000000036',
    '22222222-2222-4222-8222-222222222222',
    'Advanced Nourish Hyaluron Cleanser 80g',
    'Hada Labo',
    'cleanser', 'skincare_liquid', 'None',
    array['Water', 'Glycerin', 'Sodium Cocoyl Glycinate', 'Butylene Glycol', 'Sodium Hyaluronate', 'Hydroxypropyltrimonium Hyaluronate'],
    array['Hệ dưỡng ẩm sâu HA không khô da', 'Không cồn, không hương liệu', 'Nguyên seal 100%'],
    65000, 92000, 80, 80, 'unopened_100', false, null,
    (current_date + interval '720 days')::date,
    12,
    'Được tặng kèm khi mua lotion, mình đang còn nhiều sữa rửa mặt nên pass.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1611930022073-b7a4ba5fcccd?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/00000036/invoice.webp', '22222222-2222-4222-8222-222222222222/products/00000036/batch.webp',
    'HL26AN01', 'Watsons', true, 'available'
  ),
  -- 33. Banila Co Clean It Zero Cleansing Balm Original 100ml (115.000đ)
  (
    'a0000001-0000-4000-8000-000000000037',
    '33333333-3333-4333-8333-333333333333',
    'Clean It Zero Cleansing Balm Original 100ml',
    'Banila Co',
    'cleanser', 'skincare_liquid', 'None',
    array['Ethylhexyl Palmitate', 'Cetyl Ethylhexanoate', 'PEG-20 Glyceryl Triisostearate', 'Tocopherol', 'Fragrance'],
    array['Sáp tẩy trang tan như bơ sạch mascara', 'Kèm thìa múc zin sạch sẽ', 'Còn ~45% hũ 100ml'],
    115000, 440000, 100, 45, '30-50%', true, (current_date - interval '120 days')::date,
    (current_date + interval '560 days')::date,
    12,
    'Mình ít trang điểm mắt đậm nữa nên pass cho bạn dùng thử sáp hồng.',
    'Cầu Giấy',
    'https://images.unsplash.com/photo-1612817288484-6f916006741a?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1611930022073-b7a4ba5fcccd?auto=format&fit=crop&w=800&q=80',
    '33333333-3333-4333-8333-333333333333/products/00000037/invoice.webp', '33333333-3333-4333-8333-333333333333/products/00000037/batch.webp',
    'BC26CZ03', 'Shopee Mall', true, 'available'
  ),
  -- 34. Rom&nd Juicy Lasting Tint (#25 Bare Grape · #CoolTone) (115.000đ)
  (
    'a0000001-0000-4000-8000-000000000007',
    '33333333-3333-4333-8333-333333333333',
    'Juicy Lasting Tint (#25 Bare Grape · #CoolTone)',
    'Rom&nd',
    'lipstick', 'liquid_lip_cushion', 'Cool',
    array['Water', 'Octyldodecanol', 'Dimethicone', 'Butylene Glycol', 'Glycerin', 'Squalane', 'Tocopherol', 'CI 77491'],
    array['Chuẩn #CoolTone hồng đất lạnh', 'Mới swatch ra tay 1 lần', 'Đầu cọ sạch nguyên', 'Bill TikTok Shop Mall'],
    115000, 219000, 5.5, 5.2, '90-95%', true, (current_date - interval '28 days')::date,
    (current_date + interval '630 days')::date,
    12,
    'Da mình Warm tone đánh lên bị lạnh mặt, mới swatch đúng 1 lần ra mu bàn tay.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1586495777744-4413f21062fa?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1631214524020-7e18db9a8f92?auto=format&fit=crop&w=800&q=80',
    '33333333-3333-4333-8333-333333333333/products/00000007/invoice.webp', '33333333-3333-4333-8333-333333333333/products/00000007/batch.webp',
    'RM26C19', 'TikTok Shop Mall', true, 'available'
  ),
  -- 35. Laneige Lip Sleeping Mask Berry 20g (160.000đ)
  (
    'a0000001-0000-4000-8000-000000000008',
    '22222222-2222-4222-8222-222222222222',
    'Lip Sleeping Mask Berry 20g',
    'Laneige',
    'lipstick', 'bullet_lipstick', 'None',
    array['Diisostearyl Malate', 'Butyrospermum Parkii (Shea) Butter', 'Ascorbic Acid', 'Tocopherol', 'Fragrance', 'Limonene', 'Linalool'],
    array['Ủ môi căng bóng qua đêm', 'Kèm cọ silicone nguyên sạch', 'Còn 75% hũ fullsize 20g', 'Bill Shopee Mall'],
    160000, 420000, 20, 15, '60-80%', true, (current_date - interval '85 days')::date,
    (current_date + interval '600 days')::date,
    12,
    'Dùng hũ mini mãi không hết nên pass hũ 20g hương dâu ngọt nhẹ.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1612817288484-6f916006741a?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1631214524020-7e18db9a8f92?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/00000008/invoice.webp', '22222222-2222-4222-8222-222222222222/products/00000008/batch.webp',
    'LN26A04', 'Shopee Mall', true, 'available'
  ),
  -- 36. MAC Matte Lipstick (#Ruby Woo · #CoolTone) (275.000đ)
  (
    'a0000001-0000-4000-8000-000000000012',
    '22222222-2222-4222-8222-222222222222',
    'Matte Lipstick (#Ruby Woo · #CoolTone)',
    'MAC',
    'lipstick', 'bullet_lipstick', 'Cool',
    array['Octyldodecanol', 'Ricinus Communis (Castor) Seed Oil', 'Silica', 'Microcrystalline Wax', 'Tocopherol', 'CI 15850'],
    array['Đỏ thuần ánh lạnh trắng răng #CoolTone', 'Vặn kịch đo cạnh nắp còn 75%', 'Đã khử khuẩn đầu son', 'Bill Watsons'],
    275000, 650000, 3, 2.3, '60-80%', true, (current_date - interval '140 days')::date,
    (current_date + interval '760 days')::date,
    24,
    'Ít đánh son đỏ lì đi học nên pass lại cho bạn mê tone đỏ cổ điển.',
    'Đống Đa',
    'https://images.unsplash.com/photo-1586495777744-4413f21062fa?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1631214524020-7e18db9a8f92?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/00000012/invoice.webp', '22222222-2222-4222-8222-222222222222/products/00000012/batch.webp',
    'MC26RW07', 'Watsons', true, 'available'
  ),
  -- 37. 3CE Velvet Lip Tint (#Taupe · #WarmTone) (165.000đ)
  (
    'a0000001-0000-4000-8000-000000000038',
    '33333333-3333-4333-8333-333333333333',
    'Velvet Lip Tint (#Taupe · #WarmTone)',
    '3CE',
    'lipstick', 'liquid_lip_cushion', 'Warm',
    array['Dimethicone', 'Cyclopentasiloxane', 'Polyglyceryl-2 Triisostearate', 'Tocopherol', 'CI 77491', 'CI 77499'],
    array['Đỏ nâu gạch tôn da #WarmTone', 'Chất kem nhung mềm mịn', 'Mới swatch 1 lần còn 95%'],
    165000, 365000, 4, 3.8, '90-95%', true, (current_date - interval '22 days')::date,
    (current_date + interval '620 days')::date,
    12,
    'Màu hơi trầm so với phong cách mình, đầu cọ mới tinh sạch đẹp.',
    'Cầu Giấy',
    'https://images.unsplash.com/photo-1631214524020-7e18db9a8f92?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1586495777744-4413f21062fa?auto=format&fit=crop&w=800&q=80',
    '33333333-3333-4333-8333-333333333333/products/00000038/invoice.webp', '33333333-3333-4333-8333-333333333333/products/00000038/batch.webp',
    '3CE26TP1', 'Shopee Mall', true, 'available'
  ),
  -- 38. Black Rouge Air Fit Velvet Tint (#A12 Dashed Brown · #WarmTone) (95.000đ)
  (
    'a0000001-0000-4000-8000-000000000039',
    '22222222-2222-4222-8222-222222222222',
    'Air Fit Velvet Tint (#A12 Dashed Brown · #WarmTone)',
    'Black Rouge',
    'lipstick', 'liquid_lip_cushion', 'Warm',
    array['Dimethicone', 'Isododecane', 'Trimethylsiloxysilicate', 'Fragrance', 'CI 77491', 'CI 15850'],
    array['Nâu đỏ gạch trendy #WarmTone', 'Nguyên seal tem HiddenTag', 'Giá sinh viên'],
    95000, 185000, 4.5, 4.5, 'unopened_100', false, null,
    (current_date + interval '670 days')::date,
    12,
    'Mua trúng màu đã có nên pass nguyên hộp chưa mở nắp.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1631214524020-7e18db9a8f92?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1586495777744-4413f21062fa?auto=format&fit=crop&w=800&q=80',
    null, null,
    'BR26A12X', null, false, 'available'
  ),
  -- 39. Dior Addict Lip Glow (#001 Pink · #CoolTone) (540.000đ)
  (
    'a0000001-0000-4000-8000-000000000040',
    '33333333-3333-4333-8333-333333333333',
    'Addict Lip Glow (#001 Pink · #CoolTone)',
    'Dior',
    'lipstick', 'bullet_lipstick', 'Cool',
    array['Polyglyceryl-2 Triisostearate', 'Helianthus Annuus Seed Oil', 'Prunus Avium Seed Oil', 'Butyrospermum Parkii (Shea) Butter', 'Tocopherol'],
    array['Son dưỡng cao cấp hồng tự nhiên #CoolTone', 'Nguyên seal fullbox túi giấy', 'Không cồn khô', 'Bill chính hãng'],
    540000, 1050000, 3.2, 3.2, 'unopened_100', false, null,
    (current_date + interval '780 days')::date,
    24,
    'Được tặng sinh nhật nhưng mình đang dùng sẵn 1 thỏi y hệt nên pass nguyên seal.',
    'Đống Đa',
    'https://images.unsplash.com/photo-1586495777744-4413f21062fa?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1631214524020-7e18db9a8f92?auto=format&fit=crop&w=800&q=80',
    '33333333-3333-4333-8333-333333333333/products/00000040/invoice.webp', '33333333-3333-4333-8333-333333333333/products/00000040/batch.webp',
    'DR26G001', 'Shopee Mall', true, 'available'
  ),
  -- 40. Merzy The First Velvet Tint (#V6 Firenze Negroni · #WarmTone) (89.000đ)
  (
    'a0000001-0000-4000-8000-000000000041',
    '22222222-2222-4222-8222-222222222222',
    'The First Velvet Tint (#V6 Firenze Negroni · #WarmTone)',
    'Merzy',
    'lipstick', 'liquid_lip_cushion', 'Warm',
    array['Dimethicone', 'Butylene Glycol', 'Polyglyceryl-2 Triisostearate', 'Tocopherol', 'CI 77491'],
    array['Đỏ gạch tôn da #WarmTone', 'Bám màu cực tốt', 'Mới swatch 1 lần còn 95%'],
    89000, 179000, 4.5, 4.3, '90-95%', true, (current_date - interval '18 days')::date,
    (current_date + interval '640 days')::date,
    12,
    'Quen đánh son bóng nên pass lại thỏi kem lì mới test ra tay 1 lần.',
    'Cầu Giấy',
    'https://images.unsplash.com/photo-1631214524020-7e18db9a8f92?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1586495777744-4413f21062fa?auto=format&fit=crop&w=800&q=80',
    null, null,
    'MZ26V604', null, false, 'available'
  ),
  -- 41. YSL Rouge Pur Couture (#1966 Rouge Libre · #WarmTone) (590.000đ)
  (
    'a0000001-0000-4000-8000-000000000042',
    '33333333-3333-4333-8333-333333333333',
    'Rouge Pur Couture (#1966 Rouge Libre · #WarmTone)',
    'YSL',
    'lipstick', 'bullet_lipstick', 'Warm',
    array['Octyldodecanol', 'Pentaerythrityl Tetraisostearate', 'Squalane', 'Tocopherol', 'CI 15850', 'CI 77491'],
    array['Đỏ nâu cháy sang chảnh #WarmTone', 'Vặn kịch đo cạnh nắp còn ~48%', 'Vỏ vàng sang trọng', 'Bill Mall'],
    590000, 1290000, 3.8, 1.8, '30-50%', true, (current_date - interval '180 days')::date,
    (current_date + interval '720 days')::date,
    24,
    'Pass giá mềm cho bạn muốn trải nghiệm màu 1966 hot nhất nhà YSL.',
    'Đống Đa',
    'https://images.unsplash.com/photo-1586495777744-4413f21062fa?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1631214524020-7e18db9a8f92?auto=format&fit=crop&w=800&q=80',
    '33333333-3333-4333-8333-333333333333/products/00000042/invoice.webp', '33333333-3333-4333-8333-333333333333/products/00000042/batch.webp',
    'YSL1966A', 'Shopee Mall', true, 'available'
  ),
  -- 42. Bbia Last Velvet Lip Tint (#25 Final Note · #NeutralTone) (105.000đ)
  (
    'a0000001-0000-4000-8000-000000000043',
    '22222222-2222-4222-8222-222222222222',
    'Last Velvet Lip Tint (#25 Final Note · #NeutralTone)',
    'Bbia',
    'lipstick', 'liquid_lip_cushion', 'Neutral',
    array['Dimethicone', 'Cyclopentasiloxane', 'Squalane', 'Tocopherol', 'CI 77491', 'CI 77492'],
    array['Đỏ nâu đất tôn mọi tone #NeutralTone', 'Nguyên seal 100%', 'Bill chính hãng TikTok Mall'],
    105000, 195000, 5, 5, 'unopened_100', false, null,
    (current_date + interval '680 days')::date,
    12,
    'Săn livestream mua dư 1 thỏi nguyên hộp chưa khui.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1631214524020-7e18db9a8f92?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1586495777744-4413f21062fa?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/00000043/invoice.webp', '22222222-2222-4222-8222-222222222222/products/00000043/batch.webp',
    'BB26FN25', 'TikTok Shop Mall', true, 'available'
  ),
  -- 43. CLIO Kill Cover Mesh Glow Cushion (#03 Linen · #WarmTone) (320.000đ)
  (
    'a0000001-0000-4000-8000-000000000011',
    '33333333-3333-4333-8333-333333333333',
    'Kill Cover Mesh Glow Cushion (#03 Linen · #WarmTone)',
    'CLIO',
    'cushion', 'liquid_lip_cushion', 'Warm',
    array['Water', 'Titanium Dioxide', 'Cyclopentasiloxane', 'Niacinamide', 'Glycerin', 'Panthenol', 'Adenosine', 'CI 77492'],
    array['Căng bóng tự nhiên #WarmTone', 'Mới dặm thử 1 góc mút (90–95%)', 'SPF 50+ PA++++', 'Bill Shopee Mall'],
    320000, 590000, 15, 14.5, '90-95%', true, (current_date - interval '24 days')::date,
    (current_date + interval '660 days')::date,
    12,
    'Mua nhầm tone #03 hơi vàng so với da mình, mới chấm thử đúng 1 lần.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=800&q=80',
    '33333333-3333-4333-8333-333333333333/products/00000011/invoice.webp', '33333333-3333-4333-8333-333333333333/products/00000011/batch.webp',
    'CL26H05', 'Shopee Mall', true, 'available'
  ),
  -- 44. Laneige Neo Cushion Matte (#21C Cool Beige · #CoolTone) (430.000đ)
  (
    'a0000001-0000-4000-8000-000000000044',
    '22222222-2222-4222-8222-222222222222',
    'Neo Cushion Matte (#21C Cool Beige · #CoolTone)',
    'Laneige',
    'cushion', 'liquid_lip_cushion', 'Cool',
    array['Water', 'Titanium Dioxide', 'Cyclopentasiloxane', 'Niacinamide', 'Panthenol', 'Glycerin', 'CI 77491'],
    array['Kiềm dầu chống lem khẩu trang', 'Chuẩn #CoolTone sáng hồng tự nhiên', 'Nguyên seal 100%', 'Bill Mall'],
    430000, 990000, 15, 15, 'unopened_100', false, null,
    (current_date + interval '710 days')::date,
    12,
    'Tách set lõi + hộp chính hãng mới 100% nguyên seal bạc.',
    'Cầu Giấy',
    'https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/00000044/invoice.webp', '22222222-2222-4222-8222-222222222222/products/00000044/batch.webp',
    'LN26NM21', 'Shopee Mall', true, 'available'
  ),
  -- 45. Aprilskin Magic Snow Cushion 3.0 (#21 Light Beige · #NeutralTone) (235.000đ)
  (
    'a0000001-0000-4000-8000-000000000045',
    '33333333-3333-4333-8333-333333333333',
    'Magic Snow Cushion 3.0 (#21 Light Beige · #NeutralTone)',
    'Aprilskin',
    'cushion', 'liquid_lip_cushion', 'Neutral',
    array['Water', 'Titanium Dioxide', 'Butylene Glycol', 'Niacinamide', 'Centella Asiatica Extract', 'Adenosine'],
    array['Che phủ khuyết điểm mụn cực tốt', 'Tông trung tính dễ dùng', 'Mới swatch 1 lần còn 95%'],
    235000, 490000, 15, 14.3, '90-95%', true, (current_date - interval '20 days')::date,
    (current_date + interval '640 days')::date,
    12,
    'Độ che phủ hơi cao so với gu makeup mỏng hằng ngày của mình.',
    'Đống Đa',
    'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=800&q=80',
    '33333333-3333-4333-8333-333333333333/products/00000045/invoice.webp', '33333333-3333-4333-8333-333333333333/products/00000045/batch.webp',
    'AP26MS21', 'Hasaki', true, 'available'
  ),
  -- 46. Espoir Pro Tailor Be Velvet Cover Cushion (#21 Ivory · #NeutralTone) (385.000đ)
  (
    'a0000001-0000-4000-8000-000000000046',
    '22222222-2222-4222-8222-222222222222',
    'Pro Tailor Be Velvet Cover Cushion (#21 Ivory · #NeutralTone)',
    'Espoir',
    'cushion', 'liquid_lip_cushion', 'Neutral',
    array['Water', 'Titanium Dioxide', 'Niacinamide', 'Glycerin', 'Panthenol', 'Squalane', 'Tocopherol'],
    array['Lớp nền bán lì mịn như nhung', 'Không cồn & hương liệu', 'Nguyên seal 100%', 'Bill Olive Young'],
    385000, 680000, 13, 13, 'unopened_100', false, null,
    (current_date + interval '700 days')::date,
    12,
    'Mua set hộp đỏ 2 lõi nên pass 1 hộp nguyên seal tem hãng.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/00000046/invoice.webp', '22222222-2222-4222-8222-222222222222/products/00000046/batch.webp',
    'ES26BV21', 'Olive Young / Xách tay có bill', true, 'available'
  ),
  -- 47. Missha M Magic Cushion Cover Lasting (#23 Natural Beige · #WarmTone) (125.000đ)
  (
    'a0000001-0000-4000-8000-000000000047',
    '33333333-3333-4333-8333-333333333333',
    'M Magic Cushion Cover Lasting (#23 Natural Beige · #WarmTone)',
    'Missha',
    'cushion', 'liquid_lip_cushion', 'Warm',
    array['Water', 'Titanium Dioxide', 'Cyclopentasiloxane', 'Butylene Glycol', 'Niacinamide', 'Fragrance'],
    array['Cushion quốc dân giá sinh viên', 'Mới dặm thử 1 lần, bông mút sạch'],
    125000, 250000, 15, 14.4, '90-95%', true, (current_date - interval '15 days')::date,
    (current_date + interval '620 days')::date,
    12,
    'Tone #23 hơi tối với da mình, mới test 1 lần ở quai hàm.',
    'Cầu Giấy',
    'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=800&q=80',
    null, null,
    'MS26MC23', null, false, 'available'
  ),
  -- 48. YSL Le Cushion Encre de Peau (#B10 Porcelain · #CoolTone) (650.000đ)
  (
    'a0000001-0000-4000-8000-000000000048',
    '22222222-2222-4222-8222-222222222222',
    'Le Cushion Encre de Peau (#B10 Porcelain · #CoolTone)',
    'YSL',
    'cushion', 'liquid_lip_cushion', 'Cool',
    array['Aqua', 'Titanium Dioxide', 'Dimethicone', 'Glycerin', 'Niacinamide', 'Tocopherol', 'Adenosine'],
    array['Vỏ da đen chần trám cao cấp', 'Nền ráo mịn sang trọng #CoolTone', 'Mới chấm 1 lần còn 95%', 'Bill chính hãng'],
    650000, 1850000, 14, 13.5, '90-95%', true, (current_date - interval '19 days')::date,
    (current_date + interval '720 days')::date,
    12,
    'Ít đi tiệc nên pass lại hộp vỏ da mới mở chưa dùng hết 1 lần mặt.',
    'Đống Đa',
    'https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/00000048/invoice.webp', '22222222-2222-4222-8222-222222222222/products/00000048/batch.webp',
    'YSL26B10', 'Shopee Mall', true, 'available'
  ),
  -- 49. HERA Black Cushion SPF 34 PA++ (#21N1 Vanilla · #NeutralTone) (560.000đ)
  (
    'a0000001-0000-4000-8000-000000000049',
    '33333333-3333-4333-8333-333333333333',
    'Black Cushion SPF 34 PA++ (#21N1 Vanilla · #NeutralTone)',
    'HERA',
    'cushion', 'liquid_lip_cushion', 'Neutral',
    array['Water', 'Titanium Dioxide', 'Cyclopentasiloxane', 'Niacinamide', 'Butylene Glycol', 'Tocopherol', 'Fragrance'],
    array['Cushion cao cấp chuẩn Jennie', 'Bền màu 24h tệp da mỏng nhẹ', 'Nguyên seal 100%', 'Bill chính hãng'],
    560000, 1350000, 15, 15, 'unopened_100', false, null,
    (current_date + interval '730 days')::date,
    12,
    'Hàng xách tay Duty Free Hàn nguyên tem seal, pass lại vì dư hộp.',
    'Đống Đa',
    'https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=800&q=80',
    '33333333-3333-4333-8333-333333333333/products/00000049/invoice.webp', '33333333-3333-4333-8333-333333333333/products/00000049/batch.webp',
    'HR26BC21', 'Olive Young / Xách tay có bill', true, 'available'
  ),
  -- 50. Rom&nd Bare Water Cushion (#02 Pure 21 · #CoolTone) (245.000đ)
  (
    'a0000001-0000-4000-8000-000000000050',
    '22222222-2222-4222-8222-222222222222',
    'Bare Water Cushion (#02 Pure 21 · #CoolTone)',
    'Rom&nd',
    'cushion', 'liquid_lip_cushion', 'Cool',
    array['Water', 'Titanium Dioxide', 'Glycerin', 'Butylene Glycol', 'Niacinamide', 'Sodium Hyaluronate', 'Panthenol'],
    array['70% tinh chất cấp ẩm bóng khỏe', 'Chuẩn #CoolTone trong trẻo', 'Nguyên seal 100%', 'Bill TikTok Mall'],
    245000, 420000, 20, 20, 'unopened_100', false, null,
    (current_date + interval '690 days')::date,
    12,
    'Mua nhầm bản vỏ xanh bóng thay vì vỏ xám lì nên pass nguyên seal.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/00000050/invoice.webp', '22222222-2222-4222-8222-222222222222/products/00000050/batch.webp',
    'RM26BW02', 'TikTok Shop Mall', true, 'available'
  )
on conflict (id) do nothing;

-- -------------------------------------------------------------------------------------
-- 4. 2 GIAO DỊCH LỊCH SỬ ĐÃ HOÀN TẤT (TẠO TAG ĐÁNH GIÁ CHO 2 NGƯỜI BÁN TẠI FTU)
--    Đi qua đầy đủ RPC lock_escrow_order + confirm_qr_handshake để sổ cái khớp 100%.
-- -------------------------------------------------------------------------------------
insert into public.products (
  id, seller_id, title, brand, category_slug, product_category, undertone,
  inci_ingredients, key_highlights, price, original_price,
  total_capacity_ml, remaining_capacity_ml, volume_tier, is_opened, opened_at,
  expiry_date, pao_months, pass_reason, meetup_area,
  cover_photo_url, verification_photo_url, invoice_url, batch_code_url,
  batch_code_text, retailer_source, is_verified, status
) values
  (
    'a0000001-0000-4000-8000-000000000091',
    '22222222-2222-4222-8222-222222222222',
    'Bioderma Sensibio H2O Micellar Water 250ml',
    'Bioderma',
    'cleanser', 'skincare_liquid', 'None',
    array['Aqua', 'PEG-6 Caprylic/Capric Glycerides', 'Fructooligosaccharides', 'Mannitol', 'Xylitol', 'Cucumis Sativus Fruit Extract'],
    array['Tẩy trang dịu nhẹ da nhạy cảm', 'Chuẩn bill Guardian'],
    180000, 345000, 250, 220, '90-95%', true,
    (current_date - interval '2 months')::date,
    (current_date + interval '20 months')::date,
    12, 'Đổi sang dầu tẩy trang.', 'ĐH FTU',
    'https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/a0000091/invoice.webp',
    '22222222-2222-4222-8222-222222222222/products/a0000091/batch.webp',
    'BD25K01', 'Guardian', true, 'available'
  ),
  (
    'a0000001-0000-4000-8000-000000000092',
    '33333333-3333-4333-8333-333333333333',
    'Torriden Dive-In Low Molecule Hyaluronic Acid Serum',
    'Torriden',
    'serum', 'skincare_liquid', 'None',
    array['Water', 'Butylene Glycol', 'Glycerin', 'Sodium Hyaluronate', 'Panthenol', 'Allantoin', 'Madecassoside'],
    array['Cấp ẩm sâu 5D HA', 'Không hương liệu'],
    140000, 320000, 50, 42, '90-95%', true,
    (current_date - interval '1 month')::date,
    (current_date + interval '22 months')::date,
    12, 'Mua chai 100ml nên pass chai 50ml.', 'ĐH FTU',
    'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80',
    '33333333-3333-4333-8333-333333333333/products/a0000092/invoice.webp',
    '33333333-3333-4333-8333-333333333333/products/a0000092/batch.webp',
    'TR26C07', 'Shopee Mall', true, 'available'
  )
on conflict (id) do nothing;

do $$
declare
  v_res1 jsonb;
  v_res2 jsonb;
begin
  if not exists (select 1 from public.orders where product_id = 'a0000001-0000-4000-8000-000000000091') then
    v_res1 := public.lock_escrow_order(
      'a0000001-0000-4000-8000-000000000091',
      '55555555-5555-4555-8555-555555555555',
      'qr_handshake',
      null, 'Sảnh nhà B — ĐH FTU', now() + interval '1 hour', null
    );
    perform public.confirm_qr_handshake(
      (v_res1 ->> 'order_id')::uuid,
      v_res1 ->> 'qr_handshake_token'
    );
    insert into public.reviews (order_id, reviewer_id, seller_id, tags, comment)
    values (
      (v_res1 ->> 'order_id')::uuid,
      '55555555-5555-4555-8555-555555555555',
      '22222222-2222-4222-8222-222222222222',
      array['#HàngĐúngMôTả', '#GóiKỹ5Lớp', '#ChuẩnBillMall'],
      'Chị Linh giao đúng hẹn ở sảnh B FTU, soi đèn đúng lượng nước và có đủ bill Guardian!'
    );
  end if;

  if not exists (select 1 from public.orders where product_id = 'a0000001-0000-4000-8000-000000000092') then
    v_res2 := public.lock_escrow_order(
      'a0000001-0000-4000-8000-000000000092',
      '55555555-5555-4555-8555-555555555555',
      'qr_handshake',
      null, 'Cổng chính ĐH FTU', now() + interval '2 hours', null
    );
    perform public.confirm_qr_handshake(
      (v_res2 ->> 'order_id')::uuid,
      v_res2 ->> 'qr_handshake_token'
    );
    insert into public.reviews (order_id, reviewer_id, seller_id, tags, comment)
    values (
      (v_res2 ->> 'order_id')::uuid,
      '55555555-5555-4555-8555-555555555555',
      '33333333-3333-4333-8333-333333333333',
      array['#HàngĐúngMôTả', '#ChuẩnBillMall'],
      'Serum mới tinh, batch code khớp đơn Shopee Mall, quét QR nhận hàng trong 30 giây.'
    );
  end if;
end;
$$;

-- Đặt lại sequence order_code bắt đầu từ #RS024 (khớp mockup 09)
select setval('public.order_code_seq', greatest(23, (select last_value from public.order_code_seq)));

-- -------------------------------------------------------------------------------------
-- 5. VOUCHERS (FREESHIP12 + SHIPZERO16 + RESKIN10)
-- -------------------------------------------------------------------------------------
insert into public.vouchers (
  code, description, discount_type, discount_value, max_discount_amount,
  min_order_amount, allowed_delivery_method, expires_at, is_active
) values
  (
    'FREESHIP12',
    'Ưu đãi 12.000đ cho đơn bàn giao trực tiếp QR Handshake từ 50.000đ tại ĐH FTU.',
    'fixed', 12000, 12000, 50000, 'qr_handshake',
    greatest('2026-11-30 23:59:59+07'::timestamptz, now() + interval '180 days'),
    true
  ),
  (
    'SHIPZERO16',
    'Miễn 100% phí vận chuyển liên kết (16.000đ) cho đơn giao hàng từ 150.000đ.',
    'freeship', 16000, 16000, 150000, 'delivery',
    now() + interval '180 days',
    true
  ),
  (
    'RESKIN10',
    'Giảm 10% (tối đa 25.000đ) cho mọi đơn từ 100.000đ.',
    'percent', 10, 25000, 100000, null,
    now() + interval '180 days',
    true
  )
on conflict (code) do update
  set description             = excluded.description,
      discount_type           = excluded.discount_type,
      discount_value          = excluded.discount_value,
      max_discount_amount     = excluded.max_discount_amount,
      min_order_amount        = excluded.min_order_amount,
      allowed_delivery_method = excluded.allowed_delivery_method,
      expires_at              = excluded.expires_at,
      is_active               = excluded.is_active;

-- -------------------------------------------------------------------------------------
-- 6. WATCHLISTS (Test Reverse Wishlist & Trigger bắn thông báo khi có bài đăng mới)
-- -------------------------------------------------------------------------------------
insert into public.watchlists (id, user_id, keyword, brand, max_price, min_volume_tier, is_active)
values
  (
    'd1111111-1111-4111-8111-111111111101',
    '11111111-1111-4111-8111-111111111111',
    'Laneige Lip Sleeping Mask',
    'Laneige',
    180000, '60-80%', true
  ),
  (
    'd1111111-1111-4111-8111-111111111102',
    '55555555-5555-4555-8555-555555555555',
    'Laneige Lip Sleeping Mask',
    'Laneige',
    200000, '60-80%', true
  ),
  (
    'd1111111-1111-4111-8111-111111111103',
    '11111111-1111-4111-8111-111111111111',
    'Anessa SPF 50',
    'Anessa',
    200000, '60-80%', true
  ),
  (
    'd1111111-1111-4111-8111-111111111104',
    '55555555-5555-4555-8555-555555555555',
    'Birch Juice',
    'Round Lab',
    180000, '90-95%', true
  )
on conflict (id) do nothing;

-- Tạo sẵn cảnh báo PAO cho món Retinol còn <= 30 ngày của Minh Anh
select public.generate_pao_alerts(current_date);

commit;
