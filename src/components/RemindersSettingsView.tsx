import React from 'react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  ExternalLink,
  HardDrive,
  LogOut,
  Moon,
  Share,
  Smartphone,
  Sun,
} from 'lucide-react';
import type { CosplayTask, UserProfile } from '../types';
import { KUMO_DRIVE_FOLDER_NAME } from '../lib/googleDriveService';
import { formatDateTimeVN, getCountdown } from '../lib/utils';
import { GoogleDriveConnectButton } from './GoogleDriveConnectButton';
import { PWAInstallButton } from './PWAInstallButton';

interface RemindersSettingsViewProps {
  profile: UserProfile | null;
  urgentTasks: CosplayTask[];
  urgentCount: number;
  permission: NotificationPermission | 'unsupported';
  badgeSupported: boolean;
  driveConnected: boolean;
  nowMs: number;
  onRequestPermission: () => Promise<NotificationPermission | 'unsupported'>;
  onSendTestNotification: () => Promise<boolean>;
  onUpdatePrefs: (
    updates: Partial<Pick<UserProfile, 'notifyBeforeHours' | 'enableBrowserAlerts' | 'theme'>>
  ) => Promise<void>;
  onSelectTask: (task: CosplayTask) => void;
  onSignOut: () => Promise<void>;
  onToast: (msg: string) => void;
}

export const RemindersSettingsView: React.FC<RemindersSettingsViewProps> = ({
  profile,
  urgentTasks,
  urgentCount,
  permission,
  badgeSupported,
  driveConnected,
  nowMs,
  onRequestPermission,
  onSendTestNotification,
  onUpdatePrefs,
  onSelectTask,
  onSignOut,
  onToast,
}) => {
  const rememberMeEnabled = localStorage.getItem('kumo_remember_me') !== '0';

  const permissionLabel =
    permission === 'granted'
      ? 'Đã cấp quyền thông báo'
      : permission === 'denied'
      ? 'Đang bị chặn trong cài đặt trình duyệt'
      : permission === 'unsupported'
      ? 'Trình duyệt hiện tại chưa hỗ trợ (hãy cài ra Màn hình chính trên iPhone)'
      : 'Chưa cấp quyền';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
          Nhắc nhở, Thông báo &amp; Cài đặt
        </h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Quản lý cảnh báo deadline, hiển thị chấm đỏ trên biểu tượng ứng dụng iPhone/máy tính và tùy chỉnh giao diện.
        </p>
      </div>

      {/* Upcoming Reminders List */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Cảnh báo đang kích hoạt ({urgentCount})
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Các đơn quá hạn hoặc đã bước vào khung giờ nhắc trước deadline. Số này tự động hiện lên icon ứng dụng (Badge).
            </p>
          </div>
          <span className="font-mono text-xs font-semibold text-indigo-700 dark:text-indigo-400">
            Badge icon: {urgentCount}
          </span>
        </div>

        {urgentTasks.length === 0 ? (
          <div className="py-4 flex items-center gap-2.5 text-sm text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Hiện không có công việc nào sắp chạm mốc nhắc nhở.</span>
          </div>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {urgentTasks.map((task) => {
              const cd = getCountdown(task.deadline, task.status, nowMs);
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => onSelectTask(task)}
                  className="w-full py-3 flex items-center justify-between gap-4 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/40 rounded-lg px-2 -mx-2 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {task.title}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Hạn: {formatDateTimeVN(task.deadline)} · Nhắc trước {task.reminderHoursBefore} giờ
                    </p>
                  </div>
                  <span
                    className={`font-mono text-xs font-semibold shrink-0 ${
                      cd.isOverdue
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {cd.compactLabel}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Notification & iPhone Icon Badge Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <BellRing className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Thông báo &amp; Chấm đỏ trên icon (App Badge)
            </h2>
          </div>

          <div className="space-y-2 text-xs text-zinc-600 dark:text-zinc-400">
            <p>
              Trạng thái quyền thông báo:{' '}
              <strong className="text-zinc-900 dark:text-zinc-100">{permissionLabel}</strong>
            </p>
            <p>
              App Icon Badge API:{' '}
              <strong className="text-zinc-900 dark:text-zinc-100">
                {badgeSupported
                  ? 'Được hỗ trợ — đang đồng bộ trực tiếp lên icon'
                  : 'Đang dùng chế độ dự phòng trên tiêu đề tab trình duyệt'}
              </strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {permission !== 'granted' && permission !== 'unsupported' && (
              <button
                type="button"
                onClick={async () => {
                  const res = await onRequestPermission();
                  if (res === 'granted') {
                    onToast('Đã bật quyền thông báo thành công!');
                  } else {
                    onToast('Quyền thông báo chưa được cấp. Hãy kiểm tra cài đặt trình duyệt.');
                  }
                }}
                className="min-h-[42px] px-4 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5" />
                Cho phép gửi thông báo
              </button>
            )}

            <button
              type="button"
              onClick={async () => {
                const ok = await onSendTestNotification();
                onToast(
                  ok
                    ? 'Đã gửi thông báo thử nghiệm!'
                    : 'Hãy cấp quyền thông báo hoặc mở từ ứng dụng đã cài trên Màn hình chính.'
                );
              }}
              className="min-h-[42px] px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-100 cursor-pointer"
            >
              Gửi thử thông báo
            </button>

            <PWAInstallButton />
          </div>

          <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                  Mốc nhắc mặc định cho đơn mới
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Áp dụng sẵn mỗi khi bạn tạo công việc style wig mới
                </p>
              </div>
              <select
                value={profile?.notifyBeforeHours || 24}
                onChange={(e) =>
                  void onUpdatePrefs({ notifyBeforeHours: Number(e.target.value) }).then(() =>
                    onToast('Đã lưu mốc nhắc mặc định.')
                  )
                }
                className="min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-xs text-zinc-900 dark:text-zinc-100"
              >
                <option value={6}>Trước 6 giờ</option>
                <option value={12}>Trước 12 giờ</option>
                <option value={24}>Trước 24 giờ</option>
                <option value={48}>Trước 48 giờ</option>
                <option value={72}>Trước 72 giờ</option>
              </select>
            </div>

            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                  Tự động bật cảnh báo khi mở ứng dụng
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Thông báo ngay khi có đơn bước vào khung giờ gần deadline
                </p>
              </div>
              <input
                type="checkbox"
                checked={profile?.enableBrowserAlerts ?? true}
                onChange={(e) =>
                  void onUpdatePrefs({ enableBrowserAlerts: e.target.checked }).then(() =>
                    onToast('Đã lưu cài đặt cảnh báo.')
                  )
                }
                className="w-4 h-4 rounded border-zinc-300 dark:border-zinc-700 text-indigo-700"
              />
            </label>
          </div>
        </div>

        {/* iPhone Setup Guide & Appearance / Account */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Hướng dẫn nhận thông báo &amp; chấm đỏ trên iPhone
              </h2>
            </div>
            <ol className="space-y-2 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed list-decimal list-inside">
              <li>
                Mở trang web này bằng <strong>Safari</strong> trên iPhone (iOS 16.4 trở lên).
              </li>
              <li>
                Nhấn nút <Share className="inline w-3.5 h-3.5 mx-0.5" /> <strong>Chia sẻ</strong> &rarr; chọn <strong>Thêm vào MH chính (Add to Home Screen)</strong>.
              </li>
              <li>
                Mở <strong>KumoAtelier</strong> từ màn hình chính iPhone, sau đó bấm <strong>Cho phép gửi thông báo</strong> ở bên cạnh để hiện số deadline đỏ ngay trên biểu tượng app.
              </li>
              <li>
                Mẹo thêm: Trong từng đơn wig, nhấn <strong>Thêm vào Lịch iPhone</strong> để tạo báo thức hệ thống của Apple Calendar ngay cả khi không mở mạng.
              </li>
            </ol>
          </div>

          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Giao diện Sáng / Tối
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Tự động đồng bộ trên tài khoản Firebase của bạn
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-800">
                <button
                  type="button"
                  onClick={() => void onUpdatePrefs({ theme: 'light' })}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                    (profile?.theme || 'light') === 'light'
                      ? 'bg-white text-zinc-900 shadow-xs'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  Sáng
                </button>
                <button
                  type="button"
                  onClick={() => void onUpdatePrefs({ theme: 'dark' })}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                    profile?.theme === 'dark'
                      ? 'bg-zinc-900 text-white shadow-xs'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" />
                  Tối
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400 shrink-0" />
                  <span>Google Drive cá nhân (Lưu ảnh mẫu)</span>
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {driveConnected
                    ? `Đang kết nối · Thư mục "${KUMO_DRIVE_FOLDER_NAME}"`
                    : 'Chưa kết nối phiên này · Nhấn kết nối để xem và tải ảnh gốc lên Drive cá nhân'}
                </p>
              </div>

              {driveConnected ? (
                <a
                  href="https://drive.google.com/drive/my-drive"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[38px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-100 inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
                >
                  <span>Mở Drive</span>
                  <ExternalLink className="w-3.5 h-3.5 text-zinc-500" />
                </a>
              ) : (
                <GoogleDriveConnectButton
                  compact
                  onConnected={() => onToast('Đã kết nối Google Drive cá nhân!')}
                  onError={(msg) => onToast(msg)}
                />
              )}
            </div>

            <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                  {profile?.displayName} ({profile?.email})
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Trạng thái đăng nhập: {rememberMeEnabled ? 'Đang ghi nhớ trên thiết bị này' : 'Chỉ lưu phiên hiện tại'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => void onSignOut()}
                className="min-h-[40px] px-4 rounded-xl border border-red-200 dark:border-red-900/60 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Đăng xuất
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
