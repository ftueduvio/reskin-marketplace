'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  BadgeCheck,
  Check,
  Eye,
  EyeOff,
  LoaderCircle,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import {
  signInAccountAction,
  syncLocalAuthSessionAction,
} from '@/actions/auth';
import type { RegisterApiResponse } from '@/app/api/auth/register/route';
import { translateSupabaseAuthError } from '@/lib/auth-errors';
import { createClient as createBrowserSupabase } from '@/lib/supabase/client';
import {
  computeInitials,
  evaluatePasswordStrength,
  isLocalEmailTaken,
  isLocalPhoneTaken,
  loginLocalUser,
  normalizePhone,
  registerLocalUser,
  setActiveLocalUser,
  validateEmail,
  validateFullName,
  validatePassword,
  validateVietnamPhone,
} from '@/lib/auth-storage';
import { clearQuizFlowState, setQuizFlowState } from '@/lib/skin-quiz-storage';
import { savePrimaryAccountSnapshot } from '@/lib/peer-account';
import { cn } from '@/lib/utils';

type AuthTab = 'register' | 'login';

interface AuthExperienceProps {
  readonly isSupabaseLive: boolean;
}

const VALUE_PILLARS = [
  {
    icon: Sparkles,
    title: 'Cá nhân hóa theo cơ địa da',
    description: 'Các sản phẩm trên Reskin được cá nhân hoá theo da của bạn!',
  },
  {
    icon: BadgeCheck,
    title: 'Kiểm chứng minh bạch',
    description: 'Cơ chế xác thực sản phẩm an toàn qua công nghệ hỗ trợ xử lý nhanh gọn!',
  },
  {
    icon: ShieldCheck,
    title: 'Đảm bảo tối đa an toàn giao dịch',
    description: 'Yên tâm nhận hàng và kiểm tra hàng hoá trong 24h trước khi quyết định thanh toán!',
  },
] as const;

export function AuthExperience({ isSupabaseLive }: AuthExperienceProps) {
  const router = useRouter();
  const [tab, setTab] = useState<AuthTab>('register');
  const [pending, startTransition] = useTransition();

  // Trạng thái biểu mẫu Tạo tài khoản
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [showRegisterPw, setShowRegisterPw] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [serverFieldError, setServerFieldError] = useState<{
    field?: 'email' | 'phone' | 'password';
    message: string;
  } | null>(null);

  // Trạng thái biểu mẫu Đăng nhập
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPw, setShowLoginPw] = useState(false);
  const [loginTouched, setLoginTouched] = useState<Record<string, boolean>>({});
  const [loginError, setLoginError] = useState<string | null>(null);

  const initialsPreview = useMemo(() => computeInitials(fullName), [fullName]);
  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);

  // Kiểm tra hợp lệ real-time cho tab Tạo tài khoản
  const registerErrors = useMemo(() => {
    const nameErr = validateFullName(fullName);
    let phoneErr = validateVietnamPhone(phone);
    if (!phoneErr && !isSupabaseLive && isLocalPhoneTaken(phone)) {
      phoneErr = 'Số điện thoại này đã được đăng ký cho tài khoản khác.';
    }
    let emailErr = validateEmail(email);
    if (!emailErr && !isSupabaseLive && isLocalEmailTaken(email)) {
      emailErr = 'Email này đã tồn tại. Vui lòng dùng email khác hoặc chuyển sang tab Đăng nhập.';
    }
    const passwordErr = validatePassword(password);
    const termsErr = agreedTerms
      ? null
      : 'Vui lòng xác nhận đồng ý Điều khoản sử dụng & Chính sách bảo mật ReSkin.';

    return {
      fullName: nameErr,
      phone: phoneErr,
      email: emailErr,
      password: passwordErr,
      terms: termsErr,
    };
  }, [fullName, phone, email, password, agreedTerms, isSupabaseLive]);

  const isRegisterValid =
    !registerErrors.fullName &&
    !registerErrors.phone &&
    !registerErrors.email &&
    !registerErrors.password &&
    !registerErrors.terms;

  const loginErrors = useMemo(() => {
    const idTrim = loginIdentifier.trim();
    let identifierErr: string | null = null;
    if (!idTrim) {
      identifierErr = isSupabaseLive
        ? 'Vui lòng nhập email đã đăng ký.'
        : 'Vui lòng nhập email hoặc số điện thoại đã đăng ký.';
    } else if (isSupabaseLive) {
      identifierErr = validateEmail(idTrim);
    } else if (!/^0\d{9}$/.test(normalizePhone(idTrim))) {
      identifierErr = validateEmail(idTrim);
    }
    return {
      identifier: identifierErr,
      password: validatePassword(loginPassword),
    };
  }, [loginIdentifier, loginPassword, isSupabaseLive]);

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setServerFieldError(null);
    setLoginError(null);
  };

  const handleRegisterSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setTouched({ fullName: true, phone: true, email: true, password: true, terms: true });
    setServerFieldError(null);

    if (!isRegisterValid || pending) return;

    const cleanName = fullName.trim();
    const cleanPhone = normalizePhone(phone);
    const cleanEmail = email.trim().toLowerCase();

    startTransition(async () => {
      // 1. Khi đã cấu hình Supabase: tạo tài khoản qua API server (email_confirm: true) để bỏ qua giới hạn gửi email,
      //    sau đó phía client gọi signInWithPassword để đăng nhập ngay lập tức.
      if (isSupabaseLive) {
        try {
          const response = await fetch('/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              fullName: cleanName,
              phone: cleanPhone,
              email: cleanEmail,
              password,
            }),
          });
          const payload = (await response.json()) as RegisterApiResponse;

          if (payload.ok) {
            // Đăng nhập ngay trên trình duyệt bằng signInWithPassword
            try {
              const supabaseBrowser = createBrowserSupabase();
              const { error: signInErr } = await supabaseBrowser.auth.signInWithPassword({
                email: cleanEmail,
                password,
              });
              if (signInErr) {
                setServerFieldError({
                  message: translateSupabaseAuthError(signInErr.message),
                });
                return;
              }
            } catch {
              // Dự phòng gọi signInAccountAction nếu browser client chưa sẵn sàng
              const fallbackSignIn = await signInAccountAction({ email: cleanEmail, password });
              if (!fallbackSignIn.ok && !fallbackSignIn.fallbackLocal) {
                setServerFieldError({ message: translateSupabaseAuthError(fallbackSignIn.error) });
                return;
              }
            }

            await syncLocalAuthSessionAction(payload.user);
            setActiveLocalUser(payload.user);
            savePrimaryAccountSnapshot(payload.user);
            clearQuizFlowState();
            router.push('/skin-quiz');
            router.refresh();
            return;
          }

          if (!payload.fallbackLocal) {
            setServerFieldError({
              field: payload.field ?? (/email/i.test(payload.error) ? 'email' : undefined),
              message: translateSupabaseAuthError(payload.error),
            });
            return;
          }
        } catch {
          // Không gọi được API mạng -> rơi xuống chế độ cục bộ
        }
      }

      // 2. Chế độ cục bộ: lưu vào localStorage (`reskin_users` + `reskin_active_user`) và đồng bộ cookie server
      const localRes = await registerLocalUser({
        fullName: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        password,
      });

      if (!localRes.ok) {
        setServerFieldError({ field: localRes.field, message: localRes.error });
        return;
      }

      await syncLocalAuthSessionAction(localRes.user);
      savePrimaryAccountSnapshot(localRes.user);
      clearQuizFlowState();
      router.push('/skin-quiz');
      router.refresh();
    });
  };

  const handleLoginSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoginTouched({ identifier: true, password: true });
    setLoginError(null);

    if (loginErrors.identifier || loginErrors.password || pending) return;

    const identifier = loginIdentifier.trim();

    startTransition(async () => {
      // 1. Thử đăng nhập Supabase Auth nếu đã cấu hình
      if (isSupabaseLive) {
        const serverRes = await signInAccountAction({
          email: identifier.toLowerCase(),
          password: loginPassword,
        });

        if (serverRes.ok) {
          setActiveLocalUser(serverRes.user);
          savePrimaryAccountSnapshot(serverRes.user);
          setQuizFlowState(serverRes.hasSkinId ? 'completed' : 'skipped');
          router.push('/');
          router.refresh();
          return;
        }

        if (!serverRes.fallbackLocal) {
          setLoginError(translateSupabaseAuthError(serverRes.error));
          return;
        }
      }

      // 2. Chế độ cục bộ: xác thực với `reskin_users` trong localStorage
      const localRes = await loginLocalUser({
        identifier,
        password: loginPassword,
      });

      if (!localRes.ok) {
        setLoginError(localRes.error);
        return;
      }

      await syncLocalAuthSessionAction(localRes.user);
      savePrimaryAccountSnapshot(localRes.user);
      // Đăng nhập thành công -> chuyển thẳng vào trang chủ /
      setQuizFlowState('skipped');
      router.push('/');
      router.refresh();
    });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-8 sm:px-6 lg:px-8">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-pop lg:grid-cols-[1.02fr_1fr]">
        {/* ================= CỘT TRÁI: NHẬN DIỆN THƯƠNG HIỆU RESKIN ================= */}
        <section className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-forest-950 via-forest-900 to-jade-800 p-7 text-white sm:p-10">
          {/* Vầng sáng xanh bạc hà nền mềm */}
          <div
            className="pointer-events-none absolute -right-20 -top-20 size-72 rounded-full bg-[#B7E4C7]/15 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-24 -left-16 size-72 rounded-full bg-jade-600/25 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative space-y-6">
            {/* Logo ReSkin */}
            <div className="inline-flex items-center gap-2.5">
              <span className="flex size-10 items-center justify-center rounded-xl bg-white/12 shadow-sm ring-1 ring-white/20 backdrop-blur-xs">
                <svg viewBox="0 0 24 24" className="size-5" fill="none" aria-hidden="true">
                  <path
                    d="M12 2.5c3.6 4.1 6 7.2 6 10.4A6 6 0 0 1 12 19a6 6 0 0 1-6-6.1c0-3.2 2.4-6.3 6-10.4Z"
                    fill="#B7E4C7"
                  />
                  <path
                    d="M12 7.5v11M12 12.5l3-2.2M12 15.2l-2.6-1.9"
                    stroke="#1b4332"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                  <circle cx="18.6" cy="5.4" r="1.6" fill="#5eead4" />
                </svg>
              </span>
              <span className="text-2xl font-extrabold tracking-tight text-white">
                Re<span className="text-[#B7E4C7]">Skin</span>
              </span>
            </div>

            <div>
              <p className="inline-flex items-center gap-1.5 rounded-full border border-[#B7E4C7]/30 bg-white/10 px-3 py-1 text-[11px] font-bold tracking-wide text-[#D8F3DC]">
                <Sparkles className="size-3.5 text-[#B7E4C7]" aria-hidden="true" />
                SKIN-TECH MARKETPLACE
              </p>
              <h1 className="mt-4 text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">
                Sàn pass mỹ phẩm hợp da, minh bạch
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-[#D8F3DC]/90">
                Một tài khoản duy nhất để vừa tìm mua mỹ phẩm hợp cơ địa da, vừa đăng bán những món không còn phù hợp.
              </p>
            </div>

            {/* 3 giá trị cốt lõi */}
            <ul className="space-y-3.5 pt-2">
              {VALUE_PILLARS.map((item) => {
                const Icon = item.icon;
                return (
                  <li
                    key={item.title}
                    className="flex items-start gap-3.5 rounded-2xl border border-white/12 bg-white/8 p-3.5 backdrop-blur-xs"
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#B7E4C7]/20 text-[#B7E4C7] ring-1 ring-[#B7E4C7]/30">
                      <Icon className="size-4.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white">{item.title}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-[#D8F3DC]/80">
                        {item.description}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <p className="relative mt-8 text-[11px] font-medium text-[#B7E4C7]/75">
            © 2026 ReSkin · Cộng đồng trao đổi mỹ phẩm an toàn & khoa học cho sinh viên
          </p>
        </section>

        {/* ================= CỘT PHẢI: BIỂU MẪU TẠO TÀI KHOẢN / ĐĂNG NHẬP ================= */}
        <section className="flex flex-col justify-center p-6 sm:p-9 lg:p-10">
          {/* 2 tab chuyển đổi mượt mà */}
          <div
            role="tablist"
            aria-label="Chọn hình thức xác thực"
            className="grid grid-cols-2 gap-1 rounded-2xl border border-slate-200/80 bg-slate-100/80 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'register'}
              onClick={() => switchTab('register')}
              className={cn(
                'rounded-xl py-2.5 text-sm font-bold transition',
                tab === 'register'
                  ? 'bg-white text-forest-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              )}
            >
              Tạo tài khoản
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'login'}
              onClick={() => switchTab('login')}
              className={cn(
                'rounded-xl py-2.5 text-sm font-bold transition',
                tab === 'login'
                  ? 'bg-white text-forest-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              )}
            >
              Đăng nhập
            </button>
          </div>

          {tab === 'register' ? (
            <form onSubmit={handleRegisterSubmit} noValidate className="mt-6 space-y-4 animate-fade-up">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-extrabold tracking-tight text-slate-900">
                    Bắt đầu với ReSkin
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Tạo tài khoản trong 30 giây, sau đó cá nhân hóa hồ sơ da của bạn.
                  </p>
                </div>
                <div
                  className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-forest-900 text-xs font-extrabold text-white shadow-xs"
                  title="Avatar hiển thị trên thanh điều hướng"
                >
                  {initialsPreview}
                </div>
              </div>

              {/* Họ và tên */}
              <div>
                <label htmlFor="auth-fullname" className="mb-1.5 block text-xs font-bold text-slate-700">
                  Họ và tên <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <User
                    className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-fullname"
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      setTouched((prev) => ({ ...prev, fullName: true }));
                    }}
                    onBlur={() => setTouched((prev) => ({ ...prev, fullName: true }))}
                    placeholder="Ví dụ: Nguyễn Lan Anh"
                    aria-invalid={Boolean(touched.fullName && registerErrors.fullName)}
                    className={cn(
                      'rs-input pl-10',
                      touched.fullName && registerErrors.fullName && 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15'
                    )}
                  />
                </div>
                {touched.fullName && registerErrors.fullName && (
                  <p role="alert" className="mt-1 text-xs font-medium text-rose-600">
                    {registerErrors.fullName}
                  </p>
                )}
              </div>

              {/* Số điện thoại */}
              <div>
                <label htmlFor="auth-phone" className="mb-1.5 block text-xs font-bold text-slate-700">
                  Số điện thoại <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Phone
                    className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-phone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      setTouched((prev) => ({ ...prev, phone: true }));
                      if (serverFieldError?.field === 'phone') setServerFieldError(null);
                    }}
                    onBlur={() => setTouched((prev) => ({ ...prev, phone: true }))}
                    placeholder="0912345678"
                    aria-invalid={Boolean(
                      (touched.phone && registerErrors.phone) || serverFieldError?.field === 'phone'
                    )}
                    className={cn(
                      'rs-input pl-10 tabular-nums',
                      ((touched.phone && registerErrors.phone) || serverFieldError?.field === 'phone') &&
                        'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15'
                    )}
                  />
                </div>
                {touched.phone && registerErrors.phone ? (
                  <p role="alert" className="mt-1 text-xs font-medium text-rose-600">
                    {registerErrors.phone}
                  </p>
                ) : serverFieldError?.field === 'phone' ? (
                  <p role="alert" className="mt-1 text-xs font-medium text-rose-600">
                    {serverFieldError.message}
                  </p>
                ) : null}
              </div>

              {/* Email */}
              <div>
                <label htmlFor="auth-email" className="mb-1.5 block text-xs font-bold text-slate-700">
                  Email <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setTouched((prev) => ({ ...prev, email: true }));
                      if (serverFieldError?.field === 'email') setServerFieldError(null);
                    }}
                    onBlur={() => setTouched((prev) => ({ ...prev, email: true }))}
                    placeholder="tenban@ftu.edu.vn"
                    aria-invalid={Boolean(
                      (touched.email && registerErrors.email) || serverFieldError?.field === 'email'
                    )}
                    className={cn(
                      'rs-input pl-10',
                      ((touched.email && registerErrors.email) || serverFieldError?.field === 'email') &&
                        'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15'
                    )}
                  />
                </div>
                {touched.email && registerErrors.email ? (
                  <p role="alert" className="mt-1 text-xs font-medium text-rose-600">
                    {registerErrors.email}
                  </p>
                ) : serverFieldError?.field === 'email' ? (
                  <p role="alert" className="mt-1 text-xs font-medium text-rose-600">
                    {serverFieldError.message}
                  </p>
                ) : null}
              </div>

              {/* Mật khẩu + nút ẩn/hiện + thanh độ mạnh */}
              <div>
                <label htmlFor="auth-password" className="mb-1.5 block text-xs font-bold text-slate-700">
                  Mật khẩu <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-password"
                    type={showRegisterPw ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setTouched((prev) => ({ ...prev, password: true }));
                    }}
                    onBlur={() => setTouched((prev) => ({ ...prev, password: true }))}
                    placeholder="Tối thiểu 6 ký tự"
                    aria-invalid={Boolean(touched.password && registerErrors.password)}
                    className={cn(
                      'rs-input pl-10 pr-11',
                      touched.password && registerErrors.password && 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15'
                    )}
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegisterPw((v) => !v)}
                    aria-label={showRegisterPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  >
                    {showRegisterPw ? (
                      <EyeOff className="size-4" aria-hidden="true" />
                    ) : (
                      <Eye className="size-4" aria-hidden="true" />
                    )}
                  </button>
                </div>

                {/* Thanh chỉ báo độ mạnh mật khẩu */}
                {password.length > 0 && (
                  <div className="mt-2 space-y-1">
                    <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
                      {[1, 2, 3, 4].map((level) => (
                        <span
                          key={level}
                          className={cn(
                            'h-1.5 rounded-full transition-colors',
                            strength.score >= level ? strength.barClass : 'bg-slate-200'
                          )}
                        />
                      ))}
                    </div>
                    <p className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">Độ mạnh mật khẩu</span>
                      <span className={cn('font-bold', strength.textClass)}>{strength.label}</span>
                    </p>
                  </div>
                )}

                {touched.password && registerErrors.password && (
                  <p role="alert" className="mt-1 text-xs font-medium text-rose-600">
                    {registerErrors.password}
                  </p>
                )}
              </div>

              {/* Checkbox Điều khoản sử dụng & Chính sách bảo mật */}
              <div>
                <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-slate-600">
                  <span className="relative mt-0.5 flex size-4.5 shrink-0 items-center justify-center">
                    <input
                      type="checkbox"
                      checked={agreedTerms}
                      onChange={(e) => {
                        setAgreedTerms(e.target.checked);
                        setTouched((prev) => ({ ...prev, terms: true }));
                      }}
                      className="peer sr-only"
                    />
                    <span
                      className={cn(
                        'flex size-4.5 items-center justify-center rounded-md border transition',
                        agreedTerms
                          ? 'border-forest-900 bg-forest-900 text-white'
                          : 'border-slate-300 bg-white peer-focus-visible:ring-2 peer-focus-visible:ring-jade-700/30'
                      )}
                    >
                      {agreedTerms && <Check className="size-3" aria-hidden="true" />}
                    </span>
                  </span>
                  <span>
                    Tôi đồng ý với{' '}
                    <span className="font-bold text-forest-900">Điều khoản sử dụng</span> và{' '}
                    <span className="font-bold text-forest-900">Chính sách bảo mật ReSkin</span>.
                  </span>
                </label>
                {touched.terms && registerErrors.terms && (
                  <p role="alert" className="mt-1 text-xs font-medium text-rose-600">
                    {registerErrors.terms}
                  </p>
                )}
              </div>

              {serverFieldError && !serverFieldError.field && (
                <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {serverFieldError.message}
                </p>
              )}

              <button
                type="submit"
                disabled={pending}
                className="rs-btn-primary h-11 w-full text-sm font-bold"
              >
                {pending ? (
                  <>
                    <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                    Đang tạo tài khoản…
                  </>
                ) : (
                  <>
                    Tạo tài khoản
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </>
                )}
              </button>

              <p className="text-center text-xs text-slate-500">
                Đã có tài khoản ReSkin?{' '}
                <button
                  type="button"
                  onClick={() => switchTab('login')}
                  className="font-bold text-jade-700 hover:text-forest-900"
                >
                  Đăng nhập ngay
                </button>
              </p>
            </form>
          ) : (
            <form onSubmit={handleLoginSubmit} noValidate className="mt-6 space-y-4 animate-fade-up">
              <div>
                <h2 className="text-xl font-extrabold tracking-tight text-slate-900">
                  Chào mừng quay lại ReSkin
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Đăng nhập để tiếp tục mua sắm hợp da, quản lý tủ đồ và ví bảo chứng Escrow.
                </p>
              </div>

              <div>
                <label htmlFor="login-id" className="mb-1.5 block text-xs font-bold text-slate-700">
                  {isSupabaseLive ? 'Email' : 'Email hoặc số điện thoại'}{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="login-id"
                    type="text"
                    autoComplete="username"
                    value={loginIdentifier}
                    onChange={(e) => {
                      setLoginIdentifier(e.target.value);
                      setLoginTouched((prev) => ({ ...prev, identifier: true }));
                      setLoginError(null);
                    }}
                    onBlur={() => setLoginTouched((prev) => ({ ...prev, identifier: true }))}
                    placeholder={isSupabaseLive ? 'tenban@ftu.edu.vn' : 'Email hoặc số điện thoại 10 số'}
                    aria-invalid={Boolean(loginTouched.identifier && loginErrors.identifier)}
                    className={cn(
                      'rs-input pl-10',
                      loginTouched.identifier &&
                        loginErrors.identifier &&
                        'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15'
                    )}
                  />
                </div>
                {loginTouched.identifier && loginErrors.identifier && (
                  <p role="alert" className="mt-1 text-xs font-medium text-rose-600">
                    {loginErrors.identifier}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="login-password" className="mb-1.5 block text-xs font-bold text-slate-700">
                  Mật khẩu <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="login-password"
                    type={showLoginPw ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(e) => {
                      setLoginPassword(e.target.value);
                      setLoginTouched((prev) => ({ ...prev, password: true }));
                      setLoginError(null);
                    }}
                    onBlur={() => setLoginTouched((prev) => ({ ...prev, password: true }))}
                    placeholder="Nhập mật khẩu của bạn"
                    aria-invalid={Boolean(loginTouched.password && loginErrors.password)}
                    className={cn(
                      'rs-input pl-10 pr-11',
                      loginTouched.password &&
                        loginErrors.password &&
                        'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15'
                    )}
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPw((v) => !v)}
                    aria-label={showLoginPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  >
                    {showLoginPw ? (
                      <EyeOff className="size-4" aria-hidden="true" />
                    ) : (
                      <Eye className="size-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {loginTouched.password && loginErrors.password && (
                  <p role="alert" className="mt-1 text-xs font-medium text-rose-600">
                    {loginErrors.password}
                  </p>
                )}
              </div>

              {loginError && (
                <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {loginError}
                </p>
              )}

              <button
                type="submit"
                disabled={pending}
                className="rs-btn-primary h-11 w-full text-sm font-bold"
              >
                {pending ? (
                  <>
                    <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                    Đang đăng nhập…
                  </>
                ) : (
                  <>
                    Đăng nhập
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </>
                )}
              </button>

              <p className="text-center text-xs text-slate-500">
                Chưa có tài khoản?{' '}
                <button
                  type="button"
                  onClick={() => switchTab('register')}
                  className="font-bold text-jade-700 hover:text-forest-900"
                >
                  Tạo tài khoản mới
                </button>
              </p>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
