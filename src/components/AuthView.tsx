import React, { useEffect, useState } from 'react';
import {
  BellRing,
  CheckSquare,
  Clock,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User as UserIcon,
  Users,
} from 'lucide-react';
import {
  applyAuthPersistence,
  checkGoogleRedirectResult,
  isRunningInIframe,
  registerWithEmailPassword,
  resetPasswordByEmail,
  signInWithEmailPassword,
  signInWithGoogle,
  signInWithGoogleRedirect,
} from '../lib/firebase';
import { STUDIO_ASSETS } from '../types';
import { PWAInstallButton } from './PWAInstallButton';
import { SafeImage } from './SafeImage';

type AuthMode = 'login' | 'register' | 'reset';

function formatAuthErrorMessage(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  const msg = err instanceof Error ? err.message : '';

  if (code === 'auth/email-already-in-use') {
    return 'Email này đã có tài khoản. Hãy chuyển sang tab "Đăng nhập" hoặc dùng Quên mật khẩu.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Email hoặc mật khẩu chưa đúng. Vui lòng kiểm tra lại.';
  }
  if (code === 'auth/invalid-email') {
    return 'Địa chỉ email chưa đúng định dạng.';
  }
  if (code === 'auth/weak-password') {
    return 'Mật khẩu quá ngắn — cần ít nhất 6 ký tự.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Bạn thao tác quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Đăng nhập bằng Email/Mật khẩu chưa được bật trên Firebase Console (vào Authentication → Sign-in method → bật Email/Password).';
  }
  if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
    return 'Bạn đã đóng cửa sổ đăng nhập Google. Bấm lại để tiếp tục nhé.';
  }
  if (code === 'auth/cancelled-popup-request') {
    return 'Yêu cầu đăng nhập trước đó đã bị hủy. Vui lòng bấm đăng nhập lại.';
  }
  if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
    return 'Trình duyệt đang chặn cửa sổ bật lên. Hãy cho phép popup hoặc bấm "Đăng nhập toàn màn hình" bên dưới.';
  }
  if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    return `Tên miền "${host}" chưa được thêm vào Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  if (code === 'auth/network-request-failed') {
    return 'Không có kết nối mạng. Vui lòng kiểm tra Wi-Fi / 4G rồi thử lại.';
  }
  return 'Không thể đăng nhập lúc này. Vui lòng thử lại sau ít giây.';
}

export const AuthView: React.FC = () => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [rememberMe, setRememberMe] = useState<boolean>(() => {
    const saved = localStorage.getItem('kumo_remember_me');
    return saved !== '0';
  });
  const [loadingEmail, setLoadingEmail] = useState(false);
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const inIframe = isRunningInIframe();
  const busy = loadingEmail || loadingGoogle;

  useEffect(() => {
    let active = true;
    checkGoogleRedirectResult().catch((err) => {
      if (active) {
        setErrorMsg(formatAuthErrorMessage(err));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg('Vui lòng nhập địa chỉ email.');
      return;
    }

    if (mode === 'reset') {
      setLoadingEmail(true);
      try {
        await resetPasswordByEmail(cleanEmail);
        setInfoMsg(
          'Đã gửi link đặt lại mật khẩu vào email của bạn. Hãy kiểm tra Hộp thư đến (và mục Spam).'
        );
      } catch (err) {
        setErrorMsg(formatAuthErrorMessage(err));
      } finally {
        setLoadingEmail(false);
      }
      return;
    }

    if (password.length < 6) {
      setErrorMsg('Mật khẩu cần tối thiểu 6 ký tự.');
      return;
    }

    if (mode === 'register') {
      if (!displayName.trim()) {
        setErrorMsg('Vui lòng nhập tên hiển thị hoặc tên shop của bạn.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Mật khẩu nhập lại chưa khớp.');
        return;
      }
    }

    setLoadingEmail(true);
    try {
      if (mode === 'register') {
        await registerWithEmailPassword(displayName, cleanEmail, password, rememberMe);
      } else {
        await signInWithEmailPassword(cleanEmail, password, rememberMe);
      }
    } catch (err) {
      setErrorMsg(formatAuthErrorMessage(err));
    } finally {
      setLoadingEmail(false);
    }
  };

  const handleGoogleSignIn = async (forceAccountSelect = false) => {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoadingGoogle(true);
    try {
      await signInWithGoogle(rememberMe, { forceAccountSelect });
    } catch (err) {
      setErrorMsg(formatAuthErrorMessage(err));
    } finally {
      setLoadingGoogle(false);
    }
  };

  const handleGoogleRedirectSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoadingGoogle(true);
    try {
      await signInWithGoogleRedirect(rememberMe, { forceAccountSelect: true });
    } catch (err) {
      setErrorMsg(formatAuthErrorMessage(err));
      setLoadingGoogle(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex flex-col">
      {/* Top Bar Contract: 3 clean zones */}
      <header className="w-full max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8 border-b border-zinc-200/80 dark:border-zinc-800/80">
        <span className="font-display text-lg font-bold tracking-tight text-zinc-900 dark:text-white whitespace-nowrap shrink-0">
          Kumo Atelier
        </span>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-600 dark:text-zinc-400">
          <a
            href="#tinh-nang"
            className="hover:text-zinc-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Tính năng
          </a>
          <a
            href="#iphone-pwa"
            className="hover:text-zinc-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Cài trên iPhone
          </a>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <PWAInstallButton compact />
        </div>
      </header>

      {/* Main Split Hero */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-5 sm:px-8 py-8 lg:py-12 flex flex-col justify-center gap-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          {/* Left Column: Brand Value & Auth Panel */}
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-medium text-indigo-700 dark:text-indigo-400">
                Không gian quản lý Style Wig, Makeup &amp; Lịch Cosplay
              </p>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.5rem] font-bold tracking-tight text-zinc-900 dark:text-white leading-[1.15] [text-wrap:balance]">
                Sắp xếp đơn style wig, đếm ngược deadline và đồng bộ tiến độ team
              </h1>
              <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
                Tạo tài khoản mới hoặc đăng nhập bằng Google để quản lý đơn hàng, sổ khách quen, lịch Fes/Shoot và doanh thu riêng tư trên Firebase.
              </p>
            </div>

            {/* Unified Sign-In / Sign-Up Panel */}
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 space-y-4 max-w-md">
              {/* Mode Switcher */}
              {mode !== 'reset' ? (
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200/70 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      mode === 'login'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    Đăng nhập
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      mode === 'register'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    Đăng ký tài khoản
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                    Đặt lại mật khẩu
                  </p>
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    &larr; Quay lại đăng nhập
                  </button>
                </div>
              )}

              {/* Email / Password Form */}
              <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3">
                {mode === 'register' && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Tên hiển thị / Tên tiệm
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        maxLength={80}
                        autoComplete="name"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="VD: Minh Anh / Tiệm Wig Nhà Mây"
                        className="w-full min-h-[42px] pl-10 pr-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-600/30 focus:border-indigo-600"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      maxLength={160}
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="ban@example.com"
                      className="w-full min-h-[42px] pl-10 pr-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-600/30 focus:border-indigo-600"
                    />
                  </div>
                </div>

                {mode !== 'reset' && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Mật khẩu
                      </label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => switchMode('reset')}
                          className="text-[11px] font-medium text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          Quên mật khẩu?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Tối thiểu 6 ký tự"
                        className="w-full min-h-[42px] pl-10 pr-10 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-600/30 focus:border-indigo-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {mode === 'register' && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Nhập lại mật khẩu
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Nhập lại mật khẩu giống ở trên"
                        className="w-full min-h-[42px] pl-10 pr-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-600/30 focus:border-indigo-600"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-sm font-semibold px-4 transition-colors cursor-pointer"
                >
                  {loadingEmail && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {mode === 'register'
                      ? loadingEmail
                        ? 'Đang tạo tài khoản...'
                        : 'Tạo tài khoản mới'
                      : mode === 'reset'
                      ? loadingEmail
                        ? 'Đang gửi email...'
                        : 'Gửi link đặt lại mật khẩu'
                      : loadingEmail
                      ? 'Đang đăng nhập...'
                      : 'Đăng nhập bằng Email'}
                  </span>
                </button>
              </form>

              {errorMsg && (
                <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200/70 dark:border-red-900/50 rounded-xl px-3 py-2.5 leading-relaxed">
                  {errorMsg}
                </p>
              )}

              {infoMsg && (
                <p className="text-xs text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-900/50 rounded-xl px-3 py-2.5 leading-relaxed">
                  {infoMsg}
                </p>
              )}

              {/* Divider + Google Sign-In */}
              {mode !== 'reset' && (
                <>
                  <div className="relative flex items-center py-0.5">
                    <div className="flex-1 border-t border-zinc-200 dark:border-zinc-800" />
                    <span className="px-3 text-[11px] font-medium text-zinc-400">hoặc</span>
                    <div className="flex-1 border-t border-zinc-200 dark:border-zinc-800" />
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleGoogleSignIn(false)}
                    disabled={busy}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-3 rounded-xl border border-[#747775] dark:border-[#8E918F] bg-[#FFFFFF] dark:bg-[#131314] hover:bg-zinc-50 dark:hover:bg-zinc-900 disabled:opacity-60 text-[#1F1F1F] dark:text-[#E3E3E3] text-sm font-semibold px-4 transition-colors cursor-pointer"
                  >
                    {loadingGoogle ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                        />
                      </svg>
                    )}
                    <span>{loadingGoogle ? 'Đang kết nối Google...' : 'Tiếp tục với Google'}</span>
                  </button>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleGoogleSignIn(true)}
                      className="font-medium text-indigo-700 dark:text-indigo-400 hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      Chọn tài khoản Google khác
                    </button>
                    {!inIframe && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleGoogleRedirectSignIn()}
                        className="font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:underline disabled:opacity-50 cursor-pointer"
                      >
                        Đăng nhập Google toàn màn hình
                      </button>
                    )}
                  </div>
                </>
              )}

              {/* Remember me */}
              {mode !== 'reset' && (
                <label className="flex items-start gap-2.5 cursor-pointer select-none pt-1">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setRememberMe(next);
                      void applyAuthPersistence(next);
                    }}
                    className="mt-0.5 w-4 h-4 rounded border-zinc-300 dark:border-zinc-700 text-indigo-700 focus:ring-indigo-600"
                  />
                  <span className="text-xs text-zinc-600 dark:text-zinc-400 leading-snug">
                    Ghi nhớ đăng nhập trên thiết bị này
                  </span>
                </label>
              )}

              <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                <ShieldCheck className="w-4 h-4 text-zinc-400 shrink-0" />
                <span>Tài khoản mới khởi tạo sạch sẽ · Dữ liệu đồng bộ riêng tư trên Firebase</span>
              </div>
            </div>
          </div>

          {/* Right Column: Editorial Atelier Photograph */}
          <div className="lg:col-span-6 flex">
            <div className="relative w-full rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 min-h-[280px] lg:h-full">
              <SafeImage
                src={STUDIO_ASSETS.heroWorkbench}
                alt="Bàn làm việc style wig cosplay với đầu manơcanh, kéo tỉa tóc và bản phác thảo nhân vật"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
              <div className="absolute bottom-0 inset-x-0 p-6 text-white">
                <p className="text-xs text-zinc-200">
                  Quy trình chuẩn atelier · Style Wig · Makeup · Prop EVA
                </p>
                <p className="mt-1 font-display text-lg font-semibold leading-snug">
                  Mọi thông số vòng đầu, sổ khách quen, mẫu tin VietQR và đồng hồ đếm ngược gói gọn trong một màn hình.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width 4-Column Capability Strip */}
        <section
          id="tinh-nang"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pt-8 border-t border-zinc-200 dark:border-zinc-800"
        >
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-zinc-900 dark:text-zinc-100 font-semibold text-sm">
              <CheckSquare className="w-4 h-4 text-indigo-700 dark:text-indigo-400 shrink-0" />
              <span>Checklist &amp; Sổ khách quen</span>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Lưu vòng đầu, loại da, lens, lịch sử đơn và tự điền nhanh cho những lần khách đặt tiếp theo.
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-zinc-900 dark:text-zinc-100 font-semibold text-sm">
              <Clock className="w-4 h-4 text-indigo-700 dark:text-indigo-400 shrink-0" />
              <span>Đếm ngược &amp; Lịch iPhone</span>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Đồng hồ đếm ngược từng giây, xuất file lịch .ics vào Apple Calendar để báo thức ngay cả khi tắt máy.
            </p>
          </div>

          <div id="iphone-pwa" className="space-y-1.5">
            <div className="flex items-center gap-2 text-zinc-900 dark:text-zinc-100 font-semibold text-sm">
              <BellRing className="w-4 h-4 text-indigo-700 dark:text-indigo-400 shrink-0" />
              <span>Chấm đỏ trên icon iPhone</span>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Hỗ trợ cài PWA ra màn hình chính iPhone/macOS, tự cập nhật số đơn gấp lên biểu tượng ứng dụng.
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-zinc-900 dark:text-zinc-100 font-semibold text-sm">
              <Users className="w-4 h-4 text-indigo-700 dark:text-indigo-400 shrink-0" />
              <span>Doanh thu, VietQR &amp; Team</span>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Xuất bảng tính Excel/CSV theo tháng, tạo mẫu tin chốt đơn kèm mã VietQR và đồng bộ tiến độ nhóm.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
};
