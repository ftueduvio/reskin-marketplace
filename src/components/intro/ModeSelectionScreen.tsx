'use client';

import { ArrowRight } from 'lucide-react';

interface ModeSelectionScreenProps {
  readonly onSelectBuy: () => void;
  readonly onSelectSell: () => void;
}

/**
 * Giao diện 2 — Màn hình chọn 2 chế độ toàn màn hình ("Mua mỹ phẩm" & "Bán mỹ phẩm")
 * hiển thị ngay sau hoạt ảnh mở đầu 5 giây, thiết kế bố cục 2 thẻ lớn trực quan.
 */
export function ModeSelectionScreen({
  onSelectBuy,
  onSelectSell,
}: ModeSelectionScreenProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Chọn trải nghiệm ReSkin"
      className="fixed inset-0 z-[140] flex flex-col overflow-y-auto bg-[#FAF9F6]"
    >
      {/* Thanh đầu trang với Logo ReSkin gọn gàng ở góc trên bên trái */}
      <header className="shrink-0 border-b border-slate-200/70 bg-white/95 px-4 py-3.5 sm:px-8">
        <div className="mx-auto flex w-full max-w-5xl items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#1B4332] shadow-sm">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" aria-hidden="true">
              <path
                d="M12 2.5c3.6 4.1 6 7.2 6 10.4A6 6 0 0 1 12 19a6 6 0 0 1-6-6.1c0-3.2 2.4-6.3 6-10.4Z"
                fill="#B7E4C7"
              />
              <path
                d="M12 7.5v11M12 12.5l3-2.2M12 15.2l-2.6-1.9"
                stroke="#1B4332"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <circle cx="18.6" cy="5.4" r="1.6" fill="#5eead4" />
            </svg>
          </span>
          <div className="leading-tight">
            <p className="text-lg font-black tracking-tight text-[#1B4332]">
              Re<span className="text-[#0F766E]">Skin</span>
            </p>
            <p className="text-[11px] font-medium text-slate-500">
              Sàn pass mỹ phẩm hợp cơ địa da
            </p>
          </div>
        </div>
      </header>

      {/* Vùng nội dung chính: Tiêu đề + 2 thẻ toàn màn hình cân đối */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-7 sm:px-8 sm:py-10">
        <h1 className="mb-6 text-2xl font-black tracking-tight text-slate-900 sm:mb-8 sm:text-4xl">
          Bạn muốn bắt đầu với trải nghiệm nào?
        </h1>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* ================= Ô BÊN TRÁI: MUA MỸ PHẨM ================= */}
          <div
            role="button"
            tabIndex={0}
            data-no-press="true"
            onClick={onSelectBuy}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectBuy();
              }
            }}
            className="group relative flex cursor-pointer flex-col overflow-hidden rounded-[28px] bg-gradient-to-br from-[#1B4332] to-[#2D6A4F] p-6 text-white shadow-xl transition-transform duration-200 hover:-translate-y-1 sm:p-7"
          >
            {/* Vầng sáng mềm trang trí */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-16 -left-12 size-52 rounded-full opacity-25"
              style={{
                background: 'radial-gradient(circle, #6EE7B7 0%, transparent 70%)',
              }}
            />

            {/* Khung ảnh mỹ phẩm bo góc lớn */}
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl bg-[#112A1F] shadow-lg ring-1 ring-white/15">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/intro/buy-cosmetics.jpg"
                alt="Mỹ phẩm chăm sóc da và trang điểm chính hãng trên ReSkin"
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
            </div>

            {/* Tiêu đề & mô tả */}
            <div className="relative mt-6 flex-1 space-y-2">
              <h2 className="text-2xl font-black uppercase tracking-tight text-white sm:text-[26px]">
                MUA MỸ PHẨM
              </h2>
              <p className="text-sm leading-relaxed text-emerald-50/90 sm:text-[15px]">
                Khám phá mỹ phẩm chính hãng hợp cơ địa da, kiểm chứng dung tích thực tế và bảo chứng an toàn.
              </p>
            </div>

            {/* Hàng dưới cùng */}
            <div className="relative mt-6 flex items-center justify-between gap-3 pt-2">
              <span className="text-base font-extrabold text-emerald-100 sm:text-lg">
                Hợp da tới 99%
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectBuy();
                }}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-xs font-extrabold uppercase tracking-wide text-[#1B4332] shadow-md transition-colors hover:bg-emerald-50 sm:text-sm"
              >
                <span>KHÁM PHÁ</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* ================= Ô BÊN PHẢI: BÁN MỸ PHẨM ================= */}
          <div
            role="button"
            tabIndex={0}
            data-no-press="true"
            onClick={onSelectSell}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectSell();
              }
            }}
            className="group relative flex cursor-pointer flex-col overflow-hidden rounded-[28px] bg-gradient-to-br from-[#0F241D] via-[#17362B] to-[#1F4A3B] p-6 text-white shadow-xl transition-transform duration-200 hover:-translate-y-1 sm:p-7"
          >
            {/* Đốm sáng vàng ấm nhẹ đồng bộ bố cục ảnh mẫu */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(circle at 86% 88%, rgba(245, 158, 11, 0.34) 0%, transparent 45%), radial-gradient(circle at 12% 84%, rgba(251, 191, 36, 0.22) 0%, transparent 40%), radial-gradient(circle at 92% 48%, rgba(253, 230, 138, 0.16) 0%, transparent 32%)',
              }}
            />

            {/* Khung ảnh mỹ phẩm đã kiểm định & đóng gói chỉn chu */}
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl bg-[#091813] shadow-lg ring-1 ring-amber-200/20">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/intro/sell-cosmetics.jpg"
                alt="Mỹ phẩm đã kiểm định và đóng gói chỉn chu sẵn sàng đăng bán trên ReSkin"
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
            </div>

            {/* Tiêu đề & mô tả */}
            <div className="relative mt-6 flex-1 space-y-2">
              <h2 className="text-2xl font-black uppercase tracking-tight text-white sm:text-[26px]">
                BÁN MỸ PHẨM
              </h2>
              <p className="text-sm leading-relaxed text-emerald-50/85 sm:text-[15px]">
                Đăng bán mỹ phẩm chưa dùng hết nhanh gọn, xác thực 3 mức an toàn và nhận tiền minh bạch.
              </p>
            </div>

            {/* Hàng dưới cùng */}
            <div className="relative mt-6 flex items-center justify-between gap-3 pt-2">
              <span className="text-base font-extrabold text-amber-300 sm:text-lg">
                Đăng tin nhanh gọn
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectSell();
                }}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#F59E0B] px-5 py-2.5 text-xs font-extrabold uppercase tracking-wide text-[#0F241D] shadow-md transition-colors hover:bg-amber-400 sm:text-sm"
              >
                <span>ĐĂNG BÁN</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
