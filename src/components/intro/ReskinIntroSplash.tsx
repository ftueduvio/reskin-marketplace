'use client';

import { useEffect, useRef } from 'react';

interface ReskinIntroSplashProps {
  readonly onComplete: () => void;
}

const INTRO_DURATION_MS = 5000;

/**
 * Màn hình Hoạt ảnh Mở đầu 5.0 giây (60Hz GPU-composited) theo nhịp video mẫu:
 * - 0.0s–0.6s: Nền xanh lục bảo ReSkin, logo ReSkin ở ~18% mép trên và chữ khổ lớn RESKIN sát mép dưới.
 * - 0.6s–1.7s: Cụm dụng cụ mỹ phẩm 3D (Serum xanh ngọc nắp vàng + Son vàng satin nghiêng 25° + Cushion mở hé nắp)
 *              bay lướt từ mép trái vào chính giữa màn hình.
 * - 1.7s–3.7s: Bong bóng thoại trắng góc trên phải bật nảy với mũi nhọn chỉ xuống trái: "Da tốt vì có Reskinn!!".
 * - 3.7s–4.5s: Bong bóng thoại thu nhỏ mờ dần, cụm mỹ phẩm 3D tăng tốc lướt ra ngoài mép phải.
 * - 4.5s–5.0s: Lớp nền xanh mờ dần (chữ RESKIN lớn tan nhẹ sau cùng) lộ ra màn hình 2 thẻ Mua / Bán.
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
      className="fixed inset-0 z-[150] overflow-hidden select-none"
    >
      {/* Lớp nền xanh ngọc lục bảo ReSkin mờ dần ở 4.5s–5.0s */}
      <div
        data-intro-anim="true"
        className="reskin-intro-bg absolute inset-0 bg-gradient-to-b from-[#173B2D] via-[#1B4332] to-[#122E23]"
      >
        {/* Ánh sáng dịu nhẹ tông kem – vàng champagne (radial-gradient thuần, không blur nặng) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 44%, rgba(52, 211, 153, 0.14) 0%, transparent 48%), radial-gradient(circle at 22% 20%, rgba(250, 249, 246, 0.08) 0%, transparent 40%), radial-gradient(circle at 80% 24%, rgba(253, 230, 138, 0.1) 0%, transparent 38%)',
          }}
        />

        {/* Nút nhỏ tinh tế "Bỏ qua" góc trên bên phải */}
        <button
          type="button"
          data-no-press="true"
          onClick={finishOnce}
          className="absolute right-4 top-4 z-30 rounded-full px-3 py-1.5 text-xs font-medium text-white/60 transition-colors hover:bg-white/10 hover:text-white sm:right-6 sm:top-6"
        >
          Bỏ qua
        </button>

        {/* Cụm thương hiệu ReSkin phía trên chính giữa (~18% từ mép trên giống logo mẫu) */}
        <header className="pointer-events-none absolute inset-x-0 top-[13%] z-20 flex justify-center sm:top-[17%]">
          <div className="inline-flex items-center gap-2.5">
            <span className="flex size-10 items-center justify-center rounded-xl bg-white/12 shadow-sm ring-1 ring-white/20 sm:size-11">
              <svg viewBox="0 0 24 24" className="size-5 sm:size-6" fill="none" aria-hidden="true">
                <path
                  d="M12 2.5c3.6 4.1 6 7.2 6 10.4A6 6 0 0 1 12 19a6 6 0 0 1-6-6.1c0-3.2 2.4-6.3 6-10.4Z"
                  fill="#FAF9F6"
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
            <span className="text-2xl font-extrabold tracking-tight text-[#FAF9F6] sm:text-3xl">
              Re<span className="text-[#B7E4C7]">Skin</span>
            </span>
          </div>
        </header>

        {/* Sân khấu trung tâm: Cụm dụng cụ mỹ phẩm 3D + Bong bóng thoại góc trên phải */}
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center px-4">
          <div className="relative flex items-center justify-center">
            {/* Bong bóng thoại màu trắng bo tròn có mũi nhọn nhỏ chỉ xuống dưới bên trái */}
            <div
              data-intro-anim="true"
              className="reskin-intro-bubble absolute -top-11 right-0 z-30 sm:-right-16 sm:-top-12 md:-right-24"
            >
              <div className="relative rounded-2xl bg-white px-4 py-2.5 shadow-xl ring-1 ring-[#FDE68A]/50 sm:px-5 sm:py-3">
                <p className="whitespace-nowrap text-sm font-bold tracking-tight text-[#1B4332] sm:text-lg">
                  Da tốt vì có Reskinn!!
                </p>
                {/* Mũi nhọn nhỏ chỉ xuống dưới bên trái hướng về cụm mỹ phẩm 3D */}
                <span
                  aria-hidden="true"
                  className="absolute -bottom-1.5 left-5 size-3.5 rotate-45 rounded-[2px] bg-white"
                />
              </div>
            </div>

            {/* Cụm dụng cụ mỹ phẩm 3D bay từ trái vào tâm -> nhịp 60Hz -> lướt ra mép phải */}
            <div
              data-intro-anim="true"
              className="reskin-intro-cluster relative w-[240px] sm:w-[320px] md:w-[350px]"
            >
              <div data-intro-anim="true" className="reskin-intro-float">
                <svg
                  viewBox="0 0 380 260"
                  className="h-auto w-full drop-shadow-[0_24px_26px_rgba(4,16,11,0.52)]"
                  fill="none"
                  aria-label="Minh họa 3D lọ tinh chất xanh ngọc, thỏi son vỏ vàng satin và hộp phấn nước ReSkin"
                >
                  <defs>
                    {/* Đổ bóng mềm mặt đáy */}
                    <radialGradient id="rsIntroShadow" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="#04120C" stopOpacity="0.68" />
                      <stop offset="100%" stopColor="#04120C" stopOpacity="0" />
                    </radialGradient>

                    {/* Thủy tinh xanh ngọc lục bảo 3D */}
                    <linearGradient id="rsIntroGlass" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#063B2C" />
                      <stop offset="22%" stopColor="#34D399" />
                      <stop offset="48%" stopColor="#10B981" />
                      <stop offset="78%" stopColor="#065F46" />
                      <stop offset="100%" stopColor="#042F24" />
                    </linearGradient>

                    {/* Tinh chất sáng trong thân chai */}
                    <linearGradient id="rsIntroLiquid" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#D1FAE5" stopOpacity="0.88" />
                      <stop offset="50%" stopColor="#34D399" stopOpacity="0.72" />
                      <stop offset="100%" stopColor="#047857" stopOpacity="0.92" />
                    </linearGradient>

                    {/* Kim loại vàng champagne satin */}
                    <linearGradient id="rsIntroGold" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#9A6B26" />
                      <stop offset="24%" stopColor="#FEF08A" />
                      <stop offset="50%" stopColor="#EAB308" />
                      <stop offset="78%" stopColor="#FEF9C3" />
                      <stop offset="100%" stopColor="#7C5318" />
                    </linearGradient>

                    {/* Kim loại vàng mặt trên */}
                    <linearGradient id="rsIntroGoldSoft" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#FEF3C7" />
                      <stop offset="55%" stopColor="#D99A2E" />
                      <stop offset="100%" stopColor="#926019" />
                    </linearGradient>

                    {/* Nắp cao su trắng ngà của ống nhỏ giọt */}
                    <linearGradient id="rsIntroBulb" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#CBD5E1" />
                      <stop offset="36%" stopColor="#FFFFFF" />
                      <stop offset="76%" stopColor="#E2E8F0" />
                      <stop offset="100%" stopColor="#94A3B8" />
                    </linearGradient>

                    {/* Đầu son màu hồng đất sang trọng (dusty rose) */}
                    <linearGradient id="rsIntroRoseLip" x1="0%" y1="0%" x2="100%" y2="15%">
                      <stop offset="0%" stopColor="#883948" />
                      <stop offset="35%" stopColor="#DC8696" />
                      <stop offset="68%" stopColor="#B85D6E" />
                      <stop offset="100%" stopColor="#6D2836" />
                    </linearGradient>

                    {/* Nắp cushion mở hé ngọc trai */}
                    <radialGradient id="rsIntroCushionLid" cx="35%" cy="30%" r="72%">
                      <stop offset="0%" stopColor="#FFFFFF" />
                      <stop offset="50%" stopColor="#ECFDF5" />
                      <stop offset="85%" stopColor="#A7F3D0" />
                      <stop offset="100%" stopColor="#34D399" />
                    </radialGradient>

                    {/* Phấn nền mịn bên trong cushion */}
                    <radialGradient id="rsIntroCushionPad" cx="45%" cy="40%" r="60%">
                      <stop offset="0%" stopColor="#FDE8D7" />
                      <stop offset="75%" stopColor="#E7C2A4" />
                      <stop offset="100%" stopColor="#C99B79" />
                    </radialGradient>

                    {/* Vệt phản chiếu thủy tinh dọc */}
                    <linearGradient id="rsIntroSheen" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.82" />
                      <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.06" />
                    </linearGradient>
                  </defs>

                  {/* Bóng đổ nền */}
                  <ellipse cx="190" cy="232" rx="134" ry="17" fill="url(#rsIntroShadow)" />

                  {/* Ánh sáng lấp lánh dịu mắt tông champagne */}
                  <g opacity="0.92">
                    <path
                      d="M52 84 L55 92 L63 95 L55 98 L52 106 L49 98 L41 95 L49 92 Z"
                      fill="#FDE68A"
                    />
                    <path
                      d="M326 62 L328.5 69 L335.5 71.5 L328.5 74 L326 81 L323.5 74 L316.5 71.5 L323.5 69 Z"
                      fill="#ECFDF5"
                    />
                    <circle cx="96" cy="54" r="2.8" fill="#B7E4C7" opacity="0.85" />
                    <circle cx="302" cy="198" r="2.5" fill="#FDE68A" opacity="0.8" />
                  </g>

                  {/* 3. HỘP PHẤN NƯỚC CUSHION TRÒN VIỀN VÀNG MỞ HÉ NẮP TINH TẾ PHÍA SAU (bên trái sau) */}
                  <g transform="translate(36, 98) rotate(-8 68 58)">
                    {/* Thân đế hộp cushion tròn viền vàng */}
                    <ellipse cx="68" cy="84" rx="58" ry="27" fill="#0B3B2B" />
                    <ellipse cx="68" cy="76" rx="59" ry="27" fill="url(#rsIntroGold)" />
                    {/* Lòng khay phấn nền lộ nhẹ khi nắp mở hé */}
                    <ellipse cx="68" cy="72" rx="52" ry="22" fill="#FAF9F6" />
                    <ellipse cx="68" cy="73" rx="40" ry="16" fill="url(#rsIntroCushionPad)" />
                    {/* Bản lề vàng tinh tế */}
                    <rect x="22" y="54" width="16" height="8" rx="3" fill="url(#rsIntroGold)" />
                    {/* Nắp tròn mở hé góc nhẹ 22 độ để lộ viền gương ánh vàng */}
                    <g transform="rotate(-22 28 58)">
                      <ellipse cx="70" cy="48" rx="58" ry="25" fill="url(#rsIntroGold)" />
                      <ellipse cx="70" cy="44" rx="55" ry="23" fill="url(#rsIntroCushionLid)" />
                      <ellipse
                        cx="70"
                        cy="44"
                        rx="43"
                        ry="17"
                        stroke="url(#rsIntroGoldSoft)"
                        strokeWidth="1.8"
                        fill="none"
                      />
                      <path
                        d="M36 37 C46 28 66 25 84 28"
                        stroke="#FFFFFF"
                        strokeWidth="3"
                        strokeLinecap="round"
                        opacity="0.78"
                      />
                    </g>
                  </g>

                  {/* 1. LỌ SERUM THỦY TINH XANH NGỌC LỤC BẢO ỐNG NHỎ GIỌT NẮP MẠ VÀNG (TRUNG TÂM) */}
                  <g transform="translate(132, 22)">
                    {/* Đầu bóp ống nhỏ giọt trắng ngà */}
                    <path
                      d="M44 18 C44 5 72 5 72 18 L74 44 L42 44 Z"
                      fill="url(#rsIntroBulb)"
                    />
                    {/* Cổ nắp mạ vàng ánh kim 3D */}
                    <rect x="34" y="42" width="48" height="21" rx="5" fill="url(#rsIntroGold)" />
                    <rect x="37" y="46" width="42" height="2.2" rx="1.1" fill="#FEF9C3" opacity="0.78" />
                    <rect x="37" y="57" width="42" height="1.5" rx="0.75" fill="#78350F" opacity="0.32" />

                    {/* Thân lọ thủy tinh xanh ngọc lục bảo */}
                    <path
                      d="M38 63 L78 63 C92 66 102 79 102 95 L102 184 C102 197 92 206 79 206 L37 206 C24 206 14 197 14 184 L14 95 C14 79 24 66 38 63 Z"
                      fill="url(#rsIntroGlass)"
                    />
                    {/* Mực tinh chất bên trong tạo chiều sâu thủy tinh */}
                    <path
                      d="M22 103 C22 94 29 90 38 90 L78 90 C87 90 94 94 94 103 L94 182 C94 191 87 197 79 197 L37 197 C29 197 22 191 22 182 Z"
                      fill="url(#rsIntroLiquid)"
                    />
                    {/* Ống nhỏ giọt thủy tinh mờ bên trong */}
                    <rect x="55" y="68" width="6" height="110" rx="3" fill="#FFFFFF" opacity="0.3" />

                    {/* Nhãn giấy kem sang trọng + biểu tượng lá ReSkin */}
                    <rect
                      x="24"
                      y="114"
                      width="68"
                      height="60"
                      rx="9"
                      fill="#FAF9F6"
                      fillOpacity="0.96"
                    />
                    <path
                      d="M58 126 C62 130.5 64.6 134 64.6 137.4 A6.6 6.6 0 0 1 58 144 A6.6 6.6 0 0 1 51.4 137.4 C51.4 134 54 130.5 58 126 Z"
                      fill="#1B4332"
                    />
                    <rect x="38" y="151" width="40" height="3.4" rx="1.7" fill="#1B4332" opacity="0.88" />
                    <rect x="44" y="159" width="28" height="2.4" rx="1.2" fill="#0F766E" opacity="0.62" />

                    {/* Vệt sáng phản chiếu thủy tinh dọc 2 bên */}
                    <rect x="20" y="76" width="10" height="118" rx="5" fill="url(#rsIntroSheen)" />
                    <rect x="89" y="82" width="4.5" height="104" rx="2.25" fill="#FFFFFF" opacity="0.28" />
                  </g>

                  {/* 2. THỎI SON CAO CẤP VỎ VÀNG SATIN NGHIÊNG GÓC 25° VỚI ĐẦU SON HỒNG ĐẤT */}
                  <g transform="translate(248, 56) rotate(25 34 86)">
                    {/* Đầu son cắt vát màu hồng đất sang trọng */}
                    <path
                      d="M21 50 L21 21 C21 9 43 3 47 14 L47 50 Z"
                      fill="url(#rsIntroRoseLip)"
                    />
                    {/* Mặt vát bắt sáng của thỏi son */}
                    <ellipse
                      cx="34"
                      cy="17"
                      rx="9.5"
                      ry="5"
                      transform="rotate(-24 34 17)"
                      fill="#F4B6C2"
                      opacity="0.58"
                    />
                    {/* Cổ trụ vàng satin */}
                    <rect x="18" y="50" width="32" height="30" rx="3" fill="url(#rsIntroGold)" />
                    <rect x="22" y="53" width="5" height="24" rx="2.5" fill="#FFFFFF" opacity="0.58" />
                    {/* Thân vỏ son vàng satin ánh kim có dải viền xanh rừng tinh tế */}
                    <rect x="13" y="80" width="42" height="86" rx="7" fill="url(#rsIntroGold)" />
                    <rect x="13" y="92" width="42" height="10" fill="#122E23" />
                    <rect x="13" y="156" width="42" height="6" rx="2" fill="#926019" opacity="0.55" />
                    {/* Vệt ánh sáng kim loại dọc thân son */}
                    <rect x="19" y="84" width="6.5" height="74" rx="3.25" fill="#FFFFFF" opacity="0.42" />
                  </g>
                </svg>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Chữ nền khổ lớn RESKIN đặt cố định sát mép dưới màn hình (tan nhẹ sau cùng ở 4.65s–5.0s) */}
      <div
        aria-hidden="true"
        data-intro-anim="true"
        className="reskin-intro-wordmark pointer-events-none absolute inset-x-0 bottom-0 z-10 overflow-hidden text-center"
      >
        <p
          className="whitespace-nowrap font-black uppercase leading-[0.88] tracking-[-0.04em] text-[#071811]/85"
          style={{
            fontSize: 'clamp(4.5rem, 16vw, 12rem)',
            transform: 'translateY(10%)',
          }}
        >
          RESKIN
        </p>
      </div>
    </div>
  );
}
