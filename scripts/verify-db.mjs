/**
 * ReSkin — Stage 1 Database Verification Harness (PGlite / PostgreSQL 16+)
 * Chạy toàn bộ 3 migrations + seed.sql rồi kiểm thử:
 *   1. Schema (13 bảng, GIN indexes, partial unique index)
 *   2. Toàn bộ 6+ hàm RPC Escrow (topup, lock, smart offer, QR handshake, release, 4 chế tài)
 *   3. Chống chốt trùng sản phẩm (unique index)
 *   4. Trigger Watchlist tự động bắn thông báo + Reverse Wishlist demand
 *   5. Chat anti-off-platform filter trigger
 *   6. RLS policies & column-level grants (không lộ qr_handshake_token)
 *   7. Đối soát sổ cái wallet_transactions khớp 100% với profiles
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const root = process.cwd();
const readSql = (rel) => readFileSync(resolve(root, rel), 'utf8');

const MINH_ANH = '11111111-1111-4111-8111-111111111111';
const KHANH_LINH = '22222222-2222-4222-8222-222222222222';
const THAO_VY = '33333333-3333-4333-8333-333333333333';
const ARBITER = '44444444-4444-4444-8444-444444444444';
const HAI_YEN = '55555555-5555-4555-8555-555555555555';

const PROD_ROUND_LAB = 'a0000001-0000-4000-8000-000000000001'; // 165k (Khánh Linh)
const PROD_BOJ = 'a0000001-0000-4000-8000-000000000002'; // 155k (Thảo Vy)
const PROD_THE_ORDINARY = 'a0000001-0000-4000-8000-000000000004'; // 120k (Khánh Linh)
const PROD_COSRX = 'a0000001-0000-4000-8000-000000000005'; // 185k (Thảo Vy)
const PROD_ROMAND = 'a0000001-0000-4000-8000-000000000007'; // 115k (Thảo Vy)
const PROD_CLIO = 'a0000001-0000-4000-8000-000000000011'; // 320k (Thảo Vy)

async function main() {
  const db = new PGlite();

  // Giả lập môi trường Supabase tối thiểu (roles, auth, storage, extensions)
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;

    create schema if not exists extensions;
    create schema if not exists auth;
    create schema if not exists storage;

    -- Shim nhẹ cho pgcrypto trong seed.sql
    create or replace function extensions.gen_salt(text) returns text language sql as $$ select 'bf' $$;
    create or replace function extensions.crypt(text, text) returns text language sql as $$ select md5($1 || $2) $$;

    create table auth.users (
      id uuid primary key,
      instance_id uuid,
      aud text,
      role text,
      email text,
      encrypted_password text,
      email_confirmed_at timestamptz,
      raw_app_meta_data jsonb,
      raw_user_meta_data jsonb,
      created_at timestamptz,
      updated_at timestamptz
    );

    create or replace function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$;

    create table storage.buckets (
      id text primary key,
      name text,
      public boolean,
      file_size_limit bigint,
      allowed_mime_types text[]
    );
    create table storage.objects (
      id uuid primary key default gen_random_uuid(),
      bucket_id text references storage.buckets(id),
      name text not null
    );
    alter table storage.objects enable row level security;

    create or replace function storage.foldername(name text) returns text[] language sql immutable as $$
      select string_to_array(regexp_replace(name, '/[^/]+$', ''), '/');
    $$;

    grant usage on schema public, auth, storage, extensions to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;
    grant execute on function storage.foldername(text) to anon, authenticated, service_role;
  `);

  // Chạy 3 migrations (bỏ qua dòng create extension pgcrypto nếu PGlite không có module ngoài)
  const m1 = readSql('supabase/migrations/001_reskin_schema.sql').replace(
    /create extension if not exists pgcrypto[^;]*;/i,
    '-- pgcrypto shimmed in PGlite harness'
  );
  await db.exec(m1);
  console.log('✓ Migration 001_reskin_schema.sql applied');

  await db.exec(readSql('supabase/migrations/002_escrow_rpc.sql'));
  console.log('✓ Migration 002_escrow_rpc.sql applied');

  await db.exec(readSql('supabase/migrations/003_rls_storage.sql'));
  console.log('✓ Migration 003_rls_storage.sql applied');

  await db.exec(readSql('supabase/seed.sql'));
  console.log('✓ Seed supabase/seed.sql applied');

  const checkBalanced = async (label) => {
    const { rows } = await db.query('select * from public.admin_wallet_reconciliation()');
    assert.ok(rows.length >= 5, 'Expected >= 5 profiles');
    for (const r of rows) {
      assert.equal(r.is_balanced, true, `[${label}] Unbalanced ledger for ${r.full_name}: ${JSON.stringify(r)}`);
    }
    console.log(`✓ Ledger reconciled 100% (${label})`);
  };

  // 1. Kiểm tra đủ 13 bảng + 2 storage buckets + 12 sản phẩm available
  const { rows: tables } = await db.query(
    `select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name`
  );
  assert.equal(tables.length, 13, `Expected 13 tables, got ${tables.length}`);

  const { rows: buckets } = await db.query(`select id, public from storage.buckets order by id`);
  assert.deepEqual(buckets, [
    { id: 'product-media', public: true },
    { id: 'verification-docs', public: false },
  ]);

  const { rows: availProds } = await db.query(`select count(*)::int as c from public.products where status = 'available'`);
  assert.equal(availProds[0].c, 50, 'Expected 50 available seeded products');
  await checkBalanced('after seed');

  // 2. Reverse Wishlist + Trigger bắn thông báo khi có sản phẩm mới khớp Watchlist
  const { rows: demand } = await db.query(
    `select public.get_watchlist_demand('Laneige Lip Sleeping Mask EX', 'Laneige') as c`
  );
  assert.equal(demand[0].c, 2, 'Expected 2 users watching Laneige Lip Sleeping Mask');

  const { rows: beforeNoti } = await db.query(
    `select count(*)::int as c from public.notifications where user_id = $1 and type = 'watchlist_match'`,
    [MINH_ANH]
  );
  await db.query(
    `insert into public.products (
       seller_id, title, brand, category_slug, product_category, undertone, inci_ingredients,
       price, original_price, total_capacity_ml, remaining_capacity_ml, volume_tier,
       is_opened, opened_at, expiry_date, pao_months, meetup_area
     ) values (
       $1, 'Anessa Perfect UV Sunscreen SPF 50+', 'Anessa', 'sunscreen', 'skincare_liquid', 'None',
       array['Water','Zinc Oxide'], 180000, 450000, 60, 48, '60-80%', true,
       (current_date - interval '1 month')::date, (current_date + interval '18 months')::date, 12, 'ĐH FTU'
     )`,
    [KHANH_LINH]
  );
  const { rows: afterNoti } = await db.query(
    `select count(*)::int as c from public.notifications where user_id = $1 and type = 'watchlist_match'`,
    [MINH_ANH]
  );
  assert.equal(afterNoti[0].c, beforeNoti[0].c + 1, 'Watchlist trigger must notify Minh Anh');
  console.log('✓ Reverse Wishlist demand & auto-notification trigger verified');

  // 3. Luồng QR Handshake + voucher FREESHIP12 + chống chốt trùng sản phẩm
  const { rows: qrLockRows } = await db.query(
    `select public.lock_escrow_order($1, $2, 'qr_handshake', null, 'Cổng chính FTU', now() + interval '2 hours', 'FREESHIP12') as res`,
    [PROD_ROUND_LAB, MINH_ANH]
  );
  const qrOrder = qrLockRows[0].res;
  assert.equal(qrOrder.order_code, '#RS024', 'First new order code should be #RS024');
  assert.equal(qrOrder.shipping_fee, 0);
  assert.equal(qrOrder.platform_fee, 5000);
  assert.equal(qrOrder.discount_amount, 12000);
  assert.equal(qrOrder.escrow_total, 153000); // 165k + 0 - 12k
  assert.ok(qrOrder.qr_handshake_token?.startsWith('RSQR-'));

  // Người mua khác cố chốt trùng sản phẩm -> phải bị chặn
  await assert.rejects(
    db.query(
      `select public.lock_escrow_order($1, $2, 'qr_handshake', null, 'Cổng FTU', now() + interval '3 hours', null)`,
      [PROD_ROUND_LAB, HAI_YEN]
    ),
    /đã có người chốt|không còn được bán/i
  );

  // Quét QR Handshake -> giải ngân ngay (165k - 5k = 160k) + thêm vào tủ đồ Minh Anh
  const { rows: qrDoneRows } = await db.query(
    `select public.confirm_qr_handshake($1, $2) as res`,
    [qrOrder.order_id, qrOrder.qr_handshake_token]
  );
  assert.equal(qrDoneRows[0].res.status, 'completed');
  assert.equal(qrDoneRows[0].res.seller_payout, 160000);
  assert.ok(qrDoneRows[0].res.cabinet_item_id);
  console.log('✓ QR Handshake + FREESHIP12 + double-buy lock + instant payout verified');

  // 4. Luồng Smart Offer (-15%) -> khóa ví -> Ship -> Delivered -> Tua nhanh 24h giải ngân
  await db.query(`select public.sim_topup_wallet($1, 500000)`, [MINH_ANH]);
  const { rows: offerRows } = await db.query(
    `insert into public.offers (product_id, buyer_id, seller_id, discount_percent, offered_price)
     values ($1, $2, $3, 15, 102000) returning id`,
    [PROD_THE_ORDINARY, MINH_ANH, KHANH_LINH]
  );
  const { rows: accRows } = await db.query(
    `select public.accept_smart_offer_and_lock($1, $2, 'delivery', '91 Chùa Láng, Đống Đa, Hà Nội', null, null) as res`,
    [offerRows[0].id, KHANH_LINH]
  );
  const offerOrder = accRows[0].res;
  assert.equal(offerOrder.item_price, 102000);
  assert.equal(offerOrder.shipping_fee, 16000);
  assert.equal(offerOrder.platform_fee, 5000);
  assert.equal(offerOrder.escrow_total, 118000);

  await db.query(`select public.mark_order_shipped($1)`, [offerOrder.order_id]);
  await db.query(`select public.mark_order_delivered($1)`, [offerOrder.order_id]);
  const { rows: relRows } = await db.query(`select public.sim_expire_inspection_window($1) as res`, [offerOrder.order_id]);
  assert.equal(relRows[0].res.status, 'completed');
  assert.equal(relRows[0].res.seller_payout, 97000);
  console.log('✓ Smart Offer (-15%) -> delivery -> 24h inspection -> auto release verified');

  // 5. Kiểm thử đủ 4 chế tài Trọng tài (Phân hệ 5.2)
  await db.query(`select public.sim_topup_wallet($1, 1000000)`, [MINH_ANH]);

  // 5a. approve_volume_deficit (-32k ship 2 chiều + -20 trust_score người bán)
  const oVol = (
    await db.query(`select public.lock_escrow_order($1, $2, 'delivery', 'KTX ĐH FTU, Hà Nội', null, null, null) as res`, [
      PROD_BOJ,
      MINH_ANH,
    ])
  ).rows[0].res;
  await db.query(`select public.mark_order_shipped($1)`, [oVol.order_id]);
  await db.query(`select public.mark_order_delivered($1)`, [oVol.order_id]);
  await db.query(
    `select public.open_dispute($1, 'volume_deficit_30', array['disputes/ev1.webp'], 'Dung tích thực tế hụt 40%')`,
    [oVol.order_id]
  );
  const resVol = (
    await db.query(`select public.resolve_dispute_or_penalty($1, 'approve_volume_deficit', 'Xác nhận hụt >30%') as res`, [
      oVol.order_id,
    ])
  ).rows[0].res;
  assert.equal(resVol.buyer_refund, oVol.escrow_total);
  assert.equal(resVol.seller_penalty, 32000);

  // 5b. buyer_no_show (-32k đền bù người bán, +1 strike người mua, mở lại sản phẩm)
  const oNoShow = (
    await db.query(`select public.lock_escrow_order($1, $2, 'delivery', 'KTX ĐH FTU, Hà Nội', null, null, null) as res`, [
      PROD_COSRX,
      MINH_ANH,
    ])
  ).rows[0].res;
  const resNoShow = (
    await db.query(`select public.resolve_dispute_or_penalty($1, 'buyer_no_show', '3 lần không nghe máy') as res`, [
      oNoShow.order_id,
    ])
  ).rows[0].res;
  assert.equal(resNoShow.buyer_penalty, 32000);
  assert.equal(resNoShow.seller_payout, 32000);
  const prodAfterNoShow = (await db.query(`select status from public.products where id = $1`, [PROD_COSRX])).rows[0].status;
  assert.equal(prodAfterNoShow, 'available');

  // 5c. reject_false_dispute (giải ngân người bán + khóa voucher người mua 30 ngày)
  const oFalse = (
    await db.query(`select public.lock_escrow_order($1, $2, 'delivery', 'KTX ĐH FTU, Hà Nội', null, null, null) as res`, [
      PROD_ROMAND,
      MINH_ANH,
    ])
  ).rows[0].res;
  await db.query(`select public.mark_order_shipped($1)`, [oFalse.order_id]);
  await db.query(`select public.mark_order_delivered($1)`, [oFalse.order_id]);
  await db.query(
    `select public.open_dispute($1, 'broken_leaking', array['disputes/ev2.webp'], 'Khiếu nại giả')`,
    [oFalse.order_id]
  );
  const resFalse = (
    await db.query(`select public.resolve_dispute_or_penalty($1, 'reject_false_dispute', 'Bằng chứng không hợp lệ') as res`, [
      oFalse.order_id,
    ])
  ).rows[0].res;
  assert.equal(resFalse.status, 'completed');
  const buyerBan = (await db.query(`select voucher_banned_until > now() as banned from public.profiles where id = $1`, [MINH_ANH])).rows[0].banned;
  assert.equal(buyerBan, true, 'Buyer must be voucher-banned for 30 days');

  // 5d. approve_fake_or_expired (hoàn 100% + khóa vĩnh viễn người bán trust=0)
  const oFake = (
    await db.query(`select public.lock_escrow_order($1, $2, 'delivery', 'KTX ĐH FTU, Hà Nội', null, null, null) as res`, [
      PROD_CLIO,
      MINH_ANH,
    ])
  ).rows[0].res;
  assert.equal(oFake.platform_fee, 9600, 'Platform fee for 320k must be 3% = 9.600đ');
  await db.query(`select public.mark_order_shipped($1)`, [oFake.order_id]);
  await db.query(`select public.mark_order_delivered($1)`, [oFake.order_id]);
  await db.query(
    `select public.open_dispute($1, 'fake_batch_mismatch', array['disputes/ev3.webp'], 'Batch code đáy hộp không khớp bill')`,
    [oFake.order_id]
  );
  const resFake = (
    await db.query(`select public.resolve_dispute_or_penalty($1, 'approve_fake_or_expired', 'Xác nhận hàng giả') as res`, [
      oFake.order_id,
    ])
  ).rows[0].res;
  assert.equal(resFake.buyer_refund, oFake.escrow_total);
  const bannedSeller = (await db.query(`select is_banned, trust_score from public.profiles where id = $1`, [THAO_VY])).rows[0];
  assert.deepEqual(bannedSeller, { is_banned: true, trust_score: 0 });
  console.log('✓ All 4 arbitration penalties (5.2) + 3% platform fee verified');

  // 6. Kiểm tra RLS & column grant: authenticated KHÔNG thể đọc qr_handshake_token, sửa wallet_balance hay đọc ví người khác
  await db.exec(`
    set role authenticated;
    select set_config('request.jwt.claim.role', 'authenticated', false);
    select set_config('request.jwt.claim.sub', '${MINH_ANH}', false);
  `);
  await assert.rejects(
    db.query(`select qr_handshake_token from public.orders limit 1`),
    /permission denied/i
  );
  await assert.rejects(
    db.query(`update public.profiles set wallet_balance = 99999999 where id = $1`, [MINH_ANH]),
    /permission denied/i
  );
  const { rows: visibleProfiles } = await db.query(`select id from public.profiles`);
  assert.deepEqual(
    visibleProfiles.map((r) => r.id),
    [MINH_ANH],
    'RLS must isolate profiles to current auth.uid()'
  );
  const { rows: safeOrders } = await db.query(
    `select id, order_code, status from public.orders where buyer_id = $1`,
    [MINH_ANH]
  );
  assert.ok(safeOrders.length >= 1, 'Buyer must be able to read safe columns of own orders');
  await db.exec(`
    reset role;
    select set_config('request.jwt.claim.role', '', false);
    select set_config('request.jwt.claim.sub', '', false);
  `);

  // 7. Chat anti-off-platform filter trigger
  const { rows: msgRows } = await db.query(
    `insert into public.messages (product_id, sender_id, receiver_id, content)
     values ($1, $2, $3, 'Nhắn zalo 0912.345.678 hoặc https://fb.com/test nhé')
     returning content, is_filtered`,
    [PROD_COSRX, MINH_ANH, THAO_VY]
  );
  assert.equal(msgRows[0].is_filtered, true);
  assert.ok(!msgRows[0].content.includes('0912'));
  assert.ok(!msgRows[0].content.includes('fb.com'));
  console.log('✓ RLS, column grants & chat anti-off-platform filter verified');

  // 8. Đối soát sổ cái cuối cùng
  await checkBalanced('after all RPC & penalty flows');
  await db.close();
  console.log('\nALL STAGE 1 DATABASE CHECKS PASSED ✓');
}

main().catch((err) => {
  console.error('Stage 1 DB verification failed:', err);
  process.exit(1);
});
