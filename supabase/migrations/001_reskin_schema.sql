-- =====================================================================================
-- ReSkin Marketplace — Migration 001: Schema, ràng buộc toàn vẹn & indexes
-- -------------------------------------------------------------------------------------
-- 13 bảng nghiệp vụ cho 6 phân hệ:
--   (1) Skin-Tech       : profiles, user_cabinet_items, user_allergen_blacklist
--   (2) Niêm yết        : products
--   (3) Giao dịch       : offers, orders, messages
--   (4) Tài chính/Tín nhiệm: wallet_transactions, reviews, vouchers
--   (5) Trọng tài       : disputes
--   (6) Bổ sung         : watchlists, notifications
-- Quy ước:
--   * Tiền tệ: bigint (VNĐ, số nguyên) — cấm float.
--   * Khóa chính: uuid gen_random_uuid() (trừ vouchers.code).
--   * Hàm nội bộ đặt trong schema `private` (không lộ qua PostgREST API).
-- File tiếp theo: 002_escrow_rpc.sql (RPC ví Escrow + triggers), 003_rls_storage.sql (RLS + Storage).
-- =====================================================================================

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
comment on schema private is 'Hàm/bảng nội bộ của ReSkin — KHÔNG thêm vào exposed schemas của API.';

-- -------------------------------------------------------------------------------------
-- Hàm tiện ích dùng chung
-- -------------------------------------------------------------------------------------

-- Tự động cập nhật updated_at
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Thứ hạng dung tích còn lại (dùng cho watchlist min_volume_tier)
create or replace function private.volume_tier_rank(p_tier text)
returns int
language sql
immutable
set search_path = ''
as $$
  select case p_tier
    when 'unopened_100' then 4
    when '90-95%'       then 3
    when '60-80%'       then 2
    when '30-50%'       then 1
    else 0
  end;
$$;

-- =====================================================================================
-- PHÂN HỆ 1 — SKIN-TECH
-- =====================================================================================

-- 1. profiles -------------------------------------------------------------------------
create table public.profiles (
  id                     uuid primary key references auth.users (id) on delete cascade,
  full_name              text not null default '' check (char_length(full_name) <= 80),
  avatar_url             text,
  campus_area            text not null default 'ĐH FTU' check (char_length(campus_area) between 1 and 80),
  -- Digital Skin ID: { skin_type, undertone, irritation_history[], active_ingredients[], skin_concerns[], completed_at }
  digital_skin_id        jsonb,
  wallet_balance         bigint not null default 0 check (wallet_balance >= 0),
  escrow_held_balance    bigint not null default 0 check (escrow_held_balance >= 0),
  -- Khoản phạt chưa thu đủ (ví không đủ số dư) — tự động cấn trừ ở lần giải ngân kế tiếp
  outstanding_penalty    bigint not null default 0 check (outstanding_penalty >= 0),
  trust_score            int    not null default 100 check (trust_score between 0 and 100),
  completed_orders_count int    not null default 0 check (completed_orders_count >= 0),
  total_orders_count     int    not null default 0 check (total_orders_count >= 0),
  avg_packing_minutes    int             check (avg_packing_minutes is null or avg_packing_minutes >= 0),
  is_banned              boolean not null default false,
  is_admin               boolean not null default false, -- Trọng tài / Admin demo
  no_show_strikes        int    not null default 0 check (no_show_strikes >= 0),
  voucher_banned_until   timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  constraint profiles_completed_le_total check (completed_orders_count <= total_orders_count),
  constraint profiles_digital_skin_id_shape check (
    digital_skin_id is null
    or (
      jsonb_typeof(digital_skin_id) = 'object'
      and (not digital_skin_id ? 'skin_type'
           or digital_skin_id ->> 'skin_type' in ('oily', 'dry', 'combination', 'sensitive', 'normal'))
      and (not digital_skin_id ? 'undertone'
           or digital_skin_id ->> 'undertone' in ('Cool', 'Warm', 'Neutral'))
      and (not digital_skin_id ? 'irritation_history' or jsonb_typeof(digital_skin_id -> 'irritation_history') = 'array')
      and (not digital_skin_id ? 'active_ingredients' or jsonb_typeof(digital_skin_id -> 'active_ingredients') = 'array')
      and (not digital_skin_id ? 'skin_concerns'      or jsonb_typeof(digital_skin_id -> 'skin_concerns') = 'array')
    )
  )
);
comment on table  public.profiles is 'Hồ sơ người dùng + Digital Skin ID + ví bảo chứng + hồ sơ tín nhiệm.';
comment on column public.profiles.wallet_balance is 'Số dư khả dụng (VNĐ). Chỉ thay đổi qua RPC SECURITY DEFINER.';
comment on column public.profiles.escrow_held_balance is 'Tổng tiền đang khóa bảo chứng (VNĐ) = Σ escrow_total các đơn đang hoạt động của người mua.';

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- Tự tạo profile khi đăng ký auth.users
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(coalesce(new.email, ''), '@', 1), ''),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- 2. user_cabinet_items (Tủ đồ cá nhân) ----------------------------------------------
create table public.user_cabinet_items (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles (id) on delete cascade,
  source_order_id  uuid, -- FK tới orders được thêm sau khi tạo bảng orders
  product_name     text not null check (char_length(product_name) between 1 and 200),
  brand            text not null default '' check (char_length(brand) <= 100),
  inci_ingredients text[] not null default '{}',
  reaction_status  text not null default 'safe' check (reaction_status in ('safe', 'irritated')),
  usage_slot       text not null default 'BOTH' check (usage_slot in ('AM', 'PM', 'BOTH')),
  opened_at        date, -- null = chưa mở nắp (PAO chưa bắt đầu đếm)
  pao_months       int  not null default 12 check (pao_months > 0 and pao_months <= 60),
  created_at       timestamptz not null default now()
);
comment on table public.user_cabinet_items is 'Tủ đồ cá nhân: nguồn dữ liệu Tập A (safe) / Tập B (irritated), PAO countdown & routine conflict.';

-- 3. user_allergen_blacklist (Personal Blacklist) -------------------------------------
create table public.user_allergen_blacklist (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  inci_name     text not null check (char_length(inci_name) between 1 and 150),
  suspect_score int  not null default 50 check (suspect_score between 0 and 100),
  reason_note   text check (reason_note is null or char_length(reason_note) <= 500),
  updated_at    timestamptz not null default now(),
  constraint user_allergen_blacklist_user_inci_key unique (user_id, inci_name)
);
comment on table public.user_allergen_blacklist is 'Kết quả Cross-Elimination (Tập B \ Tập A): 1–3 chất nghi ngờ cao nhất.';

create trigger trg_blacklist_updated_at
  before update on public.user_allergen_blacklist
  for each row execute function private.set_updated_at();

-- =====================================================================================
-- PHÂN HỆ 2 — NIÊM YẾT & XÁC THỰC
-- =====================================================================================

-- 4. products -------------------------------------------------------------------------
create table public.products (
  id                     uuid primary key default gen_random_uuid(),
  seller_id              uuid not null references public.profiles (id) on delete cascade,
  title                  text not null check (char_length(title) between 3 and 160),
  brand                  text not null check (char_length(brand) between 1 and 100),
  category_slug          text not null check (category_slug in ('sunscreen', 'serum', 'moisturizer', 'cleanser', 'lipstick', 'cushion')),
  product_category       text not null check (product_category in ('skincare_liquid', 'bullet_lipstick', 'liquid_lip_cushion')),
  undertone              text not null default 'None' check (undertone in ('Cool', 'Warm', 'Neutral', 'None')),
  inci_ingredients       text[] not null default '{}',
  key_highlights         text[] not null default '{}',
  price                  bigint not null check (price > 0 and price <= 100000000),
  original_price         bigint check (original_price is null or original_price > 0),
  total_capacity_ml      numeric(8, 2) not null check (total_capacity_ml > 0),
  remaining_capacity_ml  numeric(8, 2) not null check (remaining_capacity_ml >= 0),
  volume_tier            text not null check (volume_tier in ('unopened_100', '90-95%', '60-80%', '30-50%')),
  is_opened              boolean not null default false,
  opened_at              date,
  expiry_date            date not null,
  pao_months             int  not null check (pao_months > 0 and pao_months <= 60),
  pass_reason            text check (pass_reason is null or char_length(pass_reason) <= 500),
  meetup_area            text not null default 'ĐH FTU',
  cover_photo_url        text,
  verification_photo_url text, -- ảnh soi đèn flash / đo son / đầu cọ (bucket product-media, public)
  invoice_url            text, -- object path trong bucket verification-docs (private)
  batch_code_url         text, -- object path trong bucket verification-docs (private)
  batch_code_text        text check (batch_code_text is null or char_length(batch_code_text) <= 64),
  retailer_source        text check (retailer_source is null or char_length(retailer_source) <= 80),
  is_verified            boolean not null default false,
  status                 text not null default 'available' check (status in ('available', 'reserved', 'sold', 'rejected_expired')),
  created_at             timestamptz not null default now(),

  constraint products_remaining_le_total check (remaining_capacity_ml <= total_capacity_ml),
  -- Trạng thái mở nắp nhất quán với tier dung tích & ngày mở
  constraint products_opened_consistency check (
    (is_opened = false and opened_at is null and volume_tier = 'unopened_100')
    or (is_opened = true and opened_at is not null and volume_tier <> 'unopened_100')
  ),
  -- Danh mục hiển thị khớp nhóm hàng kiểm chứng
  constraint products_category_mapping check (
    (category_slug in ('sunscreen', 'serum', 'moisturizer', 'cleanser') and product_category = 'skincare_liquid')
    or (category_slug = 'lipstick' and product_category in ('bullet_lipstick', 'liquid_lip_cushion'))
    or (category_slug = 'cushion' and product_category = 'liquid_lip_cushion')
  ),
  -- Son kem / cushion (nguy cơ vệ sinh cao): chỉ duyệt hàng mới swatch 1–2 lần
  constraint products_hygiene_rule check (
    product_category <> 'liquid_lip_cushion' or volume_tier in ('unopened_100', '90-95%')
  ),
  -- Skincare không mang undertone; makeup có thể Cool/Warm/Neutral
  constraint products_undertone_rule check (
    product_category <> 'skincare_liquid' or undertone = 'None'
  ),
  -- Tích Xanh chỉ hợp lệ khi đủ 2 căn cứ số (hóa đơn + batch code)
  constraint products_verified_requires_docs check (
    is_verified = false or (invoice_url is not null and batch_code_url is not null)
  ),
  constraint products_opened_not_future check (opened_at is null or opened_at <= expiry_date)
);
comment on table  public.products is 'Bài đăng mỹ phẩm pass — chuẩn kiểm chứng 3 điểm theo product_category.';
comment on column public.products.invoice_url is 'Object path (bucket verification-docs, private) — hiển thị qua signed URL phía server.';

-- Chặn đăng sản phẩm đã hết hạn / quá PAO (Phân hệ 6 — PAO Countdown, nấc >=100%)
create or replace function private.products_guard_expiry()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status = 'available' then
    if new.expiry_date <= current_date then
      raise exception 'Sản phẩm đã quá hạn sử dụng (%), không được đăng bán.', to_char(new.expiry_date, 'DD/MM/YYYY')
        using errcode = 'P0001', hint = 'RESKIN_PRODUCT_EXPIRED';
    end if;
    if new.is_opened and (new.opened_at + make_interval(months => new.pao_months))::date <= current_date then
      raise exception 'Sản phẩm đã quá hạn sau mở nắp (PAO %M), không được đăng bán.', new.pao_months
        using errcode = 'P0001', hint = 'RESKIN_PAO_EXCEEDED';
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_products_guard_expiry
  before insert or update of expiry_date, opened_at, pao_months, is_opened, status on public.products
  for each row execute function private.products_guard_expiry();

-- 5. offers (Smart Offer -10/-15/-20%) ------------------------------------------------
create table public.offers (
  id               uuid primary key default gen_random_uuid(),
  product_id       uuid not null references public.products (id) on delete cascade,
  buyer_id         uuid not null references public.profiles (id) on delete cascade,
  seller_id        uuid not null references public.profiles (id) on delete cascade,
  discount_percent int  not null check (discount_percent in (10, 15, 20)),
  offered_price    bigint not null check (offered_price > 0),
  status           text not null default 'pending' check (status in ('pending', 'accepted', 'rejected', 'expired')),
  expires_at       timestamptz not null default (now() + interval '24 hours'),
  created_at       timestamptz not null default now(),
  constraint offers_buyer_not_seller check (buyer_id <> seller_id)
);
comment on table public.offers is 'Smart Offer Cards: chỉ cho phép -10/-15/-20% (khóa trả giá vượt -20%).';

-- 6. orders ---------------------------------------------------------------------------
create sequence public.order_code_seq as int start with 1 increment by 1;

create table public.orders (
  id                     uuid primary key default gen_random_uuid(),
  order_code             text not null unique check (order_code ~ '^#RS[0-9]{3,}$'),
  product_id             uuid not null references public.products (id) on delete restrict,
  buyer_id               uuid not null references public.profiles (id) on delete restrict,
  seller_id              uuid not null references public.profiles (id) on delete restrict,
  offer_id               uuid references public.offers (id) on delete set null,
  item_price             bigint not null check (item_price > 0),
  shipping_fee           bigint not null default 0 check (shipping_fee >= 0),
  platform_fee           bigint not null default 0 check (platform_fee >= 0),
  voucher_code           text,
  discount_amount        bigint not null default 0 check (discount_amount >= 0),
  escrow_total           bigint not null check (escrow_total >= 0),
  delivery_method        text not null check (delivery_method in ('delivery', 'qr_handshake')),
  shipping_address       text,
  meetup_location        text,
  meetup_time            timestamptz,
  qr_handshake_token     text unique,
  status                 text not null check (status in ('escrow_locked', 'shipping', 'meetup_scheduled', 'inspection_24h', 'completed', 'disputed', 'refunded')),
  packed_at              timestamptz,
  delivered_at           timestamptz,
  inspection_deadline_at timestamptz,
  completed_at           timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),

  constraint orders_buyer_not_seller check (buyer_id <> seller_id),
  constraint orders_escrow_math check (escrow_total = item_price + shipping_fee - discount_amount),
  constraint orders_platform_fee_le_item check (platform_fee <= item_price),
  constraint orders_delivery_fields check (
    (delivery_method = 'delivery' and shipping_address is not null and qr_handshake_token is null)
    or (delivery_method = 'qr_handshake' and meetup_location is not null and meetup_time is not null and qr_handshake_token is not null and shipping_fee = 0)
  )
);
comment on table  public.orders is 'Đơn hàng bảo chứng Escrow. Chỉ tạo/cập nhật qua RPC SECURITY DEFINER.';
comment on column public.orders.escrow_total is 'Số tiền người mua khóa = item_price + shipping_fee - discount_amount. Phí sàn khấu trừ từ tiền người bán khi giải ngân.';
comment on column public.orders.qr_handshake_token is 'Bí mật của người mua — KHÔNG cấp quyền SELECT cột này cho client (lấy qua RPC get_order_handshake_token).';

create trigger trg_orders_updated_at
  before update on public.orders
  for each row execute function private.set_updated_at();

-- FK ngược từ tủ đồ về đơn hàng nguồn
alter table public.user_cabinet_items
  add constraint user_cabinet_items_source_order_id_fkey
  foreign key (source_order_id) references public.orders (id) on delete set null;

-- 7. wallet_transactions (Sổ cái) -----------------------------------------------------
create table public.wallet_transactions (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles (id) on delete cascade,
  order_id          uuid references public.orders (id) on delete set null,
  tx_type           text not null check (tx_type in ('topup', 'escrow_lock', 'escrow_release', 'refund', 'penalty_compensation', 'penalty_deduction', 'platform_fee', 'shipping_fee')),
  amount            bigint not null,            -- biến động wallet_balance (+ vào ví / - ra ví)
  escrow_delta      bigint not null default 0,  -- biến động escrow_held_balance
  balance_after     bigint not null check (balance_after >= 0),
  escrow_held_after bigint not null default 0 check (escrow_held_after >= 0),
  description       text not null default '',
  created_at        timestamptz not null default now(),
  constraint wallet_transactions_nonzero check (amount <> 0 or escrow_delta <> 0)
);
comment on table public.wallet_transactions is
  'Sổ cái bất biến. Bất biến kế toán: profiles.wallet_balance = Σ amount; profiles.escrow_held_balance = Σ escrow_delta (theo user).';

-- =====================================================================================
-- PHÂN HỆ 5 — TRỌNG TÀI
-- =====================================================================================

-- 8. disputes -------------------------------------------------------------------------
create table public.disputes (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null unique references public.orders (id) on delete cascade,
  reporter_id   uuid not null references public.profiles (id) on delete cascade,
  reason_code   text not null check (reason_code in ('broken_leaking', 'fake_batch_mismatch', 'volume_deficit_30')),
  evidence_urls text[] not null default '{}' check (cardinality(evidence_urls) between 1 and 10),
  description   text check (description is null or char_length(description) <= 1000),
  admin_note    text,
  status        text not null default 'open' check (status in ('open', 'approved_refund', 'rejected_release', 'seller_misrep_penalty')),
  created_at    timestamptz not null default now(),
  resolved_at   timestamptz,
  constraint disputes_resolved_consistency check ((status = 'open') = (resolved_at is null))
);
comment on table public.disputes is 'Chỉ thụ lý 3 lý do khách quan: vỡ/rò rỉ, batch code không khớp (fake), hụt dung tích >30%.';

-- =====================================================================================
-- PHÂN HỆ 4 — TÍN NHIỆM & ƯU ĐÃI
-- =====================================================================================

-- 9. reviews --------------------------------------------------------------------------
create table public.reviews (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null unique references public.orders (id) on delete cascade,
  reviewer_id uuid not null references public.profiles (id) on delete cascade,
  seller_id   uuid not null references public.profiles (id) on delete cascade,
  tags        text[] not null default '{}' check (cardinality(tags) <= 6),
  comment     text check (comment is null or char_length(comment) <= 500),
  created_at  timestamptz not null default now(),
  constraint reviews_not_self check (reviewer_id <> seller_id)
);
comment on table public.reviews is 'Đánh giá gắn tag (#HàngĐúngMôTả, #GóiKỹ5Lớp, #ChuẩnBillMall...) sau đơn hoàn tất.';

-- 12. vouchers ------------------------------------------------------------------------
create table public.vouchers (
  code                    text primary key check (code ~ '^[A-Z0-9_]{3,32}$'),
  description             text not null default '',
  discount_type           text not null check (discount_type in ('fixed', 'percent', 'freeship')),
  discount_value          bigint not null check (discount_value > 0),
  max_discount_amount     bigint check (max_discount_amount is null or max_discount_amount > 0),
  min_order_amount        bigint not null default 0 check (min_order_amount >= 0),
  allowed_delivery_method text check (allowed_delivery_method is null or allowed_delivery_method in ('delivery', 'qr_handshake')),
  expires_at              timestamptz not null,
  is_active               boolean not null default true,
  created_at              timestamptz not null default now(),
  constraint vouchers_percent_range check (discount_type <> 'percent' or discount_value between 1 and 100)
);
comment on table public.vouchers is 'Mã ưu đãi (vd FREESHIP12). Kiểm tra điều kiện tại RPC lock_escrow_order / quote_escrow_order.';

-- =====================================================================================
-- PHÂN HỆ 6 — WISHLIST, THÔNG BÁO, CHAT
-- =====================================================================================

-- 10. watchlists ----------------------------------------------------------------------
create table public.watchlists (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles (id) on delete cascade,
  keyword         text not null check (char_length(btrim(keyword)) between 2 and 120),
  brand           text check (brand is null or char_length(brand) <= 100),
  max_price       bigint check (max_price is null or max_price > 0),
  min_volume_tier text check (min_volume_tier is null or min_volume_tier in ('unopened_100', '90-95%', '60-80%', '30-50%')),
  is_active       boolean not null default true,
  created_at      timestamptz not null default now()
);
comment on table public.watchlists is 'Wishlist / Reverse Wishlist: tự bắn notifications khi có bài đăng khớp.';

-- 11. notifications -------------------------------------------------------------------
create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  type       text not null check (type in (
               'watchlist_match', 'offer_received', 'offer_accepted', 'offer_rejected',
               'order_escrow_locked', 'order_shipping', 'order_delivered', 'order_completed',
               'order_refunded', 'dispute_opened', 'dispute_resolved', 'penalty',
               'wallet_topup', 'pao_warning', 'new_message', 'system')),
  title      text not null check (char_length(title) between 1 and 160),
  body       text not null default '',
  link_url   text,
  is_read    boolean not null default false,
  created_at timestamptz not null default now()
);

-- 13. messages ------------------------------------------------------------------------
create table public.messages (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.products (id) on delete cascade,
  sender_id   uuid not null references public.profiles (id) on delete cascade,
  receiver_id uuid not null references public.profiles (id) on delete cascade,
  offer_id    uuid references public.offers (id) on delete set null,
  content     text not null check (char_length(content) between 1 and 2000),
  is_filtered boolean not null default false,
  created_at  timestamptz not null default now(),
  constraint messages_not_self check (sender_id <> receiver_id)
);
comment on table public.messages is 'Chat realtime theo sản phẩm. Nội dung đã lọc SĐT/link ngoài (Server Action + trigger backstop).';

-- =====================================================================================
-- INDEXES
-- =====================================================================================

-- Chống 2 người mua chốt trùng 1 sản phẩm: tối đa 1 đơn "đang hoạt động" / product
create unique index orders_one_active_per_product_uidx
  on public.orders (product_id)
  where status in ('escrow_locked', 'shipping', 'meetup_scheduled', 'inspection_24h', 'disputed');

-- Mỗi người mua chỉ có 1 offer pending / sản phẩm
create unique index offers_one_pending_per_buyer_uidx
  on public.offers (product_id, buyer_id)
  where status = 'pending';

-- GIN cho truy vấn thành phần INCI (@>, &&)
create index products_inci_gin_idx           on public.products using gin (inci_ingredients);
create index user_cabinet_items_inci_gin_idx on public.user_cabinet_items using gin (inci_ingredients);

-- Feed sàn giao dịch
create index products_status_created_idx   on public.products (status, created_at desc);
create index products_category_status_idx  on public.products (category_slug, status, price);
create index products_seller_idx           on public.products (seller_id, created_at desc);

-- Tủ đồ / blacklist
create index user_cabinet_items_user_idx on public.user_cabinet_items (user_id, created_at desc);

-- Giao dịch
create index offers_product_status_idx on public.offers (product_id, status);
create index offers_seller_idx         on public.offers (seller_id, created_at desc);
create index offers_buyer_idx          on public.offers (buyer_id, created_at desc);
create index orders_buyer_idx          on public.orders (buyer_id, created_at desc);
create index orders_seller_idx         on public.orders (seller_id, created_at desc);
create index orders_inspection_due_idx on public.orders (inspection_deadline_at) where status = 'inspection_24h';
create index wallet_tx_user_idx        on public.wallet_transactions (user_id, created_at desc);
create index wallet_tx_order_idx       on public.wallet_transactions (order_id);
create index disputes_status_idx       on public.disputes (status, created_at);
create index reviews_seller_idx        on public.reviews (seller_id, created_at desc);

-- Wishlist / thông báo / chat
create index watchlists_active_idx     on public.watchlists (is_active) where is_active;
create index watchlists_user_idx       on public.watchlists (user_id);
create index notifications_user_idx    on public.notifications (user_id, is_read, created_at desc);
create index messages_product_idx      on public.messages (product_id, created_at);
create index messages_participants_idx on public.messages (sender_id, receiver_id, created_at);
create index messages_receiver_idx     on public.messages (receiver_id, created_at desc);
