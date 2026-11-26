-- =====================================================================================
-- ReSkin Marketplace — Seed Data (Môi trường mô phỏng ĐH FTU)
-- -------------------------------------------------------------------------------------
-- Bao gồm:
--   * 5 tài khoản mẫu (Minh Anh - người mua chính tại ĐH FTU; Khánh Linh & Thảo Vy -
--     2 người bán uy tín tại FTU; Hải Yến - người mua phụ; Trọng tài ReSkin - admin).
--   * Digital Skin ID da hỗn hợp + Cool tone cho Minh Anh, 2 món tủ đồ cá nhân +
--     Personal Blacklist (Linalool, Fragrance).
--   * 12 sản phẩm mỹ phẩm pass đang mở bán (available) có mảng INCI chuẩn.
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
-- 3. 12 SẢN PHẨM MỸ PHẨM PASS THỰC TẾ (ĐANG MỞ BÁN — ĐẦY ĐỦ INCI CHUẨN)
-- -------------------------------------------------------------------------------------
insert into public.products (
  id, seller_id, title, brand, category_slug, product_category, undertone,
  inci_ingredients, key_highlights, price, original_price,
  total_capacity_ml, remaining_capacity_ml, volume_tier, is_opened, opened_at,
  expiry_date, pao_months, pass_reason, meetup_area,
  cover_photo_url, verification_photo_url, invoice_url, batch_code_url,
  batch_code_text, retailer_source, is_verified, status
) values
  -- 1. Round Lab Birch Juice SPF 50+ (165.000đ) — xuất hiện xuyên suốt wireframe 01–09
  (
    'a0000001-0000-4000-8000-000000000001',
    '22222222-2222-4222-8222-222222222222',
    'Birch Juice Moisturizing Sun Cream SPF 50+',
    'Round Lab',
    'sunscreen', 'skincare_liquid', 'None',
    array['Water', 'Dibutyl Adipate', 'Propanediol', 'Diethylamino Hydroxybenzoyl Hexyl Benzoate', 'Niacinamide', 'Betula Platyphylla Japonica Juice', 'Sodium Hyaluronate', 'Glycerin', 'Adenosine', 'Ascorbic Acid'],
    array['Không cồn khô', 'Không hương liệu', 'Mỏng nhẹ không vệt trắng', 'Cấp ẩm nhựa bạch dương'],
    165000, 340000, 50, 45, '90-95%', true,
    (current_date - interval '2 months')::date,
    (current_date + interval '20 months')::date,
    12,
    'Đổi sang kem chống nắng nâng tone cho mùa hè nên pass lại, mới dùng thử 4–5 lần.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/a0000001/invoice.webp',
    '22222222-2222-4222-8222-222222222222/products/a0000001/batch.webp',
    'RL26B08A', 'Shopee Mall', true, 'available'
  ),
  -- 2. Beauty of Joseon Relief Sun SPF 50+ (155.000đ) — nguyên seal, chưa kèm hóa đơn (đối chiếu so sánh)
  (
    'a0000001-0000-4000-8000-000000000002',
    '33333333-3333-4333-8333-333333333333',
    'Relief Sun: Rice + Probiotics SPF 50+',
    'Beauty of Joseon',
    'sunscreen', 'skincare_liquid', 'None',
    array['Water', 'Oryza Sativa (Rice) Extract', 'Dibutyl Adipate', 'Propanediol', 'Ethylhexyl Triazone', 'Niacinamide', 'Glycerin', 'Lactobacillus/Pumpkin Ferment Extract', 'Camellia Sinensis Leaf Extract', 'Tocopherol'],
    array['Nguyên seal 100%', 'Chiết xuất gạo & men vi sinh', 'Lành tính da nhạy cảm', 'Không hương liệu'],
    155000, 320000, 50, 50, 'unopened_100', false, null,
    (current_date + interval '23 months')::date,
    12,
    'Mua combo 2 tuýp ở Hàn về dùng không kịp, pass nguyên seal 1 tuýp.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1608248597279-f99d160bfcbc?auto=format&fit=crop&w=800&q=80',
    null, null,
    'BOJ26D14', null, false, 'available'
  ),
  -- 3. Skin1004 Centella Air-Fit Suncream (190.000đ)
  (
    'a0000001-0000-4000-8000-000000000003',
    '22222222-2222-4222-8222-222222222222',
    'Madagascar Centella Air-Fit Suncream Plus SPF 50+',
    'SKIN1004',
    'sunscreen', 'skincare_liquid', 'None',
    array['Centella Asiatica Extract', 'Zinc Oxide', 'Cyclopentasiloxane', 'Niacinamide', 'Butylene Glycol', 'Glycerin', 'Madecassoside', 'Asiaticoside', 'Panthenol'],
    array['Chống nắng vật lý dịu nhẹ', 'Làm dịu da mụn', 'Kiềm dầu nhẹ', 'Nguyên seal + bill Hasaki'],
    190000, 360000, 50, 50, 'unopened_100', false, null,
    (current_date + interval '22 months')::date,
    12,
    'Được tặng sinh nhật nhưng mình đang dùng kem hóa học nên pass lại cho bạn cần.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1598440947619-2c35fc9aa908?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1611930022073-b7a4ba5fcccd?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/a0000003/invoice.webp',
    '22222222-2222-4222-8222-222222222222/products/a0000003/batch.webp',
    'SK104E22', 'Hasaki', true, 'available'
  ),
  -- 4. The Ordinary Niacinamide 10% + Zinc 1% (120.000đ)
  (
    'a0000001-0000-4000-8000-000000000004',
    '22222222-2222-4222-8222-222222222222',
    'Niacinamide 10% + Zinc 1% Serum',
    'The Ordinary',
    'serum', 'skincare_liquid', 'None',
    array['Aqua', 'Niacinamide', 'Pentylene Glycol', 'Zinc PCA', 'Dimethyl Isosorbide', 'Tamarindus Indica Seed Gum', 'Xanthan Gum', 'Isoceteth-20', 'Ethoxydiglycol', 'Phenoxyethanol'],
    array['Kiềm dầu thu nhỏ lỗ chân lông', 'Hỗ trợ giảm thâm mụn', 'Không cồn & hương liệu', 'Beginner-friendly'],
    120000, 230000, 30, 27, '90-95%', true,
    (current_date - interval '2 months')::date,
    (current_date + interval '18 months')::date,
    12,
    'Lên đời serum B3 20% nên pass lại chai mới mở, soi đèn còn gần đầy cổ chai.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1620916297397-a4a5402a3c6c?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/a0000004/invoice.webp',
    '22222222-2222-4222-8222-222222222222/products/a0000004/batch.webp',
    'TO26K09', 'Watsons', true, 'available'
  ),
  -- 5. COSRX BHA Blackhead Power Liquid (185.000đ) — test Routine Conflict (BHA + Retinol) & badge vàng
  (
    'a0000001-0000-4000-8000-000000000005',
    '33333333-3333-4333-8333-333333333333',
    'BHA Blackhead Power Liquid',
    'COSRX',
    'serum', 'skincare_liquid', 'None',
    array['Salix Alba (Willow) Bark Water', 'Butylene Glycol', 'Betaine Salicylate', 'Niacinamide', '1,2-Hexanediol', 'Arginine', 'Panthenol', 'Sodium Hyaluronate', 'Xanthan Gum'],
    array['BHA 4% làm sạch lỗ chân lông', 'Giảm mụn đầu đen', 'Không hương liệu', 'Còn hơn 75% dung tích'],
    185000, 390000, 100, 75, '60-80%', true,
    (current_date - interval '4 months')::date,
    (current_date + interval '16 months')::date,
    12,
    'Chuyển sang dùng Azelaic Acid theo đơn bác sĩ nên pass lại chai BHA còn rất nhiều.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1617897903246-719242758050?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1617897903246-719242758050?auto=format&fit=crop&w=800&q=80',
    '33333333-3333-4333-8333-333333333333/products/a0000005/invoice.webp',
    '33333333-3333-4333-8333-333333333333/products/a0000005/batch.webp',
    'CSX25M18', 'Shopee Mall', true, 'available'
  ),
  -- 6. La Roche-Posay Effaclar Duo+ M (245.000đ)
  (
    'a0000001-0000-4000-8000-000000000006',
    '22222222-2222-4222-8222-222222222222',
    'Effaclar Duo+ M Anti-Imperfections',
    'La Roche-Posay',
    'moisturizer', 'skincare_liquid', 'None',
    array['Aqua', 'Glycerin', 'Dimethicone', 'Niacinamide', 'Salicylic Acid', 'Piroctone Olamine', 'Zinc PCA', 'Capryloyl Salicylic Acid', 'Propanediol', 'Ceramide NP'],
    array['Giảm mụn viêm & thâm sau mụn', 'Kiểm soát dầu thừa', 'Không gây bít tắc lỗ chân lông', 'Mua chính hãng Guardian'],
    245000, 475000, 40, 30, '60-80%', true,
    (current_date - interval '3 months')::date,
    (current_date + interval '19 months')::date,
    12,
    'Da đã hết mụn chuyển sang routine phục hồi B5 nên pass lại cho bạn cần.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1570194065650-d99fb4b8ccb0?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1570194065650-d99fb4b8ccb0?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/a0000006/invoice.webp',
    '22222222-2222-4222-8222-222222222222/products/a0000006/batch.webp',
    'LRP54X02', 'Guardian', true, 'available'
  ),
  -- 7. Son Rom&nd #CoolTone (115.000đ) — liquid_lip_cushion, mới swatch 1 lần (90-95%)
  (
    'a0000001-0000-4000-8000-000000000007',
    '33333333-3333-4333-8333-333333333333',
    'Juicy Lasting Tint #25 Bare Grape (#CoolTone)',
    'Rom&nd',
    'lipstick', 'liquid_lip_cushion', 'Cool',
    array['Water', 'Octyldodecanol', 'Dimethicone', 'Butylene Glycol', 'Sorbitan Stearate', 'Ethylcellulose', 'Glycerin', 'Squalane', 'Tocopherol', 'CI 77491'],
    array['Chuẩn #CoolTone hồng đất lạnh', 'Mới swatch ra tay 1 lần', 'Đầu cọ nguyên sạch', 'Bill TikTok Shop Mall'],
    115000, 219000, 5.5, 5.2, '90-95%', true,
    (current_date - interval '1 month')::date,
    (current_date + interval '21 months')::date,
    12,
    'Da mình Warm tone đánh lên bị lạnh mặt, mới swatch đúng 1 lần ra mu bàn tay.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1586495777744-4413f21062fa?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1631214524020-7e18db9a8f92?auto=format&fit=crop&w=800&q=80',
    '33333333-3333-4333-8333-333333333333/products/a0000007/invoice.webp',
    '33333333-3333-4333-8333-333333333333/products/a0000007/batch.webp',
    'RM26C19', 'TikTok Shop Mall', true, 'available'
  ),
  -- 8. Mặt nạ ngủ môi Laneige (160.000đ) — chứa Fragrance & Linalool (test 🔴 Blacklist + Watchlist)
  (
    'a0000001-0000-4000-8000-000000000008',
    '22222222-2222-4222-8222-222222222222',
    'Lip Sleeping Mask EX Berry 20g',
    'Laneige',
    'moisturizer', 'skincare_liquid', 'None',
    array['Diisostearyl Malate', 'Hydrogenated Polyisobutene', 'Butyrospermum Parkii (Shea) Butter', 'Cocos Nucifera (Coconut) Oil', 'Ascorbic Acid', 'Tocopherol', 'Fragrance', 'Limonene', 'Linalool'],
    array['Ủ môi mềm mịn qua đêm', 'Kèm cọ silicone sạch', 'Còn 80% hũ fullsize 20g', 'Hương dâu ngọt nhẹ'],
    160000, 420000, 20, 16, '60-80%', true,
    (current_date - interval '3 months')::date,
    (current_date + interval '20 months')::date,
    12,
    'Dùng hũ mini mãi không hết nên pass hũ 20g cho bạn thích dưỡng môi ban đêm.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1612817288484-6f916006741a?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1612817288484-6f916006741a?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/a0000008/invoice.webp',
    '22222222-2222-4222-8222-222222222222/products/a0000008/batch.webp',
    'LN26A04', 'Shopee Mall', true, 'available'
  ),
  -- 9. Klairs Freshly Juiced Vitamin Drop (135.000đ) — PAO 6M còn ~1.5 tháng (test PAO đỏ + 30-50%)
  (
    'a0000001-0000-4000-8000-000000000009',
    '33333333-3333-4333-8333-333333333333',
    'Freshly Juiced Vitamin Drop 5% Vitamin C',
    'Dear, Klairs',
    'serum', 'skincare_liquid', 'None',
    array['Water', 'Propylene Glycol', 'Ascorbic Acid', 'Hydroxyethylcellulose', 'Centella Asiatica Extract', 'Citrus Junos Fruit Extract', 'Sodium Ascorbyl Phosphate', 'Glycerin'],
    array['Vitamin C 5% dịu nhẹ', 'Giá trải nghiệm hoạt chất', 'Bảo quản tủ lạnh trong veo', 'PAO còn ~6 tuần'],
    135000, 350000, 35, 15, '30-50%', true,
    (current_date - interval '4 months 15 days')::date,
    (current_date + interval '14 months')::date,
    6,
    'Dùng gần hết muốn nâng lên Vitamin C 15%, pass rẻ cho bạn mới muốn test hợp da.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1611080626919-7cf5a9dbab5b?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1611080626919-7cf5a9dbab5b?auto=format&fit=crop&w=800&q=80',
    '33333333-3333-4333-8333-333333333333/products/a0000009/invoice.webp',
    '33333333-3333-4333-8333-333333333333/products/a0000009/batch.webp',
    'KL26F11', 'Hasaki', true, 'available'
  ),
  -- 10. CeraVe SA Smoothing Cleanser (210.000đ) — cleanser
  (
    'a0000001-0000-4000-8000-000000000010',
    '22222222-2222-4222-8222-222222222222',
    'SA Smoothing Cleanser 236ml',
    'CeraVe',
    'cleanser', 'skincare_liquid', 'None',
    array['Aqua', 'Sodium Lauroyl Sarcosinate', 'Cocamidopropyl Hydroxysultaine', 'Glycerin', 'Niacinamide', 'Salicylic Acid', 'Ceramide NP', 'Ceramide AP', 'Ceramide EOP', 'Sodium Hyaluronate'],
    array['3 Ceramides thiết yếu', 'Không hương liệu', 'Làm sạch dịu nhẹ da sần', 'Còn ~80% chai 236ml'],
    210000, 385000, 236, 190, '60-80%', true,
    (current_date - interval '2 months 10 days')::date,
    (current_date + interval '24 months')::date,
    12,
    'Đổi sang sữa rửa mặt dạng kem cho mùa đông nên pass lại, vòi pump sạch sẽ.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1556228578-8c89e6adf883?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1556228578-8c89e6adf883?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/a0000010/invoice.webp',
    '22222222-2222-4222-8222-222222222222/products/a0000010/batch.webp',
    'CV20Y88', 'Guardian', true, 'available'
  ),
  -- 11. Clio Kill Cover Mesh Glow Cushion #03 Linen (320.000đ) — test phí sàn 3% (>300k) & lệch Warm tone
  (
    'a0000001-0000-4000-8000-000000000011',
    '33333333-3333-4333-8333-333333333333',
    'Kill Cover Mesh Glow Cushion #03 Linen (#WarmTone)',
    'CLIO',
    'cushion', 'liquid_lip_cushion', 'Warm',
    array['Water', 'Titanium Dioxide', 'Cyclopentasiloxane', 'Niacinamide', 'Butylene Glycol', 'Glycerin', 'Panthenol', 'Adenosine', 'Tocopherol', 'CI 77492'],
    array['Căng bóng tự nhiên #WarmTone', 'Mới dặm thử 1 lần — bông mút mới tinh', 'SPF 50+ PA++++', 'Kèm vỏ gương sang trọng'],
    320000, 590000, 15, 14.5, '90-95%', true,
    (current_date - interval '25 days')::date,
    (current_date + interval '22 months')::date,
    12,
    'Mua nhầm tone #03 hơi vàng so với da mình, mới chấm thử đúng 1 góc bông mút.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=800&q=80',
    '33333333-3333-4333-8333-333333333333/products/a0000011/invoice.webp',
    '33333333-3333-4333-8333-333333333333/products/a0000011/batch.webp',
    'CL26H05', 'Shopee Mall', true, 'available'
  ),
  -- 12. MAC Matte Lipstick #646 Marrakesh (265.000đ) — bullet_lipstick (đo chiều dài thân son)
  (
    'a0000001-0000-4000-8000-000000000012',
    '22222222-2222-4222-8222-222222222222',
    'Matte Lipstick #646 Marrakesh (#WarmTone)',
    'MAC',
    'lipstick', 'bullet_lipstick', 'Warm',
    array['Octyldodecanol', 'Ricinus Communis (Castor) Seed Oil', 'Silica', 'Tricaprylyl Citrate', 'Microcrystalline Wax', 'Tocopherol', 'Ascorbyl Palmitate', 'CI 77491', 'CI 15850'],
    array['Son thỏi đỏ đất tôn da Warm/Neutral', 'Vặn kịch đo cạnh nắp còn >90%', 'Đã khử khuẩn đầu son', 'Bill chính hãng Watsons'],
    265000, 620000, 3.0, 2.7, '90-95%', true,
    (current_date - interval '5 months')::date,
    (current_date + interval '26 months')::date,
    24,
    'Ít trang điểm đậm khi đi học nên pass lại cho bạn mê tone đỏ đất trầm.',
    'ĐH FTU',
    'https://images.unsplash.com/photo-1586495777744-4413f21062fa?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1586495777744-4413f21062fa?auto=format&fit=crop&w=800&q=80',
    '22222222-2222-4222-8222-222222222222/products/a0000012/invoice.webp',
    '22222222-2222-4222-8222-222222222222/products/a0000012/batch.webp',
    'MC25A91', 'Watsons', true, 'available'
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
