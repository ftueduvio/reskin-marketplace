'use client';

import { useEffect, useRef } from 'react';

interface ReskinIntroSplashProps {
  readonly onComplete: () => void;
}

const INTRO_DURATION_MS = 5000;

/**
 * Giao diện 1 — Hoạt ảnh mở đầu 5.0 giây chuẩn 60Hz:
 * - 0.0s–1.6s: Cụm dụng cụ mỹ phẩm 3D bay từ trái theo đường cong vào chính giữa.
 * - 1.6s–3.8s: Bong bóng thoại trắng bật nảy phía trên với dòng chữ "Da tốt vì có Reskinn!!".
 * - 3.8s–4.7s: Bong bóng mờ dần & cụm mỹ phẩm lướt mượt ra cạnh phải.
 * - 4.7s–5.0s: Toàn màn hình mờ dần lộ ra Giao diện 2 (Chọn Mua / Bán).
 */
export function ReskinIntroSplash({ onComplete }: ReskinIntroSplashProps) {
  const completedRef = useRef(false);

  const finishOnce = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  };

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();

    const tick = (now: number) => {
      if (now - start >= INTRO_DURATION_MS) {
        finishOnce();
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Hoạt ảnh chào mừng ReSkin"
      className="reskin-intro-overlay fixed inset-0 z-[100] flex flex-col items-center justify-between overflow-hidden bg-gradient-to-br from-[#112A1F] via-[#1B4332] to-[#24553F] px-4 py-6 select-none sm:py-8"
    >
      {/* Ánh sáng dịu nhẹ tông kem & vàng champagne nền (radial gradient nhẹ GPU) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 22% 24%, rgba(236, 253, 245, 0.14) 0%, transparent 45%), radial-gradient(circle at 78% 30%, rgba(253, 230, 138, 0.14) 0%, transparent 44%), radial-gradient(circle at 50% 62%, rgba(52, 211, 153, 0.12) 0%, transparent 52%)',
        }}
      />

      {/* Thanh trên: Logo ReSkin chính giữa + nút Bỏ qua góc trên phải */}
      <header className="relative z-10 flex w-full max-w-5xl items-center justify-center">
        <div className="inline-flex items-center gap-2.5">
          <span className="flex size-10 items-center justify-center rounded-xl bg-white/12 shadow-sm ring-1 ring-white/25">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" aria-hidden="true">
              <path
                d="M12 2.5c3.6 4.1 6 7.2 6 10.4A6 6 0 0 1 12 19a6 6 0 0 1-6-6.1c0-3.2 2.4-6.3 6-10.4Z"
                fill="#ECFDF5"
              />
              <path
                d="M12 7.5v11M12 12.5l3-2.2M12 15.2l-2.6-1.9"
                stroke="#1B4332"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <circle cx="18.6" cy="5.4" r="1.6" fill="#FDE68A" />
            </svg>
          </span>
          <span className="text-2xl font-extrabold tracking-tight text-[#FAF9F6] sm:text-[26px]">
            Re<span className="text-[#B7E4C7]">Skin</span>
          </span>
        </div>

        <button
          type="button"
          onClick={finishOnce}
          className="absolute right-0 top-1/2 -translate-y-1/2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-[#FAF9F6] transition-colors hover:bg-white/20"
        >
          Bỏ qua
        </button>
      </header>

      {/* Sân khấu trung tâm: Bong bóng thoại + Cụm dụng cụ mỹ phẩm 3D */}
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center">
        {/* Bong bóng thoại trắng tinh tế có mũi nhọn phía dưới */}
        <div className="reskin-intro-bubble relative mb-5 sm:mb-6">
          <div className="relative rounded-full bg-white px-6 py-3 shadow-[0_18px_40px_-10px_rgba(0,0,0,0.4)] ring-1 ring-[#FDE68A]/50 sm:px-8 sm:py-3.5">
            <p className="whitespace-nowrap text-lg font-black tracking-tight text-[#1B4332] sm:text-2xl">
              Da tốt vì có Reskinn!!
            </p>
            {/* Mũi nhọn bong bóng thoại phía dưới */}
            <span
              aria-hidden="true"
              className="absolute -bottom-2 left-1/2 size-4 -translate-x-1/2 rotate-45 rounded-[3px] bg-white"
            />
          </div>
        </div>

        {/* Cụm minh họa dụng cụ mỹ phẩm phong cách 3D sắc nét */}
        <div className="reskin-intro-cluster relative w-[270px] sm:w-[330px]">
          <svg
            viewBox="0 0 360 250"
            className="h-auto w-full drop-shadow-[0_26px_30px_rgba(4,16,11,0.48)]"
            fill="none"
            aria-label="Minh họa 3D tinh chất dưỡng da, son môi và phấn nước ReSkin"
          >
            <defs>
              {/* Đổ bóng mềm mặt đáy */}
              <radialGradient id="rsShadow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#07150F" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#07150F" stopOpacity="0" />
              </radialGradient>

              {/* Thủy tinh xanh ngọc cho lọ serum */}
              <linearGradient id="rsSerumGlass" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#0D4F3C" />
                <stop offset="22%" stopColor="#34D399" />
                <stop offset="48%" stopColor="#10B981" />
                <stop offset="78%" stopColor="#065F46" />
                <stop offset="100%" stopColor="#05382B" />
              </linearGradient>

              {/* Tinh chất ánh kem vàng bên trong */}
              <linearGradient id="rsSerumLiquid" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#A7F3D0" stopOpacity="0.85" />
                <stop offset="50%" stopColor="#34D399" stopOpacity="0.72" />
                <stop offset="100%" stopColor="#047857" stopOpacity="0.9" />
              </linearGradient>

              {/* Kim loại vàng champagne satin */}
              <linearGradient id="rsGold" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#B47B2B" />
                <stop offset="25%" stopColor="#FDE68A" />
                <stop offset="52%" stopColor="#F59E0B" />
                <stop offset="80%" stopColor="#FEF3C7" />
                <stop offset="100%" stopColor="#925F1A" />
              </linearGradient>

              {/* Nắp cao su trắng ngà của ống nhỏ giọt */}
              <linearGradient id="rsPipetteBulb" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#CBD5E1" />
                <stop offset="35%" stopColor="#FFFFFF" />
                <stop offset="75%" stopColor="#E2E8F0" />
                <stop offset="100%" stopColor="#94A3B8" />
              </linearGradient>

              {/* Son môi sắc đỏ hoa hồng nhung 3D */}
              <linearGradient id="rsLipstickBullet" x1="0%" y1="0%" x2="100%" y2="15%">
                <stop offset="0%" stopColor="#9F1239" />
                <stop offset="35%" stopColor="#FB7185" />
                <stop offset="68%" stopColor="#E11D48" />
                <stop offset="100%" stopColor="#881337" />
              </linearGradient>

              {/* Hộp cushion ngọc trai + viền vàng */}
              <radialGradient id="rsCushionTop" cx="35%" cy="28%" r="72%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="45%" stopColor="#ECFDF5" />
                <stop offset="82%" stopColor="#A7F3D0" />
                <stop offset="100%" stopColor="#34D399" />
              </radialGradient>

              <linearGradient id="rsCushionSide" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#064E3B" />
                <stop offset="35%" stopColor="#10B981" />
                <stop offset="70%" stopColor="#047857" />
                <stop offset="100%" stopColor="#022C22" />
              </linearGradient>

              {/* Vệt sáng phản chiếu thủy tinh */}
              <linearGradient id="rsGlassHighlight" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.82" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.06" />
              </linearGradient>
            </defs>

            {/* Bóng đổ nền */}
            <ellipse cx="180" cy="222" rx="128" ry="18" fill="url(#rsShadow)" />

            {/* Các đốm sáng lấp lánh tông champagne */}
            <g opacity="0.92">
              <path
                d="M52 72 L55 81 L64 84 L55 87 L52 96 L49 87 L40 84 L49 81 Z"
                fill="#FDE68A"
              />
              <path
                d="M306 58 L308.5 65 L315.5 67.5 L308.5 70 L306 77 L303.5 70 L296.5 67.5 L303.5 65 Z"
                fill="#ECFDF5"
              />
              <circle cx="88" cy="48" r="3" fill="#B7E4C7" opacity="0.85" />
              <circle cx="284" cy="112" r="2.5" fill="#FDE68A" opacity="0.8" />
            </g>

            {/* 1. LỌ TINH CHẤT ỐNG NHỎ GIỌT THỦY TINH XANH NGỌC NẮP ÁNH VÀNG (chính giữa trái) */}
            <g transform="translate(86, 22) rotate(-5 54 100)">
              {/* Đầu bóp ống nhỏ giọt */}
              <path
                d="M42 18 C42 6 66 6 66 18 L68 42 L40 42 Z"
                fill="url(#rsPipetteBulb)"
              />
              {/* Cổ nắp ánh vàng kim loại */}
              <rect x="33" y="40" width="42" height="19" rx="5" fill="url(#rsGold)" />
              <rect x="35" y="44" width="38" height="2" rx="1" fill="#FEF3C7" opacity="0.7" />
              <rect x="35" y="54" width="38" height="1.5" rx="1" fill="#78350F" opacity="0.35" />

              {/* Vai lọ thủy tinh */}
              <path
                d="M36 59 L72 59 C84 62 94 74 94 88 L94 176 C94 188 85 196 73 196 L35 196 C23 196 14 188 14 176 L14 88 C14 74 24 62 36 59 Z"
                fill="url(#rsSerumGlass)"
              />
              {/* Lớp tinh chất bên trong tạo độ dày đáy chai */}
              <path
                d="M21 96 C21 88 28 84 36 84 L72 84 C80 84 87 88 87 96 L87 174 C87 182 81 187 73 187 L35 187 C27 187 21 182 21 174 Z"
                fill="url(#rsSerumLiquid)"
              />
              {/* Ống thủy tinh mờ bên trong */}
              <rect x="51" y="64" width="6" height="106" rx="3" fill="#FFFFFF" opacity="0.28" />

              {/* Nhãn tối giản sang trọng trên thân chai */}
              <rect
                x="23"
                y="108"
                width="62"
                height="56"
                rx="8"
                fill="#FAF9F6"
                fillOpacity="0.95"
              />
              <path
                d="M54 120 C57.5 124 60 127 60 130.2 A6 6 0 0 1 54 136.2 A6 6 0 0 1 48 130.2 C48 127 50.5 124 54 120 Z"
                fill="#1B4332"
              />
              <rect x="36" y="143" width="36" height="3.2" rx="1.6" fill="#1B4332" opacity="0.85" />
              <rect x="42" y="150" width="24" height="2.4" rx="1.2" fill="#0F766E" opacity="0.6" />

              {/* Phản chiếu ánh sáng dọc thân thủy tinh */}
              <rect x="20" y="72" width="9" height="114" rx="4.5" fill="url(#rsGlassHighlight)" />
              <rect x="82" y="78" width="4" height="100" rx="2" fill="#FFFFFF" opacity="0.28" />
            </g>

            {/* 2. THỎI SON VỎ VÀNG SATIN (bên phải phía sau) */}
            <g transform="translate(220, 44) rotate(10 34 86)">
              {/* Đầu son cắt vát 3D */}
              <path
                d="M20 48 L20 22 C20 11 42 4 46 14 L46 48 Z"
                fill="url(#rsLipstickBullet)"
              />
              {/* Bề mặt cắt vát bắt sáng */}
              <ellipse cx="33" cy="18" rx="9" ry="5" transform="rotate(-24 33 18)" fill="#FDA4AF" opacity="0.55" />
              {/* Cổ xoay vàng satin */}
              <rect x="17" y="48" width="32" height="32" rx="3" fill="url(#rsGold)" />
              <rect x="21" y="51" width="5" height="26" rx="2.5" fill="#FFFFFF" opacity="0.55" />
              {/* Vỏ trụ dưới màu xanh rừng ánh kim + viền vàng */}
              <rect x="12" y="80" width="42" height="86" rx="7" fill="#0F291E" />
              <rect x="12" y="80" width="42" height="7" fill="url(#rsGold)" />
              <rect x="12" y="158" width="42" height="8" rx="3" fill="url(#rsGold)" />
              {/* Ánh phản xạ dọc thân vỏ son */}
              <rect x="18" y="92" width="7" height="60" rx="3.5" fill="#FFFFFF" opacity="0.18" />
            </g>

            {/* 3. HỘP PHẤN NƯỚC CUSHION SANG TRỌNG (tiền cảnh trung tâm phải) */}
            <g transform="translate(154, 128) rotate(-4 68 48)">
              {/* Phần đế hộp 3D dày */}
              <ellipse cx="68" cy="64" rx="64" ry="32" fill="url(#rsCushionSide)" />
              {/* Viền kim loại vàng giữa hộp */}
              <ellipse cx="68" cy="54" rx="65" ry="32" fill="url(#rsGold)" />
              {/* Nắp vòm ngọc trai ánh xanh mint */}
              <ellipse cx="68" cy="46" rx="62" ry="30" fill="url(#rsCushionTop)" />
              {/* Vòng chỉ vàng chạm khắc trên nắp */}
              <ellipse
                cx="68"
                cy="46"
                rx="49"
                ry="22.5"
                stroke="url(#rsGold)"
                strokeWidth="2"
                fill="none"
              />
              {/* Biểu tượng lá ReSkin dập nổi ở tâm nắp */}
              <path
                d="M68 35 C72.5 39.5 75.5 43.2 75.5 47 A7.5 7.5 0 0 1 68 54.5 A7.5 7.5 0 0 1 60.5 47 C60.5 43.2 63.5 39.5 68 35 Z"
                fill="#1B4332"
                opacity="0.9"
              />
              {/* Điểm phản chiếu ánh sáng trên nắp vòm */}
              <path
                d="M28 36 C39 24 62 21 82 24"
                stroke="#FFFFFF"
                strokeWidth="3.5"
                strokeLinecap="round"
                opacity="0.72"
              />
              {/* Nút bấm mở hộp vàng ánh kim */}
              <rect x="58" y="81" width="20" height="5" rx="2.5" fill="url(#rsGold)" />
            </g>
          </svg>
        </div>
      </div>

      {/* Dòng chữ thương hiệu khổ lớn RESKIN sát cạnh dưới màn hình (tương tự VISIT VIETNAM trong video mẫu) */}
      <div
        aria-hidden="true"
        className="pointer-events-none relative z-0 -mb-5 w-full overflow-hidden text-center sm:-mb-8"
      >
        <p
          className="whitespace-nowrap font-black uppercase leading-[0.82] tracking-tighter text-white/15"
          style={{
            fontSize: 'clamp(4.2rem, 19vw, 14.5rem)',
            textShadow: '0 10px 30px rgba(0, 0, 0, 0.25)',
          }}
        >
          RESKIN
        </p>
      </div>
    </div>
  );
}
