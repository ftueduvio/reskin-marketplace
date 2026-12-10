'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  INTRO_DONE_SESSION_KEY,
  INTRO_PENDING_SESSION_KEY,
} from '@/lib/auth-storage';
import { ModeSelectionScreen } from './ModeSelectionScreen';
import { ReskinIntroSplash } from './ReskinIntroSplash';

type IntroStage = 'idle' | 'splash' | 'mode';

/**
 * Điều phối chuỗi mở đầu ngay sau khi người dùng Đăng nhập thành công:
 * 1. Giao diện 1: Hoạt ảnh 5 giây "Da tốt vì có Reskinn!!" (ReskinIntroSplash)
 * 2. Giao diện 2: Màn hình chọn 2 chế độ toàn màn hình ("Mua mỹ phẩm" / "Bán mỹ phẩm")
 * Sau khi chọn 1 trong 2 chế độ, đánh dấu `reskin_intro_done = 'true'` để người dùng
 * tự do chuyển qua lại giữa "Khám phá" (/) và "+ Đăng bán" (/sell) mà không bị lặp lại hoạt ảnh.
 */
export function PostLoginIntroOrchestrator() {
  const pathname = usePathname();
  const router = useRouter();
  const [stage, setStage] = useState<IntroStage>('idle');

  useEffect(() => {
    if (pathname !== '/') return;
    try {
      const pending = window.sessionStorage.getItem(INTRO_PENDING_SESSION_KEY) === 'true';
      const done = window.sessionStorage.getItem(INTRO_DONE_SESSION_KEY) === 'true';
      if (pending && !done) {
        setStage((current) => (current === 'idle' ? 'splash' : current));
      }
    } catch {
      // Bỏ qua nếu trình duyệt chặn sessionStorage
    }
  }, [pathname]);

  // Khóa cuộn trang nền trong khi hiển thị Hoạt ảnh 5s hoặc Màn hình chọn chế độ
  useEffect(() => {
    if (stage === 'idle') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [stage]);

  const handleSplashComplete = useCallback(() => {
    setStage('mode');
  }, []);

  const markIntroDone = useCallback(() => {
    try {
      window.sessionStorage.setItem(INTRO_DONE_SESSION_KEY, 'true');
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
      {/* Gắn ModeSelectionScreen ở lớp z-[90] ngay bên dưới ReskinIntroSplash (z-[100])
          để đoạn chuyển cảnh 4.7s–5.0s mờ dần mượt mà lộ ra Giao diện 2 không chớp khung hình */}
      <ModeSelectionScreen
        onSelectBuy={handleSelectBuy}
        onSelectSell={handleSelectSell}
      />
      {stage === 'splash' && <ReskinIntroSplash onComplete={handleSplashComplete} />}
    </>
  );
}
