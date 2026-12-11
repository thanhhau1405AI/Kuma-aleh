import React, { useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="min-h-[40px] inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
        <span>{compact ? 'Cài App' : 'Cài ứng dụng'}</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowIOSGuide(true)}
        className="min-h-[40px] inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Smartphone className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
        <span>{isIOS ? 'Cài trên iPhone' : compact ? 'Cài iPhone' : 'Cài lên iPhone / Máy tính'}</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                  Cài Kumo Atelier lên Màn hình chính
                </h3>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                  Mở toàn màn hình như ứng dụng thật và nhận chấm đỏ số deadline trên icon iPhone.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Đóng hướng dẫn"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-sm text-zinc-700 dark:text-zinc-300">
              <div className="flex items-start gap-3 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/60">
                <span className="font-mono text-xs font-semibold text-indigo-700 dark:text-indigo-400 mt-0.5">
                  01
                </span>
                <div>
                  <p className="font-medium text-zinc-900 dark:text-zinc-100">
                    Trên iPhone (Safari iOS 16.4+)
                  </p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5 leading-relaxed">
                    Nhấn biểu tượng <Share className="inline w-3.5 h-3.5 mx-0.5" /> <strong>Chia sẻ</strong> ở thanh dưới cùng Safari, chọn <strong>Thêm vào MH chính (Add to Home Screen)</strong>, sau đó mở app từ icon mới để bật thông báo &amp; số badge đỏ.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/60">
                <span className="font-mono text-xs font-semibold text-indigo-700 dark:text-indigo-400 mt-0.5">
                  02
                </span>
                <div>
                  <p className="font-medium text-zinc-900 dark:text-zinc-100">
                    Trên máy tính (Chrome / Edge / Safari macOS)
                  </p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5 leading-relaxed">
                    Nhấn biểu tượng <strong>Cài đặt ứng dụng</strong> trên thanh địa chỉ trình duyệt hoặc menu Tệp &rarr; Thêm vào Dock (macOS) để hiển thị số thông báo trên icon Dock/Taskbar.
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-sm font-medium transition-colors cursor-pointer"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Đang ngoại tuyến — Dữ liệu sẽ tự đồng bộ khi có mạng</span>
    </div>
  );
};
