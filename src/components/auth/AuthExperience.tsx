'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  BadgeCheck,
  Check,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import type { InstantLoginApiResponse } from '@/app/api/auth/instant-login/route';
import {
  INTRO_DONE_SESSION_KEY,
  INTRO_PENDING_SESSION_KEY,
  PLAY_INTRO_SESSION_KEY,
  computeInitials,
  deriveDisplayName,
  evaluatePasswordStrength,
  isLocalEmailTaken,
  isLocalPhoneTaken,
  normalizeLoginEmail,
  normalizePhone,
  notifyReskinDataSync,
  setActiveLocalUser,
  toDeterministicUuid,
  validateEmail,
  validateFullName,
  validatePassword,
  validateVietnamPhone,
  type ActiveAuthUser,
} from '@/lib/auth-storage';
import { setQuizFlowState } from '@/lib/skin-quiz-storage';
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
    return {
      identifier: idTrim ? null : 'Vui lòng nhập tài khoản hoặc email.',
      password: loginPassword.length > 0 ? null : 'Vui lòng nhập mật khẩu.',
    };
  }, [loginIdentifier, loginPassword]);

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setServerFieldError(null);
    setLoginError(null);
  };

  const triggerPostLoginIntro = () => {
    try {
      window.sessionStorage.setItem(PLAY_INTRO_SESSION_KEY, 'true');
      window.sessionStorage.setItem(INTRO_PENDING_SESSION_KEY, 'true');
      window.sessionStorage.removeItem(INTRO_DONE_SESSION_KEY);
    } catch {
      // Bỏ qua nếu trình duyệt chặn sessionStorage
    }
  };

  /**
   * Đồng bộ ngầm với Supabase ở chế độ keepalive (không chặn chuyển trang 0ms).
   * Khi có phản hồi thật (UUID gốc, số dư ví thật, hồ sơ Supabase), tự cập nhật lại bộ nhớ đệm & Context.
   */
  const fireBackgroundSupabaseSync = (payload: {
    identifier: string;
    password: string;
    fullName?: string;
    phone?: string;
  }) => {
    void fetch('/api/auth/instant-login', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then((res) => (res.ok ? (res.json() as Promise<InstantLoginApiResponse>) : null))
      .then((data) => {
        if (data?.ok) {
          setActiveLocalUser(data.user);
          notifyReskinDataSync();
        }
      })
      .catch(() => {
        // Mạng yếu/offline: phiên cục bộ UUID chuẩn vẫn vận hành hoàn hảo
      });
  };

  /** Đăng ký tức thì 0ms (Local-First) + đồng bộ ngầm với Supabase */
  const handleRegisterSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setTouched({ fullName: true, phone: true, email: true, password: true, terms: true });
    setServerFieldError(null);

    if (!isRegisterValid) return;

    const cleanName = fullName.trim();
    const cleanPhone = normalizePhone(phone);
    const cleanEmail = normalizeLoginEmail(email);

    // 1. Khởi tạo ngay phiên cục bộ 0ms với UUID v4 tất định chuẩn RFC 4122
    const instantUser: ActiveAuthUser = {
      id: toDeterministicUuid(cleanEmail),
      fullName: cleanName,
      phone: cleanPhone,
      email: cleanEmail,
      initials: computeInitials(cleanName),
      mode: 'local',
    };
    setActiveLocalUser(instantUser);
    setQuizFlowState('skipped');
    triggerPostLoginIntro();

    // 2. Đồng bộ ngầm tạo tài khoản thật lên Supabase (keepalive: true)
    fireBackgroundSupabaseSync({
      identifier: cleanEmail,
      password,
      fullName: cleanName,
      phone: cleanPhone,
    });

    // 3. Chuyển trang tức thì (< 50ms) sang / để phát ngay hoạt ảnh 5 giây
    router.replace('/');
  };

  /** Đăng nhập tức thì 0ms (Local-First) — không chặn sai mật khẩu, không chờ mạng */
  const handleLoginSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoginTouched({ identifier: true, password: true });
    setLoginError(null);

    if (loginErrors.identifier || loginErrors.password) return;

    const identifier = loginIdentifier.trim();
    const normalizedEmail = normalizeLoginEmail(identifier);
    const displayName = deriveDisplayName(identifier);
    const phoneGuess = /^0\d{9}$/.test(normalizePhone(identifier))
      ? normalizePhone(identifier)
      : '';

    // 1. Tạo ngay UUID v4 tất định từ email, lưu localStorage + document.cookie trong 0ms
    const instantUser: ActiveAuthUser = {
      id: toDeterministicUuid(normalizedEmail),
      fullName: displayName,
      phone: phoneGuess,
      email: normalizedEmail,
      initials: computeInitials(displayName),
      mode: 'local',
    };
    setActiveLocalUser(instantUser);
    setQuizFlowState('completed');
    triggerPostLoginIntro();

    // 2. Đồng bộ ngầm với Supabase (keepalive: true) để lấy UUID thật, số dư ví thật & lịch sử đơn
    fireBackgroundSupabaseSync({
      identifier,
      password: loginPassword,
    });

    // 3. Chuyển hướng tức thì (< 50ms) về / để phát ngay hoạt ảnh mở đầu 5 giây
    router.replace('/');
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
              <h1 className="text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">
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
                    placeholder="Nhập họ và tên của bạn"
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
                className="rs-btn-primary h-11 w-full text-sm font-bold"
              >
                Tạo tài khoản
                <ArrowRight className="size-4" aria-hidden="true" />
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
                  Đăng nhập để tiếp tục mua sắm hợp da, quản lý tủ đồ và Ví bảo chứng.
                </p>
              </div>

              <div>
                <label htmlFor="login-id" className="mb-1.5 block text-xs font-bold text-slate-700">
                  Tài khoản / Email <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="login-id"
                    type="text"
                    autoComplete="email"
                    value={loginIdentifier}
                    onChange={(e) => {
                      setLoginIdentifier(e.target.value);
                      setLoginTouched((prev) => ({ ...prev, identifier: true }));
                      setLoginError(null);
                    }}
                    onBlur={() => setLoginTouched((prev) => ({ ...prev, identifier: true }))}
                    placeholder="Nhập email hoặc tên tài khoản"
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
                className="rs-btn-primary h-11 w-full text-sm font-bold"
              >
                Đăng nhập
                <ArrowRight className="size-4" aria-hidden="true" />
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
