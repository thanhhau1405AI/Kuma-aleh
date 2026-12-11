import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  Download,
  FileText,
  HardDrive,
  LogOut,
  Moon,
  QrCode,
  Save,
  Share,
  Smartphone,
  Sun,
  Upload,
} from 'lucide-react';
import type { CosplayTask, UserProfile } from '../types';
import { VIETQR_BANKS } from '../types';
import {
  exportLocalImagesBackup,
  formatBytesVN,
  getLocalVaultStats,
  importLocalImagesBackup,
  subscribeLocalVault,
  type LocalVaultStats,
} from '../lib/localImageVault';
import { buildVietQRUrl, formatDateTimeVN, getCountdown } from '../lib/utils';
import { PWAInstallButton } from './PWAInstallButton';

interface RemindersSettingsViewProps {
  profile: UserProfile | null;
  urgentTasks: CosplayTask[];
  urgentCount: number;
  permission: NotificationPermission | 'unsupported';
  badgeSupported: boolean;
  nowMs: number;
  onRequestPermission: () => Promise<NotificationPermission | 'unsupported'>;
  onSendTestNotification: () => Promise<boolean>;
  onUpdatePrefs: (
    updates: Partial<
      Pick<
        UserProfile,
        | 'notifyBeforeHours'
        | 'enableBrowserAlerts'
        | 'theme'
        | 'bankId'
        | 'bankAccount'
        | 'bankOwner'
        | 'studioDisplayName'
        | 'confirmTemplateNote'
      >
    >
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
  nowMs,
  onRequestPermission,
  onSendTestNotification,
  onUpdatePrefs,
  onSelectTask,
  onSignOut,
  onToast,
}) => {
  const rememberMeEnabled = localStorage.getItem('kumo_remember_me') !== '0';
  const [vaultStats, setVaultStats] = useState<LocalVaultStats>({ count: 0, totalBytes: 0 });
  const [busyTransfer, setBusyTransfer] = useState(false);
  const importFileRef = useRef<HTMLInputElement | null>(null);

  // Payment / VietQR & Message Template preferences
  const [studioDisplayName, setStudioDisplayName] = useState(profile?.studioDisplayName || '');
  const [bankId, setBankId] = useState(profile?.bankId || '');
  const [bankAccount, setBankAccount] = useState(profile?.bankAccount || '');
  const [bankOwner, setBankOwner] = useState(profile?.bankOwner || '');
  const [confirmTemplateNote, setConfirmTemplateNote] = useState(
    profile?.confirmTemplateNote || ''
  );
  const [savingBank, setSavingBank] = useState(false);

  useEffect(() => {
    setStudioDisplayName(profile?.studioDisplayName || '');
    setBankId(profile?.bankId || '');
    setBankAccount(profile?.bankAccount || '');
    setBankOwner(profile?.bankOwner || '');
    setConfirmTemplateNote(profile?.confirmTemplateNote || '');
  }, [
    profile?.studioDisplayName,
    profile?.bankId,
    profile?.bankAccount,
    profile?.bankOwner,
    profile?.confirmTemplateNote,
  ]);

  const previewQrUrl = buildVietQRUrl(bankId, bankAccount, bankOwner, 200000, 'Coc don Cosplay');

  useEffect(() => {
    const refresh = () => {
      void getLocalVaultStats().then(setVaultStats);
    };
    refresh();
    return subscribeLocalVault(refresh);
  }, []);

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

      {/* Bank / VietQR & Message Template Settings */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSavingBank(true);
          try {
            await onUpdatePrefs({
              studioDisplayName: studioDisplayName.trim(),
              bankId: bankId.trim(),
              bankAccount: bankAccount.trim(),
              bankOwner: bankOwner.trim(),
              confirmTemplateNote: confirmTemplateNote.trim(),
            });
            onToast('Đã lưu thông tin chuyển khoản VietQR & mẫu tin nhắn!');
          } finally {
            setSavingBank(false);
          }
        }}
        className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <QrCode className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
              Thông tin chuyển khoản (VietQR) &amp; Mẫu tin nhắn chốt đơn
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Lưu 1 lần duy nhất (chỉ riêng bạn thấy) để tự động chèn STK và tạo mã QR chuyển khoản trong 1 giây mỗi khi gửi tin chốt đơn / nhắc cọc cho khách.
            </p>
          </div>
          <button
            type="submit"
            disabled={savingBank}
            className="min-h-[38px] px-4 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingBank ? 'Đang lưu...' : 'Lưu thông tin QR'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Tên shop / Stylist ký tên trong tin nhắn
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={studioDisplayName}
                  onChange={(e) => setStudioDisplayName(e.target.value)}
                  placeholder="VD: Kumo Atelier / Tiệm Wig Nhà Mây"
                  className="w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-xs text-zinc-900 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Ngân hàng nhận tiền
                </label>
                <select
                  value={bankId}
                  onChange={(e) => setBankId(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-xs text-zinc-900 dark:text-zinc-100"
                >
                  <option value="">— Chọn ngân hàng —</option>
                  {VIETQR_BANKS.map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Số tài khoản / SĐT MoMo
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={bankAccount}
                  onChange={(e) => setBankAccount(e.target.value)}
                  placeholder="VD: 0123456789"
                  className="w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-xs font-mono text-zinc-900 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Tên chủ tài khoản (không dấu)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={bankOwner}
                  onChange={(e) => setBankOwner(e.target.value)}
                  placeholder="VD: NGUYEN THANH HAU"
                  className="w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-xs uppercase text-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                Lưu ý mặc định cuối tin nhắn chốt đơn (tùy chọn)
              </label>
              <textarea
                rows={2}
                maxLength={500}
                value={confirmTemplateNote}
                onChange={(e) => setConfirmTemplateNote(e.target.value)}
                placeholder="VD: Lưu ý: Đơn đã cọc vui lòng không hủy sát ngày Fes, gửi wig trước hạn 3 ngày giúp mình nha!"
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-3 text-xs text-zinc-900 dark:text-zinc-100 resize-y"
              />
            </div>
          </div>

          <div className="lg:col-span-4 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-4 flex flex-col items-center justify-center text-center min-h-[190px]">
            {previewQrUrl ? (
              <>
                <div className="w-36 h-36 rounded-xl bg-white p-1.5 border border-zinc-200 overflow-hidden">
                  <img
                    src={previewQrUrl}
                    alt="Xem trước mã VietQR"
                    className="w-full h-full object-contain"
                  />
                </div>
                <p className="mt-2 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  Xem trước QR mẫu (200.000đ)
                </p>
              </>
            ) : (
              <div className="space-y-1.5 px-2">
                <QrCode className="w-7 h-7 text-zinc-400 mx-auto" />
                <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  {bankId === 'MOMO'
                    ? 'MoMo sẽ hiển thị SĐT trực tiếp trong mẫu tin nhắn'
                    : 'Chọn ngân hàng & nhập STK để xem trước mã VietQR'}
                </p>
              </div>
            )}
          </div>
        </div>
      </form>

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

            <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2 min-w-0">
                <FileText className="w-4 h-4 text-indigo-700 dark:text-indigo-400 mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Tài liệu hướng dẫn sử dụng nhanh (Word)
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Tóm tắt ngắn gọn cách dùng đơn hàng, lịch Fes, kho ảnh &amp; team.
                  </p>
                </div>
              </div>

              <a
                href="/Huong_dan_su_dung_Kumo_Atelier.docx"
                download="Huong_dan_su_dung_Kumo_Atelier.docx"
                className="min-h-[38px] px-3.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Tải file Word (.docx)</span>
              </a>
            </div>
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
                  <span>Kho ảnh trên thiết bị ({vaultStats.count} ảnh · {formatBytesVN(vaultStats.totalBytes)})</span>
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Đơn hàng, lịch Fes/Shoot, ghi chú, checklist &amp; đối soát tự động đồng bộ mọi máy qua Google/Firebase. Chỉ ảnh tải từ máy mới cần Sao lưu/Nhập nếu muốn xem trên thiết bị khác.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busyTransfer || vaultStats.count === 0}
                  onClick={async () => {
                    setBusyTransfer(true);
                    try {
                      const n = await exportLocalImagesBackup();
                      onToast(`Đã xuất gói sao lưu ${n} ảnh!`);
                    } catch (err) {
                      onToast(err instanceof Error ? err.message : 'Không thể xuất sao lưu.');
                    } finally {
                      setBusyTransfer(false);
                    }
                  }}
                  className="min-h-[36px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50 text-xs font-medium text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Sao lưu</span>
                </button>
                <label className="min-h-[36px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Nhập ảnh</span>
                  <input
                    ref={importFileRef}
                    type="file"
                    accept="application/json,.json"
                    disabled={busyTransfer}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setBusyTransfer(true);
                      try {
                        const n = await importLocalImagesBackup(f);
                        onToast(`Đã khôi phục ${n} ảnh vào máy này!`);
                      } catch (err) {
                        onToast(err instanceof Error ? err.message : 'Không thể nhập sao lưu.');
                      } finally {
                        setBusyTransfer(false);
                        if (importFileRef.current) importFileRef.current.value = '';
                      }
                    }}
                    className="sr-only"
                  />
                </label>
              </div>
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
