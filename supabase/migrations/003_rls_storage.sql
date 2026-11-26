-- =====================================================================================
-- ReSkin Marketplace — Migration 003: Row Level Security, quyền cột, Storage & Realtime
-- -------------------------------------------------------------------------------------
-- Mô hình bảo mật 3 lớp:
--   (1) GRANT theo cột  : chặn client ghi các cột hệ thống (số dư, trust_score, status, is_verified...)
--   (2) RLS theo dòng   : mỗi người chỉ thấy/ghi dữ liệu của mình; trọng tài (is_admin) xem toàn bộ
--   (3) RPC SECURITY DEFINER (002): mọi biến động tiền & trạng thái đơn
-- Quy ước: dùng (select auth.uid()) để Postgres cache giá trị theo câu lệnh (tối ưu RLS).
-- =====================================================================================

-- =====================================================================================
-- 1. GRANTS — thu hồi mặc định của Supabase rồi cấp lại tối thiểu
-- =====================================================================================
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- profiles: đọc dòng của mình (RLS), chỉ sửa thông tin cá nhân + Digital Skin ID
grant select on public.profiles to authenticated;
grant insert (id, full_name, avatar_url, campus_area, digital_skin_id) on public.profiles to authenticated;
grant update (full_name, avatar_url, campus_area, digital_skin_id)     on public.profiles to authenticated;

-- Hồ sơ tín nhiệm công khai
grant select on public.public_profiles to anon, authenticated;

-- user_cabinet_items: source_order_id do hệ thống ghi
grant select, delete on public.user_cabinet_items to authenticated;
grant insert (user_id, product_name, brand, inci_ingredients, reaction_status, usage_slot, opened_at, pao_months)
  on public.user_cabinet_items to authenticated;
grant update (product_name, brand, inci_ingredients, reaction_status, usage_slot, opened_at, pao_months)
  on public.user_cabinet_items to authenticated;

-- user_allergen_blacklist: Server Action (phiên người dùng) cập nhật kết quả Cross-Elimination
grant select, delete on public.user_allergen_blacklist to authenticated;
grant insert (user_id, inci_name, suspect_score, reason_note) on public.user_allergen_blacklist to authenticated;
grant update (suspect_score, reason_note)                     on public.user_allergen_blacklist to authenticated;

-- products: khách xem công khai; người bán không được tự set status / is_verified / seller_id
grant select on public.products to anon, authenticated;
grant insert (
  seller_id, title, brand, category_slug, product_category, undertone, inci_ingredients, key_highlights,
  price, original_price, total_capacity_ml, remaining_capacity_ml, volume_tier, is_opened, opened_at,
  expiry_date, pao_months, pass_reason, meetup_area, cover_photo_url, verification_photo_url,
  invoice_url, batch_code_url, batch_code_text, retailer_source
) on public.products to authenticated;
grant update (
  title, brand, category_slug, product_category, undertone, inci_ingredients, key_highlights,
  price, original_price, total_capacity_ml, remaining_capacity_ml, volume_tier, is_opened, opened_at,
  expiry_date, pao_months, pass_reason, meetup_area, cover_photo_url, verification_photo_url,
  invoice_url, batch_code_url, batch_code_text, retailer_source
) on public.products to authenticated;
grant delete on public.products to authenticated;

-- offers: seller_id / offered_price / expires_at do trigger tính lại
grant select on public.offers to authenticated;
grant insert (product_id, buyer_id, discount_percent) on public.offers to authenticated;
grant update (status) on public.offers to authenticated;

-- orders: CHỈ ĐỌC, và KHÔNG cấp cột qr_handshake_token (bí mật của người mua -> RPC get_order_handshake_token)
--   => Client phải select danh sách cột tường minh (xem ORDER_SAFE_COLUMNS trong src/types/database.ts)
grant select (
  id, order_code, product_id, buyer_id, seller_id, offer_id, item_price, shipping_fee, platform_fee,
  voucher_code, discount_amount, escrow_total, delivery_method, shipping_address, meetup_location,
  meetup_time, status, packed_at, delivered_at, inspection_deadline_at, completed_at, created_at, updated_at
) on public.orders to authenticated;

-- Sổ cái & khiếu nại: chỉ đọc (ghi qua RPC)
grant select on public.wallet_transactions to authenticated;
grant select on public.disputes to authenticated;

-- reviews: công khai đọc; người mua đơn hoàn tất được viết/sửa
grant select on public.reviews to anon, authenticated;
grant insert (order_id, reviewer_id, seller_id, tags, comment) on public.reviews to authenticated;
grant update (tags, comment) on public.reviews to authenticated;

-- watchlists
grant select, delete on public.watchlists to authenticated;
grant insert (user_id, keyword, brand, max_price, min_volume_tier, is_active) on public.watchlists to authenticated;
grant update (keyword, brand, max_price, min_volume_tier, is_active)          on public.watchlists to authenticated;

-- notifications: hệ thống tạo; người dùng chỉ đánh dấu đã đọc / xóa
grant select, delete on public.notifications to authenticated;
grant update (is_read) on public.notifications to authenticated;

-- vouchers: chỉ đọc (ReSkin Assistant tra cứu điều kiện)
grant select on public.vouchers to anon, authenticated;

-- messages: is_filtered do trigger/Server Action quyết định
grant select on public.messages to authenticated;
grant insert (product_id, sender_id, receiver_id, offer_id, content) on public.messages to authenticated;

-- =====================================================================================
-- 2. BẬT RLS CHO TOÀN BỘ 13 BẢNG
-- =====================================================================================
alter table public.profiles                enable row level security;
alter table public.user_cabinet_items      enable row level security;
alter table public.user_allergen_blacklist enable row level security;
alter table public.products                enable row level security;
alter table public.offers                  enable row level security;
alter table public.orders                  enable row level security;
alter table public.wallet_transactions     enable row level security;
alter table public.disputes                enable row level security;
alter table public.reviews                 enable row level security;
alter table public.watchlists              enable row level security;
alter table public.notifications           enable row level security;
alter table public.vouchers                enable row level security;
alter table public.messages                enable row level security;

-- =====================================================================================
-- 3. POLICIES
-- =====================================================================================

-- ---------- profiles ----------
create policy profiles_select_own_or_admin on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));

create policy profiles_insert_own on public.profiles
  for insert to authenticated
  with check (id = (select auth.uid()));

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---------- user_cabinet_items ----------
create policy cabinet_select_own on public.user_cabinet_items
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy cabinet_insert_own on public.user_cabinet_items
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy cabinet_update_own on public.user_cabinet_items
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy cabinet_delete_own on public.user_cabinet_items
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------- user_allergen_blacklist ----------
create policy blacklist_select_own on public.user_allergen_blacklist
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy blacklist_insert_own on public.user_allergen_blacklist
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy blacklist_update_own on public.user_allergen_blacklist
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy blacklist_delete_own on public.user_allergen_blacklist
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------- products ----------
-- Công khai mọi bài đăng trừ bài bị gỡ (rejected_expired) — bài bị gỡ chỉ chủ bài & trọng tài thấy
create policy products_select_public on public.products
  for select to anon, authenticated
  using (
    status <> 'rejected_expired'
    or seller_id = (select auth.uid())
    or (select private.is_admin())
  );

create policy products_insert_own on public.products
  for insert to authenticated
  with check (seller_id = (select auth.uid()));

-- Người bán chỉ sửa bài khi còn 'available' (đã có người chốt -> khóa nội dung)
create policy products_update_own_available on public.products
  for update to authenticated
  using (seller_id = (select auth.uid()) and status = 'available')
  with check (seller_id = (select auth.uid()));

create policy products_update_admin on public.products
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy products_delete_own_available on public.products
  for delete to authenticated
  using (
    seller_id = (select auth.uid())
    and status = 'available'
    and not exists (select 1 from public.orders o where o.product_id = products.id)
  );

-- ---------- offers ----------
create policy offers_select_participants on public.offers
  for select to authenticated
  using (
    buyer_id = (select auth.uid())
    or seller_id = (select auth.uid())
    or (select private.is_admin())
  );

create policy offers_insert_buyer on public.offers
  for insert to authenticated
  with check (buyer_id = (select auth.uid()));

-- Người bán: từ chối (rejected). Người mua: rút lại (expired). Chấp nhận -> RPC accept_smart_offer_and_lock.
create policy offers_update_participants on public.offers
  for update to authenticated
  using (
    status = 'pending'
    and (seller_id = (select auth.uid()) or buyer_id = (select auth.uid()))
  )
  with check (
    (seller_id = (select auth.uid()) and status = 'rejected')
    or (buyer_id = (select auth.uid()) and status = 'expired')
  );

-- ---------- orders (chỉ đọc) ----------
create policy orders_select_participants on public.orders
  for select to authenticated
  using (
    buyer_id = (select auth.uid())
    or seller_id = (select auth.uid())
    or (select private.is_admin())
  );

-- ---------- wallet_transactions (chỉ đọc) ----------
create policy wallet_tx_select_own on public.wallet_transactions
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

-- ---------- disputes (chỉ đọc) ----------
create policy disputes_select_participants on public.disputes
  for select to authenticated
  using (
    reporter_id = (select auth.uid())
    or exists (
      select 1 from public.orders o
       where o.id = disputes.order_id
         and (o.seller_id = (select auth.uid()) or o.buyer_id = (select auth.uid()))
    )
    or (select private.is_admin())
  );

-- ---------- reviews ----------
create policy reviews_select_public on public.reviews
  for select to anon, authenticated
  using (true);

create policy reviews_insert_buyer_completed on public.reviews
  for insert to authenticated
  with check (
    reviewer_id = (select auth.uid())
    and exists (
      select 1 from public.orders o
       where o.id = reviews.order_id
         and o.buyer_id = (select auth.uid())
         and o.seller_id = reviews.seller_id
         and o.status = 'completed'
    )
  );

create policy reviews_update_own on public.reviews
  for update to authenticated
  using (reviewer_id = (select auth.uid()))
  with check (reviewer_id = (select auth.uid()));

-- ---------- watchlists ----------
create policy watchlists_select_own on public.watchlists
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy watchlists_insert_own on public.watchlists
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy watchlists_update_own on public.watchlists
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy watchlists_delete_own on public.watchlists
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------- notifications ----------
create policy notifications_select_own on public.notifications
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy notifications_update_own on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy notifications_delete_own on public.notifications
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------- vouchers ----------
create policy vouchers_select_active on public.vouchers
  for select to anon, authenticated
  using (is_active or (select private.is_admin()));

-- ---------- messages ----------
create policy messages_select_participants on public.messages
  for select to authenticated
  using (
    sender_id = (select auth.uid())
    or receiver_id = (select auth.uid())
    or (select private.is_admin())
  );

create policy messages_insert_sender on public.messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and not exists (select 1 from public.profiles pr where pr.id = (select auth.uid()) and pr.is_banned)
  );

-- =====================================================================================
-- 4. STORAGE BUCKETS
-- -------------------------------------------------------------------------------------
-- Quy ước object path (thư mục đầu tiên = owner):
--   product-media     : {user_id}/products/{product_id|draft}/{cover|flash|...}.webp   (public đọc)
--   verification-docs : {user_id}/products/{product_id|draft}/{invoice|batch}.webp     (private)
--                       disputes/{order_id}/{user_id}-{n}.webp                          (private, bằng chứng khiếu nại)
-- Ảnh được nén WebP (max 1200px, <300KB) phía client trước khi upload.
-- =====================================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('product-media', 'product-media', true, 1048576,
   array['image/webp', 'image/jpeg', 'image/png', 'image/avif']),
  ('verification-docs', 'verification-docs', false, 2097152,
   array['image/webp', 'image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ---------- product-media (public) ----------
create policy product_media_public_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'product-media');

create policy product_media_owner_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'product-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy product_media_owner_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'product-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'product-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy product_media_owner_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'product-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ---------- verification-docs (private: chủ bài đăng + trọng tài; bằng chứng khiếu nại: 2 bên của đơn) ----------
create policy verification_docs_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'verification-docs'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (select private.is_admin())
      or (
        (storage.foldername(name))[1] = 'disputes'
        and exists (
          select 1 from public.orders o
           where o.id::text = (storage.foldername(name))[2]
             and (o.buyer_id = (select auth.uid()) or o.seller_id = (select auth.uid()))
        )
      )
    )
  );

create policy verification_docs_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'verification-docs'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (
        (storage.foldername(name))[1] = 'disputes'
        and exists (
          select 1 from public.orders o
           where o.id::text = (storage.foldername(name))[2]
             and o.buyer_id = (select auth.uid())
        )
      )
    )
  );

create policy verification_docs_owner_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'verification-docs'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'verification-docs'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy verification_docs_owner_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'verification-docs'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- =====================================================================================
-- 5. REALTIME — chat, thông báo, trạng thái đơn & trả giá
-- =====================================================================================
do $$
declare
  t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['messages', 'notifications', 'orders', 'offers'] loop
      if not exists (
        select 1 from pg_publication_tables
         where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
      ) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end;
$$;
