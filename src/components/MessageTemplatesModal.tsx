import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  MessageSquareText,
  QrCode,
  Settings,
  Share2,
  X,
} from 'lucide-react';
import type { CosplayTask, UserProfile } from '../types';
import {
  buildOrderMessageTemplate,
  buildVietQRUrl,
  formatCurrencyVN,
  type OrderMessageTemplateKey,
} from '../lib/utils';

interface MessageTemplatesModalProps {
  task: CosplayTask;
  profile: UserProfile | null;
  initialTab?: OrderMessageTemplateKey;
  onClose: () => void;
  onOpenSettings: () => void;
  onToast: (msg: string) => void;
}

const TEMPLATE_TABS: { key: OrderMessageTemplateKey; label: string }[] = [
  { key: 'confirm_order', label: 'Chốt đơn & Cọc' },
  { key: 'remind_deposit', label: 'Nhắc cọc' },
  { key: 'wip_review', label: 'Gửi duyệt WIP' },
  { key: 'final_payment', label: 'Tất toán & Giao' },
];

export const MessageTemplatesModal: React.FC<MessageTemplatesModalProps> = ({
  task,
  profile,
  initialTab = 'confirm_order',
  onClose,
  onOpenSettings,
  onToast,
}) => {
  const [tab, setTab] = useState<OrderMessageTemplateKey>(initialTab);
  const [copied, setCopied] = useState(false);

  const generated = useMemo(
    () =>
      buildOrderMessageTemplate(tab, task, {
        studioDisplayName: profile?.studioDisplayName,
        bankId: profile?.bankId,
        bankAccount: profile?.bankAccount,
        bankOwner: profile?.bankOwner,
        confirmTemplateNote: profile?.confirmTemplateNote,
      }),
    [tab, task, profile]
  );

  const [draftText, setDraftText] = useState(generated.text);
  const [qrAmount, setQrAmount] = useState<string>(
    generated.suggestedAmount > 0 ? String(generated.suggestedAmount) : ''
  );

  useEffect(() => {
    setDraftText(generated.text);
    setQrAmount(generated.suggestedAmount > 0 ? String(generated.suggestedAmount) : '');
    setCopied(false);
  }, [generated]);

  const numericAmount = Math.max(0, parseInt(qrAmount.replace(/\D/g, ''), 10) || 0);
  const qrUrl = useMemo(
    () =>
      buildVietQRUrl(
        profile?.bankId,
        profile?.bankAccount,
        profile?.bankOwner,
        numericAmount,
        generated.transferInfo
      ),
    [profile?.bankId, profile?.bankAccount, profile?.bankOwner, numericAmount, generated.transferInfo]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(draftText);
      setCopied(true);
      onToast('Đã sao chép mẫu tin nhắn — dán gửi khách qua Zalo/Messenger ngay!');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast('Không thể sao chép tự động trên trình duyệt này.');
    }
  };

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: task.title, text: draftText });
        return;
      }
      await handleCopy();
    } catch {
      // User dismissed native share sheet
    }
  };

  const handleDownloadQR = async () => {
    if (!qrUrl) return;
    try {
      const res = await fetch(qrUrl);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `qr-${task.clientName || task.characterName || 'chuyen-khoan'}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onToast('Đã tải ảnh mã QR chuyển khoản!');
    } catch {
      onToast('Không thể tải ảnh trực tiếp — bạn có thể nhấn giữ vào ảnh QR để lưu.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-400 flex items-center gap-1.5">
              <MessageSquareText className="w-3.5 h-3.5" />
              Mẫu tin nhắn 1 chạm &amp; QR chuyển khoản
            </p>
            <h2 className="font-display text-base sm:text-lg font-bold text-zinc-900 dark:text-white truncate">
              {task.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Template Selector Tabs */}
        <div className="px-5 pt-4 shrink-0">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-800">
            {TEMPLATE_TABS.map((t) => {
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key)}
                  className={`min-h-[36px] rounded-lg px-2 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-zinc-900 text-indigo-700 dark:text-indigo-300 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Body: Left Message Editor + Right VietQR Preview */}
        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          <div className="md:col-span-7 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Nội dung tin nhắn (có thể sửa nhanh trước khi copy)
              </label>
              <button
                type="button"
                onClick={() => setDraftText(generated.text)}
                className="text-[11px] font-medium text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                Đặt lại mẫu gốc
              </button>
            </div>

            <textarea
              rows={12}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-950 p-3.5 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-600/30"
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="flex-1 min-h-[42px] px-4 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Đã copy tin nhắn!' : 'Copy tin nhắn (1 chạm)'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleShare()}
                className="min-h-[42px] px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Chia sẻ</span>
              </button>
            </div>
          </div>

          {/* Right: VietQR Code Panel */}
          <div className="md:col-span-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                <QrCode className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                Mã QR chuyển khoản
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="text-[11px] font-medium text-indigo-700 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Settings className="w-3 h-3" />
                Đổi STK
              </button>
            </div>

            {qrUrl ? (
              <>
                <div className="space-y-1.5">
                  <label className="block text-[11px] text-zinc-500 dark:text-zinc-400">
                    Số tiền gắn vào mã QR (VNĐ)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="10000"
                    value={qrAmount}
                    onChange={(e) => setQrAmount(e.target.value)}
                    placeholder="Để trống nếu khách tự nhập"
                    className="w-full min-h-[38px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 text-xs font-mono text-zinc-900 dark:text-zinc-100"
                  />
                  {numericAmount > 0 && (
                    <p className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      Quét ra sẵn: {formatCurrencyVN(numericAmount)}
                    </p>
                  )}
                </div>

                <div className="rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white p-2 flex items-center justify-center">
                  <img
                    src={qrUrl}
                    alt="Mã VietQR chuyển khoản"
                    className="w-full max-w-[230px] h-auto object-contain"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => void handleDownloadQR()}
                  className="w-full min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Tải ảnh QR gửi khách</span>
                </button>
              </>
            ) : (
              <div className="py-6 text-center space-y-3">
                <QrCode className="w-9 h-9 text-zinc-300 dark:text-zinc-700 mx-auto" />
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    {profile?.bankId === 'MOMO'
                      ? `Ví MoMo: ${profile.bankAccount || 'Chưa nhập số ĐT'}`
                      : 'Chưa cài đặt tài khoản ngân hàng'}
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    Lưu ngân hàng &amp; STK một lần trong Cài đặt để tự động chèn vào mọi tin nhắn và tạo sẵn ảnh VietQR cho từng đơn.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSettings();
                  }}
                  className="min-h-[38px] px-4 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Cài đặt STK &amp; QR ngay</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
