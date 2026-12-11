import React, { useState } from 'react';
import {
  BellRing,
  CheckSquare,
  Clock,
  Images,
  Loader2,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';
import { STUDIO_ASSETS } from '../types';
import { PWAInstallButton } from './PWAInstallButton';
import { SafeImage } from './SafeImage';

export const AuthView: React.FC = () => {
  const [rememberMe, setRememberMe] = useState<boolean>(() => {
    const saved = localStorage.getItem('kumo_remember_me');
    return saved !== '0';
  });
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSignIn = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      await signInWithGoogle(rememberMe);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed-by-user')) {
        setErrorMsg('Bạn đã đóng cửa sổ đăng nhập Google. Vui lòng thử lại.');
      } else if (msg.includes('popup-blocked')) {
        setErrorMsg('Trình duyệt đang chặn cửa sổ bật lên. Hãy cho phép popup rồi thử lại.');
      } else {
        setErrorMsg('Không thể đăng nhập lúc này. Vui lòng kiểm tra kết nối mạng và thử lại.');
      }
    } finally {
      setLoading(false);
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
          <a href="#tinh-nang" className="hover:text-zinc-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
            Tính năng
          </a>
          <a href="#iphone-pwa" className="hover:text-zinc-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
            Cài trên iPhone
          </a>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <PWAInstallButton compact />
        </div>
      </header>

      {/* Main Split Hero */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-5 sm:px-8 py-10 lg:py-16 flex flex-col justify-center gap-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          {/* Left Column: Brand Value & Google Sign-In */}
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-medium text-indigo-700 dark:text-indigo-400">
                Không gian quản lý Style Wig, Makeup &amp; Lịch Cosplay
              </p>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.65rem] font-bold tracking-tight text-zinc-900 dark:text-white leading-[1.15] [text-wrap:balance]">
                Sắp xếp đơn style wig, đếm ngược deadline và đồng bộ tiến độ team
              </h1>
              <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
                Đồng bộ công việc và lịch Fes/Shoot trên Firebase, lưu trữ ảnh mẫu siêu nhanh ngay trên thiết bị của bạn và nhận cảnh báo deadline trực tiếp trên máy tính lẫn iPhone.
              </p>
            </div>

            {/* Sign-In Panel */}
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4 max-w-md">
              <button
                type="button"
                onClick={() => void handleSignIn()}
                disabled={loading}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-3 rounded-xl border border-[#747775] dark:border-[#8E918F] bg-[#FFFFFF] dark:bg-[#131314] hover:bg-zinc-50 dark:hover:bg-zinc-900 disabled:opacity-60 text-[#1F1F1F] dark:text-[#E3E3E3] text-sm font-semibold px-5 py-3 transition-colors cursor-pointer"
              >
                {loading ? (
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
                <span>{loading ? 'Đang đăng nhập Google...' : 'Đăng nhập bằng Google'}</span>
              </button>

              <label className="flex items-start gap-3 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-zinc-300 dark:border-zinc-700 text-indigo-700 focus:ring-indigo-600"
                />
                <span className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  <strong className="font-medium text-zinc-900 dark:text-zinc-200">
                    Ghi nhớ đăng nhập trên thiết bị này
                  </strong>
                  <br />
                  Tự động giữ phiên làm việc trên máy tính hoặc iPhone; bỏ chọn nếu dùng máy công cộng.
                </span>
              </label>

              {errorMsg && (
                <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 rounded-lg px-3 py-2">
                  {errorMsg}
                </p>
              )}

              <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                <ShieldCheck className="w-4 h-4 text-zinc-400 shrink-0" />
                <span>Đăng nhập Google nhanh chóng · Dữ liệu đồng bộ riêng tư trên Firebase</span>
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
                  Quy trình chuẩn atelier · Style Wig · Trang phục · Prop EVA
                </p>
                <p className="mt-1 font-display text-lg font-semibold leading-snug">
                  Mọi thông số vòng đầu, ảnh mẫu WIP và đồng hồ đếm ngược gói gọn trong một màn hình.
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
              <span>Checklist &amp; Note theo nghề</span>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Mẫu quy trình style wig, ghi chú vòng đầu, chất tóc, tiền cọc và đồng hồ bấm giờ thực tế.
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
              <span>Kho ảnh &amp; Chia sẻ Team</span>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Lưu ảnh mẫu gốc / WIP, mời đồng đội bằng mã 6 ký tự và gửi nhanh báo cáo tiến độ qua Zalo/Messenger.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
};
