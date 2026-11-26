-- =====================================================================================
-- ReSkin Marketplace — Migration 002: Ví Escrow (RPC nguyên tử) & Triggers nghiệp vụ
-- -------------------------------------------------------------------------------------
-- Nguyên tắc:
--   * Mọi thao tác ví/đơn chạy trong RPC SECURITY DEFINER + khóa dòng FOR UPDATE.
--   * Thứ tự khóa cố định để tránh deadlock: orders -> products -> offers -> profiles (theo id tăng dần).
--   * Mọi biến động số dư ghi vào sổ cái wallet_transactions qua private.post_ledger().
--   * Lỗi nghiệp vụ: errcode P0001, message tiếng Việt, hint = 'RESKIN_<MÃ_LỖI>' (UI map theo hint).
-- Biểu phí (đồng bộ với src/lib/domain/escrow.ts ở Giai đoạn 2):
--   * Phí sàn (trừ vào tiền người bán khi giải ngân): <100k: 3.000đ | 100k–300k: 5.000đ | >300k: 3% tối đa 15.000đ
--   * Phí ship (người mua trả, nằm trong tiền khóa): delivery 16.000đ | qr_handshake 0đ
--   * escrow_total (người mua khóa) = item_price + shipping_fee - discount_amount
--   * Người bán nhận khi giải ngân = item_price - platform_fee (voucher do sàn tài trợ)
-- =====================================================================================

-- =====================================================================================
-- A. HÀM NỘI BỘ (schema private)
-- =====================================================================================

-- Vai trò JWT của request hiện tại (anon | authenticated | service_role | null khi kết nối DB trực tiếp)
create or replace function private.jwt_role()
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'
  );
$$;

-- Ngữ cảnh tin cậy: service_role (Server Action admin) hoặc kết nối DB trực tiếp (seed, SQL editor, cron)
create or replace function private.is_trusted()
returns boolean
language sql
stable
set search_path = ''
as $$
  select private.jwt_role() = 'service_role'
      or (private.jwt_role() is null and auth.uid() is null);
$$;

-- Người dùng hiện tại là trọng tài/admin?
create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false);
$$;

create or replace function private.can_arbitrate()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_trusted() or private.is_admin();
$$;

-- Ném lỗi nghiệp vụ chuẩn hóa
create or replace function private.fail(p_code text, p_message text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception using message = p_message, errcode = 'P0001', hint = 'RESKIN_' || p_code;
end;
$$;

-- Định dạng VNĐ: 165000 -> '165.000đ'
create or replace function private.format_vnd(p_amount bigint)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_amount < 0 then '-' else '' end
      || replace(to_char(abs(p_amount), 'FM999,999,999,999,990'), ',', '.') || 'đ';
$$;

create or replace function private.volume_tier_label(p_tier text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_tier
    when 'unopened_100' then 'nguyên seal'
    when '90-95%'       then 'còn 90–95%'
    when '60-80%'       then 'còn 60–80%'
    when '30-50%'       then 'còn 30–50%'
    else p_tier
  end;
$$;

-- Biểu phí sàn vi mô (Tính năng 4.1)
create or replace function private.calc_platform_fee(p_item_price bigint)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select least(
    p_item_price,
    case
      when p_item_price < 100000  then 3000::bigint
      when p_item_price <= 300000 then 5000::bigint
      else least(15000::bigint, (p_item_price * 3 + 50) / 100)
    end
  );
$$;

-- Phí ship liên kết (Tính năng 4.2 / 3.3)
create or replace function private.calc_shipping_fee(p_delivery_method text)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select case p_delivery_method when 'delivery' then 16000::bigint else 0::bigint end;
$$;

-- Giá trả giá Smart Offer (làm tròn tới đồng)
create or replace function private.calc_offer_price(p_price bigint, p_discount_percent int)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select (p_price * (100 - p_discount_percent) + 50) / 100;
$$;

-- Sản phẩm còn đủ điều kiện niêm yết (chưa hết hạn, chưa quá PAO)?
create or replace function private.is_listable(p_expiry date, p_is_opened boolean, p_opened_at date, p_pao_months int)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_expiry > current_date
     and (not p_is_opened or (p_opened_at + make_interval(months => p_pao_months))::date > current_date);
$$;

-- Khớp từ khóa: mọi token của keyword đều xuất hiện trong haystack (không phân biệt hoa thường)
create or replace function private.keyword_matches(p_keyword text, p_haystack text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(btrim(p_keyword), '') <> ''
     and not exists (
       select 1
       from regexp_split_to_table(lower(btrim(p_keyword)), '\s+') as t(tok)
       where t.tok <> '' and strpos(lower(coalesce(p_haystack, '')), t.tok) = 0
     );
$$;

-- Tạo thông báo in-app
create or replace function private.notify(p_user_id uuid, p_type text, p_title text, p_body text, p_link text)
returns void
language sql
set search_path = ''
as $$
  insert into public.notifications (user_id, type, title, body, link_url)
  values (p_user_id, p_type, p_title, coalesce(p_body, ''), p_link);
$$;

-- Khóa 2 profile theo thứ tự id cố định (chống deadlock)
create or replace function private.lock_profiles(p_a uuid, p_b uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform 1 from public.profiles where id in (p_a, p_b) order by id for update;
end;
$$;

-- Ghi sổ cái + cập nhật số dư (caller PHẢI đã khóa dòng profile)
create or replace function private.post_ledger(
  p_user_id      uuid,
  p_order_id     uuid,
  p_tx_type      text,
  p_amount       bigint,
  p_escrow_delta bigint,
  p_description  text
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_balance bigint;
  v_held    bigint;
  v_tx_id   uuid;
begin
  if coalesce(p_amount, 0) = 0 and coalesce(p_escrow_delta, 0) = 0 then
    return null;
  end if;

  update public.profiles
     set wallet_balance      = wallet_balance + p_amount,
         escrow_held_balance = escrow_held_balance + p_escrow_delta
   where id = p_user_id
  returning wallet_balance, escrow_held_balance into v_balance, v_held;

  if not found then
    perform private.fail('PROFILE_NOT_FOUND', 'Không tìm thấy hồ sơ người dùng.');
  end if;

  insert into public.wallet_transactions
    (user_id, order_id, tx_type, amount, escrow_delta, balance_after, escrow_held_after, description)
  values
    (p_user_id, p_order_id, p_tx_type, p_amount, p_escrow_delta, v_balance, v_held, coalesce(p_description, ''))
  returning id into v_tx_id;

  return v_tx_id;
end;
$$;

-- Cấn trừ khoản phạt còn nợ khi ví có tiền (caller đã khóa profile)
create or replace function private.collect_outstanding_penalty(p_user_id uuid, p_order_id uuid)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_debt    bigint;
  v_balance bigint;
  v_take    bigint;
begin
  select outstanding_penalty, wallet_balance into v_debt, v_balance
    from public.profiles where id = p_user_id;
  if coalesce(v_debt, 0) = 0 or coalesce(v_balance, 0) = 0 then
    return 0;
  end if;
  v_take := least(v_debt, v_balance);
  perform private.post_ledger(p_user_id, p_order_id, 'penalty_deduction', -v_take, 0,
    'Cấn trừ khoản phạt còn nợ ' || private.format_vnd(v_take));
  update public.profiles set outstanding_penalty = outstanding_penalty - v_take where id = p_user_id;
  return v_take;
end;
$$;

-- Thu phạt: trừ tối đa số dư hiện có, phần thiếu ghi nợ outstanding_penalty (caller đã khóa profile)
create or replace function private.charge_penalty(
  p_user_id uuid, p_order_id uuid, p_tx_type text, p_amount bigint, p_description text
)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_balance bigint;
  v_take    bigint;
begin
  select wallet_balance into v_balance from public.profiles where id = p_user_id;
  v_take := least(p_amount, coalesce(v_balance, 0));
  if v_take > 0 then
    perform private.post_ledger(p_user_id, p_order_id, p_tx_type, -v_take, 0, p_description);
  end if;
  if p_amount - v_take > 0 then
    update public.profiles
       set outstanding_penalty = outstanding_penalty + (p_amount - v_take)
     where id = p_user_id;
  end if;
  return v_take;
end;
$$;

-- Tính giảm giá voucher; ném lỗi nếu không hợp lệ. Trả về 0 khi không dùng voucher.
create or replace function private.calc_voucher_discount(
  p_code            text,
  p_buyer_id        uuid,
  p_item_price      bigint,
  p_shipping_fee    bigint,
  p_delivery_method text
)
returns bigint
language plpgsql
stable
set search_path = ''
as $$
declare
  v_code   text := upper(btrim(coalesce(p_code, '')));
  v_banned timestamptz;
  v        public.vouchers;
  v_disc   bigint;
begin
  if v_code = '' then
    return 0;
  end if;

  select voucher_banned_until into v_banned from public.profiles where id = p_buyer_id;
  if v_banned is not null and v_banned > now() then
    perform private.fail('VOUCHER_BANNED',
      'Tài khoản đang bị khóa sử dụng voucher đến ' || to_char(v_banned at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM/YYYY') || ' do khiếu nại sai sự thật.');
  end if;

  select * into v from public.vouchers where code = v_code;
  if not found or not v.is_active then
    perform private.fail('VOUCHER_INVALID', 'Mã voucher ' || v_code || ' không tồn tại hoặc đã ngừng áp dụng.');
  end if;
  if v.expires_at <= now() then
    perform private.fail('VOUCHER_EXPIRED', 'Mã voucher ' || v_code || ' đã hết hạn.');
  end if;
  if p_item_price < v.min_order_amount then
    perform private.fail('VOUCHER_MIN_ORDER',
      'Mã ' || v_code || ' chỉ áp dụng cho đơn từ ' || private.format_vnd(v.min_order_amount) || '.');
  end if;
  if v.allowed_delivery_method is not null and v.allowed_delivery_method <> p_delivery_method then
    perform private.fail('VOUCHER_METHOD',
      'Mã ' || v_code || ' chỉ áp dụng cho hình thức '
      || case v.allowed_delivery_method when 'qr_handshake' then 'Bàn giao trực tiếp (QR Handshake)' else 'Giao hàng liên kết' end || '.');
  end if;

  v_disc := case v.discount_type
    when 'fixed'    then least(v.discount_value, p_item_price)
    when 'percent'  then least(p_item_price * v.discount_value / 100, coalesce(v.max_discount_amount, p_item_price))
    when 'freeship' then least(v.discount_value, p_shipping_fee)
  end;

  if v.discount_type = 'freeship' and p_shipping_fee = 0 then
    perform private.fail('VOUCHER_NO_SHIPPING', 'Đơn này không có phí vận chuyển nên không thể dùng mã freeship ' || v_code || '.');
  end if;

  return greatest(v_disc, 0);
end;
$$;

-- Tóm tắt đơn hàng (KHÔNG bao giờ chứa qr_handshake_token)
create or replace function private.order_summary(o public.orders)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'order_id',               o.id,
    'order_code',             o.order_code,
    'status',                 o.status,
    'product_id',             o.product_id,
    'buyer_id',               o.buyer_id,
    'seller_id',              o.seller_id,
    'offer_id',               o.offer_id,
    'delivery_method',        o.delivery_method,
    'item_price',             o.item_price,
    'shipping_fee',           o.shipping_fee,
    'platform_fee',           o.platform_fee,
    'voucher_code',           o.voucher_code,
    'discount_amount',        o.discount_amount,
    'escrow_total',           o.escrow_total,
    'meetup_location',        o.meetup_location,
    'meetup_time',            o.meetup_time,
    'inspection_deadline_at', o.inspection_deadline_at,
    'completed_at',           o.completed_at,
    'created_at',             o.created_at
  );
$$;

-- Thêm sản phẩm đã mua vào tủ đồ người mua (đếm ngược PAO)
create or replace function private.add_order_to_cabinet(o public.orders, p public.products)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id   uuid;
  v_slot text;
begin
  v_slot := case
    when p.category_slug = 'sunscreen' then 'AM'
    when exists (select 1 from unnest(p.inci_ingredients) i where lower(i) like '%retin%') then 'PM'
    else 'BOTH'
  end;

  insert into public.user_cabinet_items
    (user_id, source_order_id, product_name, brand, inci_ingredients, reaction_status, usage_slot, opened_at, pao_months)
  values
    (o.buyer_id, o.id, p.title, p.brand, p.inci_ingredients, 'safe', v_slot, p.opened_at, p.pao_months)
  returning id into v_id;

  return v_id;
end;
$$;

-- Lõi tạo đơn + khóa bảo chứng. Caller PHẢI đã khóa dòng product FOR UPDATE.
create or replace function private.create_escrow_order(
  p_product          public.products,
  p_buyer_id         uuid,
  p_item_price       bigint,
  p_offer_id         uuid,
  p_delivery_method  text,
  p_shipping_address text,
  p_meetup_location  text,
  p_meetup_time      timestamptz,
  p_voucher_code     text
)
returns public.orders
language plpgsql
set search_path = ''
as $$
declare
  v_buyer        public.profiles;
  v_seller       public.profiles;
  v_shipping     bigint;
  v_platform     bigint;
  v_discount     bigint;
  v_escrow       bigint;
  v_code         text;
  v_token        text;
  v_voucher      text := nullif(upper(btrim(coalesce(p_voucher_code, ''))), '');
  o              public.orders;
begin
  if p_delivery_method is null or p_delivery_method not in ('delivery', 'qr_handshake') then
    perform private.fail('INVALID_DELIVERY_METHOD', 'Hình thức nhận hàng không hợp lệ (delivery | qr_handshake).');
  end if;
  if p_delivery_method = 'delivery' and char_length(btrim(coalesce(p_shipping_address, ''))) < 5 then
    perform private.fail('ADDRESS_REQUIRED', 'Vui lòng nhập địa chỉ giao hàng.');
  end if;
  if p_delivery_method = 'qr_handshake' then
    if char_length(btrim(coalesce(p_meetup_location, ''))) < 2 then
      perform private.fail('MEETUP_REQUIRED', 'Vui lòng chọn điểm hẹn bàn giao trực tiếp.');
    end if;
    if p_meetup_time is null or p_meetup_time < now() - interval '5 minutes' then
      perform private.fail('MEETUP_TIME_INVALID', 'Thời gian hẹn phải ở tương lai.');
    end if;
  end if;

  if p_product.status <> 'available' then
    perform private.fail('PRODUCT_NOT_AVAILABLE', 'Sản phẩm đã có người chốt hoặc không còn được bán.');
  end if;
  if p_product.seller_id = p_buyer_id then
    perform private.fail('SELF_PURCHASE', 'Bạn không thể mua sản phẩm của chính mình.');
  end if;

  perform private.lock_profiles(p_buyer_id, p_product.seller_id);
  select * into v_buyer  from public.profiles where id = p_buyer_id;
  select * into v_seller from public.profiles where id = p_product.seller_id;

  if v_buyer.id is null then
    perform private.fail('PROFILE_NOT_FOUND', 'Không tìm thấy hồ sơ người mua.');
  end if;
  if v_buyer.is_banned then
    perform private.fail('BUYER_BANNED', 'Tài khoản của bạn đã bị khóa, không thể giao dịch.');
  end if;
  if v_seller.is_banned then
    perform private.fail('SELLER_BANNED', 'Người bán đã bị khóa tài khoản, giao dịch bị chặn.');
  end if;

  v_shipping := private.calc_shipping_fee(p_delivery_method);
  v_platform := private.calc_platform_fee(p_item_price);
  v_discount := private.calc_voucher_discount(v_voucher, p_buyer_id, p_item_price, v_shipping, p_delivery_method);
  v_escrow   := p_item_price + v_shipping - v_discount;

  if v_buyer.wallet_balance < v_escrow then
    perform private.fail('INSUFFICIENT_FUNDS',
      'Số dư ví không đủ: cần ' || private.format_vnd(v_escrow) || ', hiện có ' || private.format_vnd(v_buyer.wallet_balance) || '. Vui lòng nạp thêm.');
  end if;

  v_code  := '#RS' || lpad(nextval('public.order_code_seq')::text, 3, '0');
  v_token := case when p_delivery_method = 'qr_handshake'
                  then 'RSQR-' || upper(replace(gen_random_uuid()::text, '-', ''))
             end;

  begin
    insert into public.orders (
      order_code, product_id, buyer_id, seller_id, offer_id,
      item_price, shipping_fee, platform_fee, voucher_code, discount_amount, escrow_total,
      delivery_method, shipping_address, meetup_location, meetup_time, qr_handshake_token, status
    ) values (
      v_code, p_product.id, p_buyer_id, p_product.seller_id, p_offer_id,
      p_item_price, v_shipping, v_platform, case when v_discount > 0 then v_voucher end, v_discount, v_escrow,
      p_delivery_method,
      case when p_delivery_method = 'delivery' then btrim(p_shipping_address) end,
      case when p_delivery_method = 'qr_handshake' then btrim(p_meetup_location) end,
      case when p_delivery_method = 'qr_handshake' then p_meetup_time end,
      v_token,
      case when p_delivery_method = 'delivery' then 'escrow_locked' else 'meetup_scheduled' end
    )
    returning * into o;
  exception when unique_violation then
    perform private.fail('PRODUCT_ALREADY_LOCKED', 'Sản phẩm vừa được người khác chốt đơn trước bạn.');
  end;

  perform private.post_ledger(p_buyer_id, o.id, 'escrow_lock', -v_escrow, v_escrow,
    'Khóa bảo chứng đơn ' || v_code || ' — ' || p_product.title);

  update public.products set status = 'reserved' where id = p_product.id;
  update public.profiles set total_orders_count = total_orders_count + 1 where id = p_product.seller_id;

  -- Mua ngay (không qua offer): các offer đang chờ của sản phẩm hết hiệu lực
  -- (luồng accept_smart_offer_and_lock tự chuyển các offer còn lại sang 'rejected')
  if p_offer_id is null then
    update public.offers
       set status = 'expired'
     where product_id = p_product.id and status = 'pending';
  end if;

  perform private.notify(
    p_product.seller_id, 'order_escrow_locked',
    case when p_delivery_method = 'delivery'
         then '✅ Tiền đã được giữ — Hãy đóng gói!'
         else '📅 Đã hẹn bàn giao trực tiếp' end,
    case when p_delivery_method = 'delivery'
         then 'Đơn ' || v_code || ' (' || p_product.title || ') đã khóa bảo chứng ' || private.format_vnd(v_escrow) || '. Đóng gói và giao cho bưu tá nhé.'
         else 'Đơn ' || v_code || ' — hẹn tại ' || btrim(p_meetup_location) || ' lúc '
              || to_char(p_meetup_time at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM') || '. Quét QR của người mua để nhận tiền ngay.' end,
    '/orders/' || o.id
  );

  return o;
end;
$$;

-- Lõi giải ngân cho người bán. Caller PHẢI đã khóa dòng order FOR UPDATE.
create or replace function private.release_order(p_order_id uuid)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  o        public.orders;
  p        public.products;
  v_payout bigint;
  v_cab    uuid;
begin
  select * into o from public.orders where id = p_order_id;
  select * into p from public.products where id = o.product_id for update;
  perform private.lock_profiles(o.buyer_id, o.seller_id);

  -- Người mua: giải phóng tiền khóa (không đổi số dư khả dụng)
  perform private.post_ledger(o.buyer_id, o.id, 'escrow_release', 0, -o.escrow_total,
    'Giải ngân bảo chứng đơn ' || o.order_code || ' cho người bán');

  -- Người bán: nhận tiền hàng, trừ phí sàn
  perform private.post_ledger(o.seller_id, o.id, 'escrow_release', o.item_price, 0,
    'Nhận tiền hàng đơn ' || o.order_code || ' — ' || p.title);
  perform private.post_ledger(o.seller_id, o.id, 'platform_fee', -o.platform_fee, 0,
    'Phí sàn đơn ' || o.order_code);
  perform private.collect_outstanding_penalty(o.seller_id, o.id);
  v_payout := o.item_price - o.platform_fee;

  update public.products set status = 'sold' where id = o.product_id;

  update public.orders
     set status       = 'completed',
         completed_at = now(),
         delivered_at = coalesce(delivered_at, now())
   where id = o.id
  returning * into o;

  update public.profiles
     set completed_orders_count = completed_orders_count + 1
   where id = o.seller_id;

  v_cab := private.add_order_to_cabinet(o, p);

  perform private.notify(o.seller_id, 'order_completed', '💸 Đã giải ngân ' || private.format_vnd(v_payout),
    'Đơn ' || o.order_code || ' hoàn tất. Tiền hàng ' || private.format_vnd(o.item_price)
    || ' − phí sàn ' || private.format_vnd(o.platform_fee) || ' đã vào ví của bạn.',
    '/orders/' || o.id);
  perform private.notify(o.buyer_id, 'order_completed', '🎉 Đơn ' || o.order_code || ' đã hoàn tất',
    p.title || ' đã được thêm vào Tủ đồ cá nhân để theo dõi hạn PAO. Hãy để lại đánh giá cho người bán nhé!',
    '/orders/' || o.id);

  return private.order_summary(o)
      || jsonb_build_object('seller_payout', v_payout, 'cabinet_item_id', v_cab);
end;
$$;

-- Lõi hoàn tiền 100% tiền khóa cho người mua. Caller đã khóa order + profiles.
create or replace function private.refund_order(o public.orders, p_reason text)
returns bigint
language plpgsql
set search_path = ''
as $$
begin
  perform private.post_ledger(o.buyer_id, o.id, 'refund', o.escrow_total, -o.escrow_total,
    'Hoàn tiền bảo chứng đơn ' || o.order_code || ' — ' || p_reason);
  update public.orders set status = 'refunded', completed_at = now() where id = o.id;
  return o.escrow_total;
end;
$$;

-- =====================================================================================
-- B. RPC CÔNG KHAI (schema public)
-- =====================================================================================

-- -------------------------------------------------------------------------------------
-- B1. sim_topup_wallet — Nạp tiền giả lập (Simulation Sandbox: +500.000đ)
-- -------------------------------------------------------------------------------------
create or replace function public.sim_topup_wallet(p_user_id uuid, p_amount bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tx uuid;
  v    public.profiles;
begin
  if not private.can_arbitrate() and auth.uid() is distinct from p_user_id then
    perform private.fail('FORBIDDEN', 'Bạn chỉ có thể nạp tiền vào ví của chính mình.');
  end if;
  if p_amount is null or p_amount < 10000 or p_amount > 10000000 then
    perform private.fail('INVALID_AMOUNT', 'Số tiền nạp phải từ 10.000đ đến 10.000.000đ.');
  end if;

  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    perform private.fail('PROFILE_NOT_FOUND', 'Không tìm thấy hồ sơ người dùng.');
  end if;

  v_tx := private.post_ledger(p_user_id, null, 'topup', p_amount, 0,
    'Nạp tiền giả lập ' || private.format_vnd(p_amount));
  perform private.collect_outstanding_penalty(p_user_id, null);

  select * into v from public.profiles where id = p_user_id;
  return jsonb_build_object(
    'transaction_id',      v_tx,
    'amount',              p_amount,
    'wallet_balance',      v.wallet_balance,
    'escrow_held_balance', v.escrow_held_balance
  );
end;
$$;

-- -------------------------------------------------------------------------------------
-- B2. quote_escrow_order — Báo giá checkout (không ghi DB). Voucher lỗi -> trả voucher_error.
-- -------------------------------------------------------------------------------------
create or replace function public.quote_escrow_order(
  p_product_id      uuid,
  p_delivery_method text,
  p_voucher_code    text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  p          public.products;
  v_shipping bigint;
  v_platform bigint;
  v_discount bigint := 0;
  v_error    text;
  v_voucher  text := nullif(upper(btrim(coalesce(p_voucher_code, ''))), '');
begin
  if p_delivery_method is null or p_delivery_method not in ('delivery', 'qr_handshake') then
    perform private.fail('INVALID_DELIVERY_METHOD', 'Hình thức nhận hàng không hợp lệ (delivery | qr_handshake).');
  end if;
  select * into p from public.products where id = p_product_id;
  if not found or p.status = 'rejected_expired' then
    perform private.fail('PRODUCT_NOT_FOUND', 'Không tìm thấy sản phẩm.');
  end if;

  v_shipping := private.calc_shipping_fee(p_delivery_method);
  v_platform := private.calc_platform_fee(p.price);

  if v_voucher is not null then
    begin
      v_discount := private.calc_voucher_discount(v_voucher, auth.uid(), p.price, v_shipping, p_delivery_method);
    exception when others then
      v_error    := sqlerrm;
      v_discount := 0;
    end;
  end if;

  return jsonb_build_object(
    'product_id',      p.id,
    'delivery_method', p_delivery_method,
    'item_price',      p.price,
    'shipping_fee',    v_shipping,
    'platform_fee',    v_platform,
    'voucher_code',    case when v_discount > 0 then v_voucher end,
    'discount_amount', v_discount,
    'escrow_total',    p.price + v_shipping - v_discount,
    'seller_payout',   p.price - v_platform,
    'voucher_error',   v_error,
    'is_available',    p.status = 'available'
  );
end;
$$;

-- -------------------------------------------------------------------------------------
-- B3. lock_escrow_order — Người mua "Mua ngay": khóa tiền vào ví bảo chứng
-- -------------------------------------------------------------------------------------
create or replace function public.lock_escrow_order(
  p_product_id       uuid,
  p_buyer_id         uuid,
  p_delivery_method  text,
  p_shipping_address text default null,
  p_meetup_location  text default null,
  p_meetup_time      timestamptz default null,
  p_voucher_code     text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.products;
  o public.orders;
  v public.profiles;
begin
  if not private.is_trusted() and auth.uid() is distinct from p_buyer_id then
    perform private.fail('FORBIDDEN', 'Phiên đăng nhập không khớp người mua.');
  end if;

  select * into p from public.products where id = p_product_id for update;
  if not found then
    perform private.fail('PRODUCT_NOT_FOUND', 'Không tìm thấy sản phẩm.');
  end if;

  o := private.create_escrow_order(p, p_buyer_id, p.price, null, p_delivery_method,
         p_shipping_address, p_meetup_location, p_meetup_time, p_voucher_code);

  select * into v from public.profiles where id = p_buyer_id;
  return private.order_summary(o) || jsonb_build_object(
    'qr_handshake_token',        o.qr_handshake_token, -- chỉ trả cho người mua
    'buyer_wallet_balance',      v.wallet_balance,
    'buyer_escrow_held_balance', v.escrow_held_balance
  );
end;
$$;

-- -------------------------------------------------------------------------------------
-- B4. accept_smart_offer_and_lock — Người bán bấm "Đồng ý" trả giá -> tạo đơn + khóa ví
-- -------------------------------------------------------------------------------------
create or replace function public.accept_smart_offer_and_lock(
  p_offer_id         uuid,
  p_seller_id        uuid,
  p_delivery_method  text,
  p_shipping_address text default null,
  p_meetup_location  text default null,
  p_meetup_time      timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product_id uuid;
  p            public.products;
  f            public.offers;
  o            public.orders;
  v_rejected   int;
begin
  if not private.is_trusted() and auth.uid() is distinct from p_seller_id then
    perform private.fail('FORBIDDEN', 'Chỉ người bán mới có thể chấp nhận trả giá.');
  end if;

  -- Đọc không khóa để lấy product_id, rồi khóa theo thứ tự product -> offer (chống deadlock)
  select product_id into v_product_id from public.offers where id = p_offer_id;
  if v_product_id is null then
    perform private.fail('OFFER_NOT_FOUND', 'Không tìm thấy đề nghị trả giá.');
  end if;

  select * into p from public.products where id = v_product_id for update;
  select * into f from public.offers where id = p_offer_id for update;

  if f.seller_id <> p_seller_id or p.seller_id <> p_seller_id then
    perform private.fail('FORBIDDEN', 'Đề nghị này không thuộc sản phẩm của bạn.');
  end if;
  if f.status <> 'pending' then
    perform private.fail('OFFER_NOT_PENDING', 'Đề nghị trả giá đã được xử lý hoặc đã hết hiệu lực.');
  end if;
  if f.expires_at <= now() then
    update public.offers set status = 'expired' where id = f.id;
    perform private.fail('OFFER_EXPIRED', 'Đề nghị trả giá đã hết hạn 24 giờ.');
  end if;
  if f.offered_price <> private.calc_offer_price(p.price, f.discount_percent) then
    perform private.fail('OFFER_PRICE_STALE', 'Giá niêm yết đã thay đổi sau khi người mua trả giá. Vui lòng yêu cầu trả giá lại.');
  end if;

  o := private.create_escrow_order(p, f.buyer_id, f.offered_price, f.id, p_delivery_method,
         p_shipping_address, p_meetup_location, p_meetup_time, null);

  update public.offers set status = 'accepted' where id = f.id;

  -- Hủy các offer pending khác của sản phẩm (trigger offers_after_write báo cho từng người mua)
  with rejected as (
    update public.offers
       set status = 'rejected'
     where product_id = p.id and id <> f.id and status = 'pending'
    returning 1
  )
  select count(*)::int into v_rejected from rejected;

  perform private.notify(f.buyer_id, 'offer_accepted', '🤝 Người bán đã đồng ý giá ' || private.format_vnd(f.offered_price),
    'Đơn ' || o.order_code || ' đã được tạo và khóa bảo chứng ' || private.format_vnd(o.escrow_total) || ' từ ví của bạn.',
    '/orders/' || o.id);

  return private.order_summary(o) || jsonb_build_object(
    'offer_id',             f.id,
    'discount_percent',     f.discount_percent,
    'rejected_offer_count', v_rejected
  );
end;
$$;

-- -------------------------------------------------------------------------------------
-- B5. confirm_qr_handshake — Quét QR bàn giao trực tiếp -> giải ngân tức thì (0đ ship)
-- -------------------------------------------------------------------------------------
create or replace function public.confirm_qr_handshake(p_order_id uuid, p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found then
    perform private.fail('ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng.');
  end if;
  if not private.is_trusted() and auth.uid() is distinct from o.seller_id and auth.uid() is distinct from o.buyer_id then
    perform private.fail('FORBIDDEN', 'Bạn không tham gia giao dịch này.');
  end if;
  if o.delivery_method <> 'qr_handshake' or o.status <> 'meetup_scheduled' then
    perform private.fail('INVALID_STATUS', 'Đơn không ở trạng thái chờ bàn giao trực tiếp.');
  end if;
  if p_token is null or btrim(p_token) <> o.qr_handshake_token then
    perform private.fail('QR_INVALID', 'Mã QR Handshake không hợp lệ. Hãy quét đúng mã trên điện thoại người mua.');
  end if;

  return private.release_order(o.id) || jsonb_build_object('handshake_confirmed_at', now());
end;
$$;

-- -------------------------------------------------------------------------------------
-- B6. release_escrow_funds — Người mua "Hài lòng — Giải ngân ngay" hoặc hết 24h thẩm định
-- -------------------------------------------------------------------------------------
create or replace function public.release_escrow_funds(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o         public.orders;
  v_uid     uuid := auth.uid();
  v_allowed boolean;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found then
    perform private.fail('ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng.');
  end if;

  if o.status = 'completed' then
    perform private.fail('ALREADY_RELEASED', 'Đơn hàng đã được giải ngân trước đó.');
  elsif o.status = 'disputed' then
    perform private.fail('ORDER_DISPUTED', 'Đơn đang trong quá trình khiếu nại, chờ trọng tài phán quyết.');
  elsif o.status not in ('shipping', 'inspection_24h') then
    perform private.fail('INVALID_STATUS', 'Đơn chưa đến bước nhận hàng nên chưa thể giải ngân.');
  end if;

  v_allowed :=
       private.can_arbitrate()
    or v_uid = o.buyer_id -- người mua xác nhận đã nhận
    or (o.status = 'inspection_24h' and o.inspection_deadline_at <= now()
        and v_uid in (o.buyer_id, o.seller_id)); -- hết 24h không khiếu nại

  if not v_allowed then
    perform private.fail('FORBIDDEN',
      'Chỉ người mua được xác nhận giải ngân trong cửa sổ thẩm định 24h. Người bán sẽ tự động nhận tiền khi hết hạn.');
  end if;

  return private.release_order(o.id);
end;
$$;

-- -------------------------------------------------------------------------------------
-- B7. resolve_dispute_or_penalty — Trọng tài & chế tài (Phân hệ 5.2)
--   'approve_fake_or_expired' : hoàn 100% người mua, khóa vĩnh viễn người bán (trust 0)
--   'approve_volume_deficit'  : hoàn 100% người mua, người bán chịu 32.000đ ship 2 chiều, -20 trust
--   'buyer_no_show'           : trích 32.000đ tiền khóa đền bù người bán, hoàn phần còn lại, +1 strike
--   'reject_false_dispute'    : bác khiếu nại, giải ngân người bán, khóa voucher người mua 30 ngày
--   'approve_shipping_damage' : (bổ sung cho lý do vỡ/rò rỉ) hoàn 100% người mua, không phạt người bán
-- -------------------------------------------------------------------------------------
create or replace function public.resolve_dispute_or_penalty(
  p_order_id   uuid,
  p_action     text,
  p_admin_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o                public.orders;
  p                public.products;
  d                public.disputes;
  v_uid            uuid := auth.uid();
  v_is_arbiter     boolean := private.can_arbitrate();
  v_buyer_refund   bigint := 0;
  v_buyer_penalty  bigint := 0;
  v_seller_payout  bigint := 0;
  v_seller_penalty bigint := 0;
  v_dispute_status text;
  v_release        jsonb;
  v_note           text := nullif(btrim(coalesce(p_admin_note, '')), '');
begin
  if p_action is null or p_action not in
     ('approve_fake_or_expired', 'approve_volume_deficit', 'buyer_no_show', 'reject_false_dispute', 'approve_shipping_damage') then
    perform private.fail('INVALID_ACTION', 'Phán quyết không hợp lệ.');
  end if;

  select * into o from public.orders where id = p_order_id for update;
  if not found then
    perform private.fail('ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng.');
  end if;
  select * into p from public.products where id = o.product_id for update;
  select * into d from public.disputes where order_id = o.id for update;

  -- Phân quyền: trọng tài xử lý mọi nhánh; người bán chỉ được báo "bom hàng / bùng hẹn"
  if not v_is_arbiter then
    if p_action <> 'buyer_no_show' or v_uid is distinct from o.seller_id then
      perform private.fail('FORBIDDEN', 'Chỉ trọng tài ReSkin mới có quyền thực hiện phán quyết này.');
    end if;
    if not (o.status = 'shipping'
            or (o.status = 'meetup_scheduled' and o.meetup_time < now())) then
      perform private.fail('NO_SHOW_TOO_EARLY',
        'Chỉ báo bùng hẹn sau giờ hẹn (QR Handshake) hoặc khi đơn đang giao mà người mua không nhận.');
    end if;
  end if;

  perform private.lock_profiles(o.buyer_id, o.seller_id);

  if p_action = 'buyer_no_show' then
    if o.status not in ('escrow_locked', 'shipping', 'meetup_scheduled') then
      perform private.fail('INVALID_STATUS', 'Chỉ áp dụng cho đơn chưa bàn giao (đang khóa ví / đang giao / đã hẹn gặp).');
    end if;
  else
    if o.status <> 'disputed' or d.id is null or d.status <> 'open' then
      perform private.fail('NO_OPEN_DISPUTE', 'Đơn không có khiếu nại đang chờ xử lý.');
    end if;
  end if;

  case p_action
    -- (a) Hàng giả / tráo ruột / hết PAO
    when 'approve_fake_or_expired' then
      v_buyer_refund := private.refund_order(o, 'trọng tài xác nhận hàng giả / hết PAO');
      update public.profiles set is_banned = true, trust_score = 0 where id = o.seller_id;
      update public.products set status = 'rejected_expired'
       where seller_id = o.seller_id and (id = p.id or status = 'available');
      update public.offers set status = 'expired' where seller_id = o.seller_id and status = 'pending';
      v_dispute_status := 'approved_refund';
      perform private.notify(o.seller_id, 'penalty', '⛔ Tài khoản bị khóa vĩnh viễn',
        'Đơn ' || o.order_code || ': trọng tài xác nhận bán hàng giả / tráo ruột / hết PAO. Mọi bài đăng đã bị gỡ.', '/orders/' || o.id);

    -- (b) Khai khống dung tích >30%
    when 'approve_volume_deficit' then
      v_buyer_refund := private.refund_order(o, 'dung tích thực tế hụt >30% so với ảnh soi flash');
      v_seller_penalty := 32000;
      perform private.charge_penalty(o.seller_id, o.id, 'shipping_fee', 32000,
        'Chịu phí ship 2 chiều 32.000đ — khai khống dung tích đơn ' || o.order_code);
      update public.profiles set trust_score = greatest(trust_score - 20, 0) where id = o.seller_id;
      update public.products set status = 'rejected_expired' where id = p.id;
      v_dispute_status := 'seller_misrep_penalty';
      perform private.notify(o.seller_id, 'penalty', '⚠️ Bị phạt do khai khống dung tích',
        'Đơn ' || o.order_code || ': hoàn tiền người mua, bạn chịu 32.000đ phí ship 2 chiều và bị trừ 20 điểm tín nhiệm.', '/orders/' || o.id);

    -- (c) Người mua bom hàng / bùng hẹn
    when 'buyer_no_show' then
      v_buyer_refund  := private.refund_order(o, 'đơn bị hủy do người mua không nhận hàng');
      v_buyer_penalty := least(32000::bigint, o.escrow_total);
      if v_buyer_penalty > 0 then
        perform private.post_ledger(o.buyer_id, o.id, 'penalty_deduction', -v_buyer_penalty, 0,
          'Phạt bom hàng / bùng hẹn đơn ' || o.order_code);
        perform private.post_ledger(o.seller_id, o.id, 'penalty_compensation', v_buyer_penalty, 0,
          'Đền bù do người mua bom hàng / bùng hẹn đơn ' || o.order_code);
        perform private.collect_outstanding_penalty(o.seller_id, o.id);
      end if;
      v_buyer_refund := v_buyer_refund - v_buyer_penalty;
      v_seller_payout := v_buyer_penalty;
      update public.profiles set no_show_strikes = no_show_strikes + 1 where id = o.buyer_id;
      update public.products
         set status = case when private.is_listable(p.expiry_date, p.is_opened, p.opened_at, p.pao_months)
                           then 'available' else 'rejected_expired' end
       where id = p.id;
      if d.id is not null and d.status = 'open' then
        v_dispute_status := 'rejected_release';
      end if;
      perform private.notify(o.buyer_id, 'penalty', '⚠️ Bị phạt 32.000đ do bom hàng / bùng hẹn',
        'Đơn ' || o.order_code || ' đã hủy. ' || private.format_vnd(v_buyer_penalty) || ' được trích đền bù người bán, phần còn lại đã hoàn về ví.', '/orders/' || o.id);
      perform private.notify(o.seller_id, 'penalty', '💰 Nhận đền bù ' || private.format_vnd(v_buyer_penalty),
        'Đơn ' || o.order_code || ' bị người mua bom hàng. Sản phẩm đã mở bán lại.', '/orders/' || o.id);

    -- (d) Khiếu nại gian dối
    when 'reject_false_dispute' then
      update public.disputes set status = 'rejected_release', admin_note = v_note, resolved_at = now() where id = d.id;
      v_release := private.release_order(o.id);
      v_seller_payout := (v_release ->> 'seller_payout')::bigint;
      update public.profiles
         set voucher_banned_until = greatest(coalesce(voucher_banned_until, now()), now()) + interval '30 days'
       where id = o.buyer_id;
      v_dispute_status := 'rejected_release';
      perform private.notify(o.buyer_id, 'dispute_resolved', 'Khiếu nại bị bác',
        'Đơn ' || o.order_code || ': khiếu nại không đúng sự thật. Tiền đã giải ngân cho người bán và tài khoản bị khóa voucher 30 ngày.', '/orders/' || o.id);

    -- (e) Vỡ / rò rỉ do vận chuyển
    when 'approve_shipping_damage' then
      v_buyer_refund := private.refund_order(o, 'hàng vỡ / rò rỉ do vận chuyển');
      update public.products set status = 'rejected_expired' where id = p.id;
      v_dispute_status := 'approved_refund';
      perform private.notify(o.seller_id, 'dispute_resolved', 'Đơn ' || o.order_code || ' được hoàn tiền do lỗi vận chuyển',
        'Hàng vỡ / rò rỉ trong quá trình vận chuyển. Người bán không bị trừ điểm tín nhiệm.', '/orders/' || o.id);
  end case;

  if d.id is not null and v_dispute_status is not null and p_action <> 'reject_false_dispute' then
    update public.disputes
       set status = v_dispute_status, admin_note = v_note, resolved_at = now()
     where id = d.id;
  end if;

  if p_action in ('approve_fake_or_expired', 'approve_volume_deficit', 'approve_shipping_damage') then
    perform private.notify(o.buyer_id, 'order_refunded', '↩️ Đã hoàn ' || private.format_vnd(v_buyer_refund),
      'Khiếu nại đơn ' || o.order_code || ' được chấp thuận. Tiền bảo chứng đã hoàn 100% về ví của bạn.', '/orders/' || o.id);
  end if;

  select * into o from public.orders where id = o.id;
  return private.order_summary(o) || jsonb_build_object(
    'action',         p_action,
    'dispute_status', v_dispute_status,
    'buyer_refund',   v_buyer_refund,
    'buyer_penalty',  v_buyer_penalty,
    'seller_payout',  v_seller_payout,
    'seller_penalty', v_seller_penalty
  );
end;
$$;

-- -------------------------------------------------------------------------------------
-- B8. Chuyển trạng thái vận chuyển & mở khiếu nại (phục vụ Giai đoạn 5–6)
-- -------------------------------------------------------------------------------------

-- Người bán đóng gói & giao bưu tá: escrow_locked -> shipping (cập nhật thời gian đóng hàng TB)
create or replace function public.mark_order_shipped(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found then
    perform private.fail('ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng.');
  end if;
  if not private.can_arbitrate() and auth.uid() is distinct from o.seller_id then
    perform private.fail('FORBIDDEN', 'Chỉ người bán mới cập nhật được trạng thái đóng gói.');
  end if;
  if o.delivery_method <> 'delivery' or o.status <> 'escrow_locked' then
    perform private.fail('INVALID_STATUS', 'Đơn không ở trạng thái chờ đóng gói.');
  end if;

  update public.orders set status = 'shipping', packed_at = now() where id = o.id returning * into o;

  update public.profiles
     set avg_packing_minutes = (
       select round(avg(extract(epoch from (x.packed_at - x.created_at)) / 60))::int
         from public.orders x
        where x.seller_id = o.seller_id and x.packed_at is not null
     )
   where id = o.seller_id;

  perform private.notify(o.buyer_id, 'order_shipping', '🚚 Đơn ' || o.order_code || ' đang được giao',
    'Người bán đã đóng gói và giao cho đơn vị vận chuyển.', '/orders/' || o.id);
  return private.order_summary(o);
end;
$$;

-- Giao thành công: shipping -> inspection_24h (mở cửa sổ thẩm định 24 giờ)
create or replace function public.mark_order_delivered(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found then
    perform private.fail('ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng.');
  end if;
  -- Môi trường mô phỏng: 2 bên giao dịch được bấm "Chuyển trạng thái ship" (thay webhook hãng vận chuyển)
  if not private.can_arbitrate() and auth.uid() is distinct from o.seller_id and auth.uid() is distinct from o.buyer_id then
    perform private.fail('FORBIDDEN', 'Bạn không tham gia giao dịch này.');
  end if;
  if o.status <> 'shipping' then
    perform private.fail('INVALID_STATUS', 'Đơn không ở trạng thái đang giao.');
  end if;

  update public.orders
     set status = 'inspection_24h',
         delivered_at = now(),
         inspection_deadline_at = now() + interval '24 hours'
   where id = o.id
  returning * into o;

  perform private.notify(o.buyer_id, 'order_delivered', '📦 Đã giao — bắt đầu thẩm định 24 giờ',
    'Kiểm tra batch code, mùi, kết cấu và soi đèn flash. Hết 24h không khiếu nại, tiền sẽ tự động giải ngân.', '/orders/' || o.id);
  return private.order_summary(o);
end;
$$;

-- Người mua mở khiếu nại trong cửa sổ 24h (chỉ 3 lý do khách quan)
create or replace function public.open_dispute(
  p_order_id      uuid,
  p_reason_code   text,
  p_evidence_urls text[],
  p_description   text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
  v_dispute_id uuid;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found then
    perform private.fail('ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng.');
  end if;
  if not private.is_trusted() and auth.uid() is distinct from o.buyer_id then
    perform private.fail('FORBIDDEN', 'Chỉ người mua mới có thể gửi khiếu nại.');
  end if;
  if o.status <> 'inspection_24h' then
    perform private.fail('INVALID_STATUS', 'Chỉ khiếu nại được trong cửa sổ thẩm định 24 giờ sau khi nhận hàng.');
  end if;
  if o.inspection_deadline_at <= now() then
    perform private.fail('INSPECTION_EXPIRED', 'Đã quá 24 giờ thẩm định, không thể gửi khiếu nại.');
  end if;
  if p_reason_code is null or p_reason_code not in ('broken_leaking', 'fake_batch_mismatch', 'volume_deficit_30') then
    perform private.fail('INVALID_REASON',
      'ReSkin chỉ thụ lý: hàng vỡ/rò rỉ, batch code không khớp (hàng giả), dung tích hụt >30%. Lý do cảm tính (mùi, màu, đổi ý) không được chấp nhận.');
  end if;
  if p_evidence_urls is null or cardinality(p_evidence_urls) = 0 then
    perform private.fail('EVIDENCE_REQUIRED', 'Vui lòng tải lên ít nhất 1 ảnh/video bằng chứng.');
  end if;

  insert into public.disputes (order_id, reporter_id, reason_code, evidence_urls, description)
  values (o.id, o.buyer_id, p_reason_code, p_evidence_urls, nullif(btrim(coalesce(p_description, '')), ''))
  returning id into v_dispute_id;

  update public.orders set status = 'disputed' where id = o.id returning * into o;

  perform private.notify(o.seller_id, 'dispute_opened', '⚖️ Đơn ' || o.order_code || ' bị khiếu nại',
    'Tiền bảo chứng tiếp tục được giữ cho đến khi trọng tài ReSkin phán quyết.', '/orders/' || o.id);

  return private.order_summary(o) || jsonb_build_object('dispute_id', v_dispute_id);
end;
$$;

-- Tự động giải ngân các đơn hết hạn thẩm định (cron / Simulation Sandbox)
create or replace function public.release_expired_inspections()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id    uuid;
  v_count int := 0;
begin
  for v_id in
    select id from public.orders
     where status = 'inspection_24h' and inspection_deadline_at <= now()
     order by inspection_deadline_at
     limit 100
     for update skip locked
  loop
    perform private.release_order(v_id);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- Simulation Sandbox: "Tua nhanh 24h" — kết thúc ngay cửa sổ thẩm định rồi giải ngân
create or replace function public.sim_expire_inspection_window(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found then
    perform private.fail('ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng.');
  end if;
  if not private.can_arbitrate() and auth.uid() is distinct from o.buyer_id then
    perform private.fail('FORBIDDEN', 'Chỉ người mua (hoặc trọng tài) được tua nhanh cửa sổ thẩm định.');
  end if;
  if o.status <> 'inspection_24h' then
    perform private.fail('INVALID_STATUS', 'Đơn không ở trong cửa sổ thẩm định 24 giờ.');
  end if;

  update public.orders set inspection_deadline_at = now() - interval '1 second' where id = o.id;
  return private.release_order(o.id);
end;
$$;

-- -------------------------------------------------------------------------------------
-- B9. Truy vấn tiện ích an toàn
-- -------------------------------------------------------------------------------------

-- Lấy mã QR Handshake (chỉ người mua của đơn)
create or replace function public.get_order_handshake_token(p_order_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  o public.orders;
begin
  select * into o from public.orders where id = p_order_id;
  if not found or (auth.uid() is distinct from o.buyer_id and not private.is_trusted()) then
    perform private.fail('FORBIDDEN', 'Chỉ người mua mới xem được mã QR Handshake.');
  end if;
  if o.status <> 'meetup_scheduled' then
    perform private.fail('INVALID_STATUS', 'Đơn không ở trạng thái chờ bàn giao trực tiếp.');
  end if;
  return o.qr_handshake_token;
end;
$$;

-- Reverse Wishlist: "Hiện có X người đang tìm sản phẩm này"
create or replace function public.get_watchlist_demand(p_title text, p_brand text default null)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select count(distinct w.user_id)::int
    from public.watchlists w
   where w.is_active
     and w.user_id is distinct from auth.uid()
     and private.keyword_matches(w.keyword, coalesce(p_brand, '') || ' ' || coalesce(p_title, ''))
     and (w.brand is null or p_brand is null or lower(w.brand) = lower(p_brand));
$$;

-- PAO Countdown: tạo cảnh báo "còn <=30 ngày" cho tủ đồ (p_as_of cho phép tua ngày khi demo)
create or replace function public.generate_pao_alerts(p_as_of date default current_date)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  if auth.uid() is null and not private.is_trusted() then
    perform private.fail('FORBIDDEN', 'Vui lòng đăng nhập.');
  end if;

  with due as (
    select c.id, c.user_id, c.product_name,
           ((c.opened_at + make_interval(months => c.pao_months))::date - coalesce(p_as_of, current_date)) as days_left
      from public.user_cabinet_items c
     where c.opened_at is not null
       and (private.is_trusted() or c.user_id = auth.uid())
  ), ins as (
    insert into public.notifications (user_id, type, title, body, link_url)
    select d.user_id, 'pao_warning',
           case when d.days_left < 0 then '⛔ ' || d.product_name || ' đã quá hạn PAO'
                else '⚠️ ' || d.product_name || ' của bạn còn ' || d.days_left || ' ngày PAO' end,
           case when d.days_left < 0 then 'Ngừng sử dụng để tránh nhiễm khuẩn, kích ứng da.'
                else 'Hãy ưu tiên dùng hết trước khi sản phẩm quá hạn sau mở nắp.' end,
           '/cabinet#item-' || d.id
      from due d
     where d.days_left <= 30
       and not exists (
         select 1 from public.notifications n
          where n.user_id = d.user_id and n.type = 'pao_warning'
            and n.link_url = '/cabinet#item-' || d.id and n.is_read = false
       )
    returning 1
  )
  select count(*)::int into v_count from ins;
  return v_count;
end;
$$;

-- =====================================================================================
-- C. TRIGGERS NGHIỆP VỤ
-- =====================================================================================

-- Lưu ý: các trigger "guard" dưới đây là SECURITY INVOKER để phân biệt ngữ cảnh:
--   * current_user IN ('anon','authenticated')  -> thao tác trực tiếp từ client qua API => áp ràng buộc
--   * current_user khác (owner chạy bên trong RPC SECURITY DEFINER, service_role, seed) => tin cậy

-- C1. products: tự cấp/thu Tích Xanh & khóa cột hệ thống khi người dùng thường thao tác
create or replace function private.products_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated') or private.can_arbitrate() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.status := 'available';
    new.is_verified := (new.invoice_url is not null and new.batch_code_url is not null);
    if exists (select 1 from public.profiles where id = new.seller_id and is_banned) then
      perform private.fail('SELLER_BANNED', 'Tài khoản đã bị khóa, không thể đăng bán.');
    end if;
  else
    new.seller_id := old.seller_id;
    new.status := old.status;
    if new.invoice_url is distinct from old.invoice_url or new.batch_code_url is distinct from old.batch_code_url then
      new.is_verified := (new.invoice_url is not null and new.batch_code_url is not null);
    else
      new.is_verified := old.is_verified;
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_products_before_write
  before insert or update on public.products
  for each row execute function private.products_before_write();

-- C2. Reverse Wishlist: bài đăng mới khớp watchlist -> bắn notifications
create or replace function private.notify_watchlist_matches()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status <> 'available' then
    return null;
  end if;

  insert into public.notifications (user_id, type, title, body, link_url)
  select distinct on (w.user_id)
         w.user_id,
         'watchlist_match',
         '🔔 Có hàng bạn đang săn!',
         'Có người vừa đăng ' || new.title || ' ' || private.volume_tier_label(new.volume_tier)
           || ' giá ' || private.format_vnd(new.price) || ' tại ' || new.meetup_area || '!',
         '/products/' || new.id
    from public.watchlists w
   where w.is_active
     and w.user_id <> new.seller_id
     and private.keyword_matches(w.keyword, new.brand || ' ' || new.title)
     and (w.brand is null or lower(btrim(w.brand)) = lower(btrim(new.brand)))
     and (w.max_price is null or new.price <= w.max_price)
     and (w.min_volume_tier is null
          or private.volume_tier_rank(new.volume_tier) >= private.volume_tier_rank(w.min_volume_tier))
   order by w.user_id, w.created_at;

  return null;
end;
$$;

create trigger trg_products_watchlist_match
  after insert on public.products
  for each row execute function private.notify_watchlist_matches();

-- C3. offers: chuẩn hóa giá trả (chống sửa giá phía client), kiểm tra điều kiện, báo người bán
create or replace function private.offers_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  p public.products;
begin
  if current_user not in ('anon', 'authenticated') then
    return new; -- ngữ cảnh tin cậy (RPC SECURITY DEFINER / seed / service_role)
  end if;

  if tg_op = 'INSERT' then
    select * into p from public.products where id = new.product_id;
    if not found or p.status <> 'available' then
      perform private.fail('PRODUCT_NOT_AVAILABLE', 'Sản phẩm không còn mở bán để trả giá.');
    end if;
    if new.buyer_id = p.seller_id then
      perform private.fail('SELF_OFFER', 'Bạn không thể trả giá sản phẩm của chính mình.');
    end if;
    if exists (select 1 from public.profiles where id = new.buyer_id and is_banned) then
      perform private.fail('BUYER_BANNED', 'Tài khoản đã bị khóa, không thể trả giá.');
    end if;
    if new.discount_percent not in (10, 15, 20) then
      perform private.fail('OFFER_LIMIT', 'Chỉ được trả giá -10%, -15% hoặc -20% (khóa trả giá vượt -20%).');
    end if;
    new.seller_id     := p.seller_id;
    new.offered_price := private.calc_offer_price(p.price, new.discount_percent);
    new.status        := 'pending';
    new.expires_at    := now() + interval '24 hours';
    new.created_at    := now();
    return new;
  end if;

  -- UPDATE: chỉ đổi trạng thái từ pending; giữ nguyên các cột còn lại
  if not private.can_arbitrate() then
    if old.status <> 'pending' then
      perform private.fail('OFFER_NOT_PENDING', 'Đề nghị trả giá đã được xử lý.');
    end if;
    if new.status = 'accepted' then
      perform private.fail('USE_RPC', 'Hãy dùng chức năng "Đồng ý" để chấp nhận trả giá và khóa ví bảo chứng.');
    end if;
    new.product_id := old.product_id; new.buyer_id := old.buyer_id; new.seller_id := old.seller_id;
    new.discount_percent := old.discount_percent; new.offered_price := old.offered_price;
    new.expires_at := old.expires_at; new.created_at := old.created_at;
  end if;
  return new;
end;
$$;

create trigger trg_offers_before_write
  before insert or update on public.offers
  for each row execute function private.offers_before_write();

create or replace function private.offers_after_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
begin
  select title into v_title from public.products where id = new.product_id;
  if tg_op = 'INSERT' then
    perform private.notify(new.seller_id, 'offer_received',
      '💬 Trả giá -' || new.discount_percent || '%: ' || private.format_vnd(new.offered_price),
      'Có người muốn mua ' || coalesce(v_title, 'sản phẩm') || ' với giá ' || private.format_vnd(new.offered_price) || '. Bấm Đồng ý để tự động khóa đơn.',
      '/products/' || new.product_id || '?offer=' || new.id);
  elsif old.status = 'pending' and new.status in ('rejected', 'expired') then
    if exists (select 1 from public.products where id = new.product_id and status in ('reserved', 'sold')) then
      perform private.notify(new.buyer_id, 'offer_rejected', 'Sản phẩm đã được chốt với người khác',
        coalesce(v_title, 'Sản phẩm') || ' vừa được chốt đơn. Đặt Watchlist để được báo khi có hàng tương tự!',
        '/products/' || new.product_id);
    elsif new.status = 'rejected' then
      perform private.notify(new.buyer_id, 'offer_rejected', 'Người bán chưa đồng ý mức giá',
        'Đề nghị ' || private.format_vnd(new.offered_price) || ' cho ' || coalesce(v_title, 'sản phẩm') || ' đã bị từ chối.',
        '/products/' || new.product_id);
    end if;
  end if;
  return null;
end;
$$;

create trigger trg_offers_after_write
  after insert or update of status on public.offers
  for each row execute function private.offers_after_write();

-- C4. messages: kiểm tra người tham gia + backstop che SĐT/link ngoài (Server Action là lớp lọc chính)
create or replace function private.mask_contact_info(p_content text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(
           regexp_replace(
             regexp_replace(p_content,
               '(https?://|www\.)[^[:space:]]+', '[link đã ẩn]', 'gi'),
             '(zalo|facebook|fb\.com|fb\.me|m\.me|messenger|t\.me|telegram|instagram|tiktok\.com)[^[:space:]]*', '[liên hệ ngoài đã ẩn]', 'gi'),
           '(\+?84|0)([[:space:].-]*[0-9]){8,10}', '[SĐT đã ẩn]', 'g');
$$;

create or replace function private.messages_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seller uuid;
  v_masked text;
begin
  select seller_id into v_seller from public.products where id = new.product_id;
  if v_seller is null then
    perform private.fail('PRODUCT_NOT_FOUND', 'Không tìm thấy sản phẩm của cuộc trò chuyện.');
  end if;
  if v_seller not in (new.sender_id, new.receiver_id) then
    perform private.fail('INVALID_PARTICIPANTS', 'Cuộc trò chuyện phải có người bán của sản phẩm.');
  end if;

  v_masked := private.mask_contact_info(new.content);
  if v_masked is distinct from new.content then
    new.content := v_masked;
    new.is_filtered := true;
  end if;
  new.created_at := now();
  return new;
end;
$$;

create trigger trg_messages_before_insert
  before insert on public.messages
  for each row execute function private.messages_before_insert();

-- =====================================================================================
-- D. VIEWS CÔNG KHAI & ĐỐI SOÁT
-- =====================================================================================

-- Hồ sơ tín nhiệm công khai (Tính năng 4.3) — chỉ cột an toàn, không lộ ví / Digital Skin ID
create or replace view public.public_profiles
with (security_invoker = false)
as
select
  p.id,
  p.full_name,
  p.avatar_url,
  p.campus_area,
  p.trust_score,
  p.completed_orders_count,
  p.total_orders_count,
  case when p.total_orders_count > 0
       then round(100.0 * p.completed_orders_count / p.total_orders_count, 1)
       else null end as completion_rate,
  p.avg_packing_minutes,
  p.is_banned,
  coalesce((
    select jsonb_agg(jsonb_build_object('tag', t.tag, 'count', t.cnt) order by t.cnt desc, t.tag)
      from (
        select tag, count(*)::int as cnt
          from public.reviews r, unnest(r.tags) as tag
         where r.seller_id = p.id
         group by tag
      ) t
  ), '[]'::jsonb) as review_tags,
  (select count(*)::int from public.reviews r where r.seller_id = p.id) as review_count,
  p.created_at
from public.profiles p;

comment on view public.public_profiles is 'Hồ sơ tín nhiệm công khai: số đơn, tỷ lệ hoàn tất, thời gian đóng hàng TB, tag đánh giá.';

-- Đối soát sổ cái: số dư lưu trữ phải khớp Σ sổ cái (Verification Gate Giai đoạn 1)
create or replace view private.wallet_reconciliation as
select
  p.id as user_id,
  p.full_name,
  p.wallet_balance,
  coalesce(sum(t.amount), 0)::bigint       as ledger_wallet_sum,
  p.escrow_held_balance,
  coalesce(sum(t.escrow_delta), 0)::bigint as ledger_escrow_sum,
  (select coalesce(sum(o.escrow_total), 0)::bigint
     from public.orders o
    where o.buyer_id = p.id
      and o.status in ('escrow_locked', 'shipping', 'meetup_scheduled', 'inspection_24h', 'disputed')) as active_orders_escrow,
  (p.wallet_balance = coalesce(sum(t.amount), 0)
   and p.escrow_held_balance = coalesce(sum(t.escrow_delta), 0)) as is_balanced
from public.profiles p
left join public.wallet_transactions t on t.user_id = p.id
group by p.id;

-- RPC đối soát cho trọng tài / service role
create or replace function public.admin_wallet_reconciliation()
returns table (
  user_id uuid, full_name text,
  wallet_balance bigint, ledger_wallet_sum bigint,
  escrow_held_balance bigint, ledger_escrow_sum bigint, active_orders_escrow bigint,
  is_balanced boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.can_arbitrate() then
    perform private.fail('FORBIDDEN', 'Chỉ trọng tài ReSkin được xem đối soát sổ cái.');
  end if;
  return query
    select r.user_id, r.full_name, r.wallet_balance, r.ledger_wallet_sum,
           r.escrow_held_balance, r.ledger_escrow_sum, r.active_orders_escrow,
           r.is_balanced and r.escrow_held_balance = r.active_orders_escrow
      from private.wallet_reconciliation r
     order by r.full_name;
end;
$$;

-- =====================================================================================
-- E. QUYỀN THỰC THI
-- =====================================================================================

-- Hàm nội bộ: không ai ngoài owner gọi trực tiếp (trừ helper dùng trong RLS policy)
revoke all on all functions in schema private from public, anon, authenticated;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;
-- Helper dùng trong RLS policy & trigger SECURITY INVOKER (chỉ đọc / thuần tính toán)
grant execute on function private.jwt_role()                    to anon, authenticated, service_role;
grant execute on function private.is_trusted()                  to anon, authenticated, service_role;
grant execute on function private.is_admin()                    to anon, authenticated, service_role;
grant execute on function private.can_arbitrate()               to anon, authenticated, service_role;
grant execute on function private.fail(text, text)              to anon, authenticated, service_role;
grant execute on function private.calc_offer_price(bigint, int) to anon, authenticated, service_role;

-- RPC công khai: chỉ người dùng đã đăng nhập (authenticated) & service_role
do $$
declare
  fn text;
begin
  foreach fn in array array[
    'public.sim_topup_wallet(uuid, bigint)',
    'public.quote_escrow_order(uuid, text, text)',
    'public.lock_escrow_order(uuid, uuid, text, text, text, timestamptz, text)',
    'public.accept_smart_offer_and_lock(uuid, uuid, text, text, text, timestamptz)',
    'public.confirm_qr_handshake(uuid, text)',
    'public.release_escrow_funds(uuid)',
    'public.resolve_dispute_or_penalty(uuid, text, text)',
    'public.mark_order_shipped(uuid)',
    'public.mark_order_delivered(uuid)',
    'public.open_dispute(uuid, text, text[], text)',
    'public.release_expired_inspections()',
    'public.sim_expire_inspection_window(uuid)',
    'public.get_order_handshake_token(uuid)',
    'public.get_watchlist_demand(text, text)',
    'public.generate_pao_alerts(date)',
    'public.admin_wallet_reconciliation()'
  ]
  loop
    execute format('revoke all on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated, service_role', fn);
  end loop;
end;
$$;

-- Khách (anon) được xem báo giá & nhu cầu watchlist để hiển thị trên trang công khai
grant execute on function public.quote_escrow_order(uuid, text, text) to anon;
grant execute on function public.get_watchlist_demand(text, text)     to anon;
