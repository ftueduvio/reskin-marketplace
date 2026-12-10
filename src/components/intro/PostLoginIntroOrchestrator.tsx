'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  INTRO_DONE_SESSION_KEY,
  INTRO_PENDING_SESSION_KEY,
  PLAY_INTRO_SESSION_KEY,
} from '@/lib/auth-storage';
import { ModeSelectionScreen } from './ModeSelectionScreen';
import { ReskinIntroSplash } from './ReskinIntroSplash';

type IntroStage = 'idle' | 'splash' | 'mode';

/**
 * Điều phối chuỗi mở đầu ngay sau khi Đăng nhập hoặc Tạo tài khoản tại `/auth`:
 * 1. Kiểm tra `sessionStorage.getItem('reskin_play_intro') === 'true'` TRƯỚC khi hiện màn hình 2 thẻ.
 * 2. Hiển thị `ReskinIntroSplash` toàn màn hình ở tầng `z-[150]` đúng 5.0 giây (5000ms).
 * 3. Xóa cờ `reskin_play_intro`, gỡ lớp hoạt ảnh và lộ mượt mà `ModeSelectionScreen` (`z-[140]`) bên dưới.
 * 4. Sau khi người dùng chọn "Mua mỹ phẩm" (vào `/`) hoặc "Bán mỹ phẩm" (sang `/sell`), đánh dấu `reskin_intro_done`
 *    để người dùng chuyển qua lại tự do giữa 2 chế độ trên Navbar mà không bị lặp hoạt ảnh.
 */
export function PostLoginIntroOrchestrator() {
  const pathname = usePathname();
  const router = useRouter();
  const [stage, setStage] = useState<IntroStage>('idle');

  useEffect(() => {
    if (pathname !== '/') return;
    try {
      const playIntro =
        window.sessionStorage.getItem(PLAY_INTRO_SESSION_KEY) === 'true' ||
        window.sessionStorage.getItem(INTRO_PENDING_SESSION_KEY) === 'true';
      const done = window.sessionStorage.getItem(INTRO_DONE_SESSION_KEY) === 'true';

      if (playIntro && !done) {
        setStage((current) => (current === 'idle' ? 'splash' : current));
      }
    } catch {
      // Bỏ qua nếu trình duyệt chặn sessionStorage
    }
  }, [pathname]);

  // Tải trước toàn bộ các tuyến đường chính ngay trong lúc đang phát hoạt ảnh mở đầu 5 giây
  useEffect(() => {
    if (stage !== 'splash') return;
    router.prefetch('/');
    router.prefetch('/sell');
    router.prefetch('/cabinet');
    router.prefetch('/saved');
    router.prefetch('/orders');
  }, [stage, router]);

  // Khóa cuộn trang nền khi đang hiển thị Hoạt ảnh 5s hoặc Màn hình chọn 2 chế độ
  useEffect(() => {
    if (stage === 'idle') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [stage]);

  const handleSplashComplete = useCallback(() => {
    try {
      window.sessionStorage.removeItem(PLAY_INTRO_SESSION_KEY);
      window.sessionStorage.removeItem(INTRO_PENDING_SESSION_KEY);
    } catch {
      // Bỏ qua
    }
    setStage('mode');
  }, []);

  const markIntroDone = useCallback(() => {
    try {
      window.sessionStorage.setItem(INTRO_DONE_SESSION_KEY, 'true');
      window.sessionStorage.removeItem(PLAY_INTRO_SESSION_KEY);
      window.sessionStorage.removeItem(INTRO_PENDING_SESSION_KEY);
    } catch {
      // Bỏ qua
    }
    setStage('idle');
  }, []);

  const handleSelectBuy = useCallback(() => {
    markIntroDone();
  }, [markIntroDone]);

  const handleSelectSell = useCallback(() => {
    markIntroDone();
    router.push('/sell');
  }, [markIntroDone, router]);

  if (stage === 'idle') return null;

  return (
    <>
      {/* Màn hình 2 thẻ đặt ở tầng z-[140] ngay bên dưới ReskinIntroSplash (z-[150])
          để đoạn 4.5s–5.0s mờ dần chuyển cảnh mượt mà tuyệt đối */}
      <ModeSelectionScreen
        onSelectBuy={handleSelectBuy}
        onSelectSell={handleSelectSell}
      />
      {stage === 'splash' && <ReskinIntroSplash onComplete={handleSplashComplete} />}
    </>
  );
}
