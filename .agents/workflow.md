# ReSkin — Quy Trình Triển Khai Chuẩn 6 Giai Đoạn (6-Stage Build Workflow)

> **Mục tiêu:** Xây dựng hoàn chỉnh nền tảng web mô phỏng sàn giao dịch mỹ phẩm đã qua sử dụng **ReSkin** bao phủ đầy đủ **6 phân hệ (18 tính năng)** với hiệu năng cao, toàn vẹn tài chính và sẵn sàng trình diễn thực tế.

---

## Giai Đoạn 1: Database Schema, Indexes, RPC Ví Escrow & Seed Data (Supabase)

### Mục tiêu
Khởi tạo toàn bộ kiến trúc dữ liệu quan hệ chuẩn hóa cho 6 phân hệ, hàm giao dịch nguyên tử và bộ dữ liệu mẫu để test ngay.

### Nhiệm vụ thực thi
1. **Tạo Migration Schema (`supabase/migrations/001_reskin_schema.sql`):**
   - `profiles`: `id`, `full_name`, `avatar_url`, `digital_skin_id` (`jsonb`: `skin_type`, `undertone`, `irritation_history[]`, `active_ingredients[]`), `wallet_balance` (`bigint`), `trust_score` (`int` mặc định `100`), `completed_orders_count`, `total_orders_count`, `avg_packing_minutes`, `is_banned` (`boolean`), `no_show_strikes` (`int`), `voucher_banned_until` (`timestamptz`).
   - `user_cabinet_items`: Lưu mỹ phẩm trong tủ đồ cá nhân (từ Batch Audit hoặc đơn đã mua trên ReSkin) gồm `user_id`, `product_name`, `brand`, `inci_ingredients` (`text[]`), `reaction_status` (`'safe' | 'irritated'`), `usage_slot` (`'AM' | 'PM' | 'BOTH'`), `opened_at`, `pao_months`.
   - `user_allergen_blacklist`: `user_id`, `inci_name`, `suspect_score`, `updated_at`.
   - `products`: `seller_id`, `title`, `brand`, `product_category` (`'skincare_liquid' | 'bullet_lipstick' | 'liquid_lip_cushion'`), `undertone` (`'Cool' | 'Warm' | 'Neutral' | 'None'`), `inci_ingredients` (`text[]`), `price` (`bigint`), `original_price` (`bigint`), `volume_tier` (`'90-95%' | '60-80%' | '30-50%'`), `opened_at`, `pao_months`, `cover_photo_url`, `verification_photo_url` (ảnh soi flash / đo son / đầu cọ), `invoice_url`, `batch_code_url`, `retailer_source`, `is_verified` (`boolean`), `status` (`'available' | 'reserved' | 'sold'`).
   - `offers`: `product_id`, `buyer_id`, `seller_id`, `discount_percent` (`10 | 15 | 20`), `offered_price` (`bigint`), `status` (`'pending' | 'accepted' | 'rejected' | 'expired'`).
   - `orders`: `product_id`, `buyer_id`, `seller_id`, `item_price`, `shipping_fee` (`16000` hoặc `0`), `platform_fee`, `escrow_total`, `delivery_method` (`'delivery' | 'qr_handshake'`), `meetup_location`, `meetup_time`, `qr_handshake_token`, `status` (`'escrow_locked' | 'shipping' | 'meetup_scheduled' | 'inspection_24h' | 'completed' | 'disputed' | 'refunded'`), `packed_at`, `delivered_at`, `inspection_deadline_at`.
   - `wallet_transactions`: Sổ cái ghi nhận mọi biến động số dư (`topup`, `escrow_lock`, `escrow_release`, `refund`, `penalty_compensation`, `platform_fee`, `shipping_fee`).
   - `disputes`: `order_id`, `reporter_id`, `reason_code` (`'broken_leaking' | 'fake_batch_mismatch' | 'volume_deficit_30'`), `evidence_urls` (`text[]`), `description`, `status` (`'open' | 'approved_refund' | 'rejected_release' | 'seller_misrep_penalty'`).
   - `reviews`: `order_id`, `reviewer_id`, `seller_id`, `tags` (`text[]` như `#HàngĐúngMôTả`, `#GóiKỹ5Lớp`, `#ChuẩnBillMall`), `comment`.
   - `watchlists` & `notifications` & `vouchers` & `messages`: Đầy đủ các cột theo dõi sản phẩm mong muốn, thông báo đẩy in-app, mã giảm giá (như `FREESHIP12`) và tin nhắn chat.
2. **Indexes & Ràng buộc toàn vẹn:**
   - Index `GIN` trên `products(inci_ingredients)` và `user_cabinet_items(inci_ingredients)`.
   - Ràng buộc `UNIQUE` ngăn tạo 2 đơn hàng đang hoạt động trên cùng 1 `product_id`.
3. **PostgreSQL RPC Functions (`SECURITY DEFINER` + `FOR UPDATE`):**
   - `lock_escrow_order`, `accept_smart_offer_and_lock`, `confirm_qr_handshake`, `release_escrow_funds`, `resolve_dispute_or_penalty` (xử lý đủ 4 nhánh chế tài của Phân hệ 5.2).
4. **RLS Policies, Storage Buckets & Seed Data (`supabase/seed.sql`):**
   - Tách bucket `product-media` (public) và `verification-docs` (private).
   - Tạo `seed.sql` chứa 12–15 sản phẩm mỹ phẩm phổ biến có bảng thành phần INCI chuẩn, người dùng mẫu, mã `FREESHIP12` và dữ liệu watchlist.

### Cổng nghiệm thu (Verification Gate)
- Chạy thành công migration + seed; kiểm tra RLS và gọi thử các RPC đảm bảo tổng sổ cái `wallet_transactions` khớp 100%.

---

## Giai Đoạn 2: Core Domain Engines Thuần TypeScript (`src/lib/domain/`)

### Mục tiêu
Đóng gói toàn bộ thuật toán chuyên môn mỹ phẩm và tính toán tài chính thành thư viện hàm thuần tốc độ cao (`<5ms`), không gọi API ngoài.

### Nhiệm vụ thực thi
1. `compatibility.ts`: Tính điểm tương thích `0–100%`, trả về badge `🟢` (`90–100%`), `🟡` (`70–89%` - có acid/retinol nồng độ cao), `🔴` (`<70%` - trùng `PersonalBlacklist` hoặc lệch tone makeup) kèm danh sách lý do.
2. `allergen.ts`: Thực thi thuật toán loại trừ chéo `Tập B (kích ứng) \ Tập A (hợp da)` từ `user_cabinet_items`, xếp hạng 1–3 chất nghi ngờ cao nhất để cập nhật `user_allergen_blacklist`.
3. `conflict.ts`: Ma trận xung đột hoạt chất trong routine (`AHA/BHA + Retinol`, `Benzoyl Peroxide + Retinol`, `Vitamin C + Niacinamide`, `Retinol + AM SPF`) đối chiếu sản phẩm đang xem với tủ đồ `🟢` hiện tại của người mua.
4. `pao.ts`: Tính tiến trình PAO 4 nấc (`0–30%` Xanh, `31–79%` Vàng, `80–99%` Đỏ cảnh báo còn X tháng, `>=100%` Chặn đăng) và lọc danh sách cảnh báo còn `<=30 ngày` trong tủ đồ cá nhân.
5. `escrow.ts`: Tính biểu phí sàn vi mô (`3.000đ / 5.000đ / 3% max 15.000đ`), phí ship (`16.000đ` hoặc `0đ`), giá trả giá `-10% / -15% / -20%`.
6. `chat-filter.ts`: Regex chuẩn hóa phát hiện và che SĐT (cả dạng viết cách, dấu chấm, chữ số tiếng Việt) và link mạng xã hội ngoài.

### Cổng nghiệm thu (Verification Gate)
- Toàn bộ file trong `src/lib/domain/` đạt TypeScript strict mode, không dùng `any`, xuất đầy đủ types.

---

## Giai Đoạn 3: Phân Hệ 1 & 6 — Skin-Tech AI Engine, Tủ Đồ Cá Nhân & Routine

### Mục tiêu
Xây dựng trải nghiệm cá nhân hóa làn da và quản lý tủ đồ mỹ phẩm cho người dùng.

### Nhiệm vụ thực thi
1. **Skin Reactivity Quiz (45 giây):** Form tương tác 4 bước (Loại da, Undertone qua mạch máu cổ tay/độ bắt nắng, Tiền sử kích ứng, Hoạt chất đang dùng) lưu vào `digital_skin_id`.
2. **Kiểm toán mỹ phẩm hàng loạt (Batch Cosmetic Audit):**
   - Giao diện chụp/tải nhiều ảnh vỏ hộp -> Gọi Server Action Vision OCR đọc tên + mảng INCI -> Giao diện vuốt gán nhãn `🟢 Hợp da` / `🔴 Kích ứng` -> Tự động lưu vào `user_cabinet_items` và cập nhật `Personal Blacklist`.
3. **Trang Tủ đồ cá nhân (My Cosmetic Cabinet):**
   - Hiển thị danh sách mỹ phẩm đang dùng, thanh đếm ngược PAO từng món, banner cảnh báo đỏ cho món sắp hết PAO trong 30 ngày, và nút thêm món mới.

### Cổng nghiệm thu (Verification Gate)
- Hoàn thành Quiz + Audit 2 sản phẩm (1 `🟢`, 1 `🔴`) thấy `user_allergen_blacklist` tự động lọc đúng chất chỉ xuất hiện trong chai `🔴`.

---

## Giai Đoạn 4: Phân Hệ 2 & 6 — Sàn Giao Dịch, Xác Thực 3 Điểm & Wishlist

### Mục tiêu
Xây dựng bảng tin mua sắm thông minh, luồng đăng bài dưới 30 giây và hệ thống săn hàng tự động.

### Nhiệm vụ thực thi
1. **Trang chủ Sàn giao dịch & Chi tiết sản phẩm:**
   - Server Component fetch sản phẩm + 1 lần fetch profile/cabinet của user để tính điểm tương thích `🟢/🟡/🔴` cho toàn bộ lưới sản phẩm (không N+1).
   - Trang chi tiết hiển thị: Huy hiệu tương thích, **Cảnh báo xung đột Routine** (nếu xung đột với tủ đồ `🟢` của người mua), thanh tiến trình PAO, huy hiệu **Tích Xanh Xác Thực**, khung xem ảnh soi đèn flash / đo son / đầu cọ, và **Hồ sơ tín nhiệm công khai** của người bán (số đơn, tỷ lệ hoàn tất, thời gian đóng hàng TB, tag đánh giá).
2. **Luồng Đăng bán & AI Auto-fill Scanner:**
   - Upload ảnh vỏ hộp -> Server Action Vision điền sẵn hãng, dòng, `#CoolTone/#WarmTone`, PAO, INCI -> Người bán xác nhận/sửa tay.
   - Nén ảnh phía client (`WebP <300KB`), bắt buộc ảnh kiểm chứng dung tích theo loại sản phẩm + hóa đơn Mall + Batch Code; tự động chặn nếu hết PAO hoặc son kem/cushion đã dùng nhiều.
3. **Wishlist & Reverse Wishlist:**
   - Người mua đặt Watchlist (tên SP, giá tối đa, dung tích tối thiểu); khi có bài đăng mới khớp điều kiện tự động tạo bản ghi trong `notifications`.
   - Hiển thị badge *"Hiện có X người đang tìm sản phẩm này"* ngay trên form đăng bán.

### Cổng nghiệm thu (Verification Gate)
- Đăng thành công 1 sản phẩm có Tích Xanh dưới 30s; hệ thống tự bắn thông báo cho user đang đặt Watchlist khớp sản phẩm đó.

---

## Giai Đoạn 5: Phân Hệ 3, 4 & 5 — Ví Escrow, QR Handshake, Chat & Trọng Tài

### Mục tiêu
Hoàn thiện vòng đời giao dịch bảo chứng hai chiều, đàm phán nhanh và cơ chế giải quyết tranh chấp.

### Nhiệm vụ thực thi
1. **Ví Bảo Chứng & Thanh Toán Đơn Hàng:**
   - Trang quản lý ví hiển thị số dư hiện tại, tiền đang khóa bảo chứng và lịch sử `wallet_transactions`.
   - Hỗ trợ 2 hình thức nhận hàng: **Giao hàng liên kết (`16.000đ`)** và **Bàn giao trực tiếp `QR Handshake` (`0đ` ship, khóa trước tiền ví chống bùng hẹn)**.
2. **Smart Offer Engine & Realtime Chat:**
   - Nút trả giá nhanh `-10% / -15% / -20%` (khóa vượt ngưỡng `-20%`), người bán bấm Đồng ý tự động tạo đơn và khóa tiền ví.
   - Khung chat Realtime tích hợp **Bộ mẫu tin nhắn nhanh 1 chạm** (5 mẫu người mua, 4 mẫu người bán) và bộ lọc Regex chặn SĐT/link ngoài.
3. **Cửa Sổ Thẩm Định 24h, QR Handshake & Trọng Tài Khiếu Nại:**
   - Màn hình QR Handshake (tạo mã QR cho người mua, quét/xác nhận cho người bán giải ngân tức thì).
   - Màn hình thẩm định 24h: Nút **"Hài lòng — Giải ngân ngay"** (tự động chuyển sản phẩm vào tủ đồ người mua + mở form gắn tag đánh giá `#HàngĐúngMôTả`...) hoặc nút **"Khiếu nại"** (chỉ cho chọn 3 lý do khách quan kèm upload bằng chứng, hiển thị rõ danh mục 3 lý do cảm tính bị từ chối).
   - Bảng điều khiển Trọng tài (Admin/Demo View) để duyệt khiếu nại và thực thi chế tài (hoàn tiền, phạt `32.000đ`, trừ `20` điểm tín nhiệm, khóa tài khoản/voucher).

### Cổng nghiệm thu (Verification Gate)
- Chạy trọn vẹn cả 2 luồng: (1) Trả giá `-15%` -> Khóa ví -> Giao hàng -> Thẩm định 24h -> Giải ngân + Đánh giá tag; (2) QR Handshake -> Quét mã -> Giải ngân 0đ ship.

---

## Giai Đoạn 6: ReSkin AI Assistant, Simulation Sandbox & Triển Khai Vercel

### Mục tiêu
Hoàn thiện trợ lý AI truy xuất dữ liệu thật, thanh công cụ mô phỏng phục vụ demo và tối ưu build Production.

### Nhiệm vụ thực thi
1. **ReSkin AI Assistant (Floating Chatbot Drawer):**
   - Tích hợp Function Calling truy vấn trực tiếp Supabase để xử lý đủ 4 nhóm câu hỏi: (1) Tìm sản phẩm kèm điểm hợp da; (2) Lọc sản phẩm không cồn/hương liệu; (3) Kiểm tra mã & điều kiện voucher (`FREESHIP12`); (4) Hướng dẫn xử lý bom hàng/khiếu nại.
2. **Thanh Công Cụ Mô Phỏng (Simulation Sandbox Bar):**
   - Nút **Nạp `+500.000đ`**, nút **Chuyển trạng thái ship**, nút **Tua nhanh 24h** (giải ngân ngay), nút **Tua ngày kiểm thử cảnh báo PAO 30 ngày**, và nút **Giả lập quét QR Handshake** trên desktop.
3. **Pre-deploy Checklist & Vercel:**
   - Chạy `npx tsc --noEmit` và `npm run build` đảm bảo 0 lỗi.
   - Cấu hình `next.config.mjs` (`remotePatterns` cho Supabase Storage) và biến môi trường trên Vercel.

### Cổng nghiệm thu (Verification Gate)
- Toàn bộ 18 tính năng thuộc 6 phân hệ hoạt động trơn tru trên bản build production, không lỗi console hay type error.