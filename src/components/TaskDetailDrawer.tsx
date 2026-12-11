import React, { useEffect, useRef, useState } from 'react';
import {
  Brush,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  ImagePlus,
  Link as LinkIcon,
  Loader2,
  MessageSquareText,
  Pause,
  Play,
  Plus,
  Share2,
  Square,
  Trash2,
  Upload,
  Wallet,
  X,
  ZoomIn,
} from 'lucide-react';
import type {
  CosplayTask,
  PaymentStatus,
  ReferenceImage,
  ReferenceKind,
  TaskStatus,
} from '../types';
import {
  CATEGORY_LABELS,
  PAYMENT_STATUS_LABELS,
  PRIORITY_LABELS,
  REFERENCE_KIND_LABELS,
  STATUS_LABELS,
} from '../types';
import {
  buildBillingSummaryText,
  buildProgressShareText,
  downloadTaskICS,
  formatCurrencyVN,
  formatDateTimeVN,
  formatDuration,
  generateSafeId,
  getChecklistProgress,
  getCountdown,
  getRemainingBalance,
  resolvePaymentStatus,
  type OrderMessageTemplateKey,
} from '../lib/utils';
import { isLocalImageUri } from '../lib/localImageVault';
import { SafeImage } from './SafeImage';

interface TaskDetailDrawerProps {
  task: CosplayTask;
  references: ReferenceImage[];
  nowMs: number;
  canDelete: boolean;
  canEditAll: boolean;
  onClose: () => void;
  onEdit: () => void;
  onDuplicate: () => Promise<void>;
  onOpenMessageTemplates: (initialTab?: OrderMessageTemplateKey) => void;
  onDelete: () => Promise<void>;
  onUpdateStatus: (status: TaskStatus) => Promise<void>;
  onUpdateChecklist: (checklist: CosplayTask['checklist']) => Promise<void>;
  onSaveTrackedMinutes: (nextMinutes: number) => Promise<void>;
  onSaveNotes: (nextNotes: string) => Promise<void>;
  onQuickConfirmPaid: (nextStatus: PaymentStatus) => Promise<void>;
  onUploadLocalReference: (
    file: File,
    meta: { caption: string; kind: ReferenceKind }
  ) => Promise<void>;
  onAddReference: (input: {
    caption: string;
    kind: ReferenceKind;
    imageData: string;
    storageProvider?: 'local_device' | 'url' | 'firestore';
  }) => Promise<void>;
  onDeleteReference: (ref: ReferenceImage) => Promise<void>;
  onInspectImage: (img: ReferenceImage) => void;
  onToast: (message: string) => void;
}

export const TaskDetailDrawer: React.FC<TaskDetailDrawerProps> = ({
  task,
  references,
  nowMs,
  canDelete,
  canEditAll,
  onClose,
  onEdit,
  onDuplicate,
  onOpenMessageTemplates,
  onDelete,
  onUpdateStatus,
  onUpdateChecklist,
  onSaveTrackedMinutes,
  onSaveNotes,
  onQuickConfirmPaid,
  onUploadLocalReference,
  onAddReference,
  onDeleteReference,
  onInspectImage,
  onToast,
}) => {
  const countdown = getCountdown(task.deadline, task.status, nowMs);
  const progress = getChecklistProgress(task.checklist);

  // Live stopwatch for time tracking
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const timerStartRef = useRef<number | null>(null);

  // Quick checklist add
  const [quickStep, setQuickStep] = useState('');

  // Quick note editing
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState(task.notes);

  // Reference image upload
  const [showRefForm, setShowRefForm] = useState(false);
  const [refMode, setRefMode] = useState<'file' | 'url'>('file');
  const [refUrl, setRefUrl] = useState('');
  const [refCaption, setRefCaption] = useState('');
  const [refKind, setRefKind] = useState<ReferenceKind>('reference');
  const [uploadingRef, setUploadingRef] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setNoteDraft(task.notes);
  }, [task.notes, task.id]);

  useEffect(() => {
    if (!timerRunning) return;
    timerStartRef.current = Date.now() - elapsedSeconds * 1000;
    const id = window.setInterval(() => {
      if (timerStartRef.current) {
        setElapsedSeconds(Math.floor((Date.now() - timerStartRef.current) / 1000));
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const handleStopAndSaveTimer = async () => {
    setTimerRunning(false);
    const addedMinutes = Math.max(1, Math.round(elapsedSeconds / 60));
    setElapsedSeconds(0);
    await onSaveTrackedMinutes(task.trackedMinutes + addedMinutes);
    onToast(`Đã cộng thêm ${addedMinutes} phút làm việc vào đơn.`);
  };

  const handleToggleStep = async (stepId: string) => {
    const next = task.checklist.map((item) =>
      item.id === stepId ? { ...item, done: !item.done } : item
    );
    await onUpdateChecklist(next);
  };

  const handleAddQuickStep = async () => {
    const text = quickStep.trim();
    if (!text || task.checklist.length >= 20) return;
    const next = [
      ...task.checklist,
      { id: generateSafeId('chk'), text: text.slice(0, 160), done: false },
    ];
    setQuickStep('');
    await onUpdateChecklist(next);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingRef(true);
    try {
      for (const file of files) {
        await onUploadLocalReference(file, {
          caption:
            files.length === 1
              ? refCaption.trim() || file.name.replace(/\.[^.]+$/, '')
              : refCaption.trim()
              ? `${refCaption.trim()} (${file.name.replace(/\.[^.]+$/, '')})`
              : file.name.replace(/\.[^.]+$/, ''),
          kind: refKind,
        });
      }
      setRefCaption('');
      setShowRefForm(false);
      onToast(
        files.length > 1
          ? `Đã lưu ${files.length} ảnh mẫu trên thiết bị của bạn.`
          : 'Đã lưu ảnh mẫu trên thiết bị của bạn.'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể lưu ảnh trên thiết bị.');
    } finally {
      setUploadingRef(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refUrl.trim().startsWith('http')) {
      onToast('Vui lòng dán đường dẫn ảnh bắt đầu bằng https://');
      return;
    }
    setUploadingRef(true);
    try {
      await onAddReference({
        caption: refCaption.trim() || 'Ảnh mẫu nhân vật',
        kind: refKind,
        imageData: refUrl.trim(),
        storageProvider: 'url',
      });
      setRefUrl('');
      setRefCaption('');
      setShowRefForm(false);
      onToast('Đã lưu đường dẫn ảnh mẫu.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể lưu ảnh mẫu.');
    } finally {
      setUploadingRef(false);
    }
  };

  const handleShareProgress = async () => {
    const text = buildProgressShareText(task, nowMs);
    try {
      if (navigator.share) {
        await navigator.share({
          title: `Tiến độ: ${task.title}`,
          text,
        });
        return;
      }
    } catch {
      // Fall through to clipboard
    }
    try {
      await navigator.clipboard.writeText(text);
      onToast('Đã sao chép báo cáo tiến độ — dán vào Zalo/Messenger/Discord để gửi team!');
    } catch {
      onToast('Không thể sao chép tự động trên trình duyệt này.');
    }
  };

  const urgencyColor =
    countdown.urgency === 'overdue'
      ? 'text-red-600 dark:text-red-400'
      : countdown.urgency === 'critical'
      ? 'text-amber-600 dark:text-amber-400'
      : countdown.urgency === 'done'
      ? 'text-emerald-600 dark:text-emerald-400'
      : 'text-zinc-900 dark:text-zinc-100';

  const pad = (n: number) => String(n).padStart(2, '0');
  const liveStopwatch = `${pad(Math.floor(elapsedSeconds / 3600))}:${pad(
    Math.floor((elapsedSeconds % 3600) / 60)
  )}:${pad(elapsedSeconds % 60)}`;

  const paymentStatus = resolvePaymentStatus(task);
  const remainingMoney = getRemainingBalance(task);

  const handleShareBill = async () => {
    const text = buildBillingSummaryText(task);
    try {
      if (navigator.share) {
        await navigator.share({ title: `Chi phí: ${task.title}`, text });
        return;
      }
      await navigator.clipboard.writeText(text);
      onToast('Đã sao chép bảng chi phí để gửi khách!');
    } catch {
      onToast('Không thể sao chép tự động.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl h-full bg-white dark:bg-zinc-900 border-l border-zinc-200 dark:border-zinc-800 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="px-5 sm:px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
              {CATEGORY_LABELS[task.category]} · Ưu tiên {PRIORITY_LABELS[task.priority]}
              {task.clientName ? ` · Khách: ${task.clientName}` : ''}
            </p>
            <h2 className="font-display text-base sm:text-lg font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              {task.title}
            </h2>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={duplicating}
              onClick={async () => {
                setDuplicating(true);
                try {
                  await onDuplicate();
                } finally {
                  setDuplicating(false);
                }
              }}
              title="Nhân bản đơn này (1 chạm)"
              aria-label="Nhân bản đơn này"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-zinc-600 dark:text-zinc-300 hover:text-indigo-700 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
            >
              <Copy className="w-4 h-4" />
            </button>
            {canEditAll && (
              <button
                type="button"
                onClick={onEdit}
                title="Chỉnh sửa chi tiết"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <Edit3 className="w-4 h-4" />
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                onClick={() => setConfirmDelete((prev) => !prev)}
                title="Xóa đơn này"
                aria-label="Xóa đơn này"
                className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                  confirmDelete
                    ? 'bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400'
                    : 'text-zinc-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30'
                }`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng chi tiết"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Inline Top Delete Confirmation Banner */}
        {canDelete && confirmDelete && (
          <div className="px-5 sm:px-6 py-3 bg-red-50 dark:bg-red-950/40 border-b border-red-200 dark:border-red-900 flex items-center justify-between gap-3 shrink-0">
            <span className="text-xs font-medium text-red-700 dark:text-red-300">
              Xóa vĩnh viễn đơn này (ghi nhầm / hủy lịch)?
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onDelete();
                  onClose();
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-red-600 hover:bg-red-700 cursor-pointer"
              >
                Xóa ngay
              </button>
            </div>
          </div>
        )}

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
          {/* Countdown & Deadline Strip */}
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-4 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Đếm ngược hạn giao ({formatDateTimeVN(task.deadline)})
                </p>
                <p className={`mt-1 font-mono text-2xl font-semibold tracking-tight ${urgencyColor}`}>
                  {task.status === 'done'
                    ? 'Hoàn thành'
                    : countdown.isOverdue
                    ? `Quá hạn ${countdown.detailedClock}`
                    : countdown.detailedClock}
                </p>
              </div>
              <div className="text-right text-xs text-zinc-500 dark:text-zinc-400">
                <p>Nhắc trước {task.reminderHoursBefore} giờ</p>
                {task.assigneeName && <p className="mt-0.5">Phụ trách: {task.assigneeName}</p>}
              </div>
            </div>

            {/* Quick Action Bar: Message Templates & QR + Share + Apple Calendar */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-200/80 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => onOpenMessageTemplates('confirm_order')}
                className="min-h-[40px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 px-3 text-xs font-medium text-white whitespace-nowrap cursor-pointer"
              >
                <MessageSquareText className="w-3.5 h-3.5" />
                Mẫu tin chốt &amp; QR
              </button>
              <button
                type="button"
                onClick={() => void handleShareProgress()}
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 px-3 text-xs font-medium text-zinc-800 dark:text-zinc-100 whitespace-nowrap cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                Tiến độ
              </button>
              <button
                type="button"
                onClick={() => {
                  downloadTaskICS(task);
                  onToast('Đã tải lịch .ics — mở tệp trên iPhone để thêm báo thức Apple Calendar.');
                }}
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 px-3 text-xs font-medium text-zinc-800 dark:text-zinc-100 whitespace-nowrap cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                Lịch iPhone
              </button>
            </div>
          </div>

          {/* Status Segmented Control */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Chuyển trạng thái quy trình
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-800/80">
              {(['todo', 'in_progress', 'review', 'done'] as TaskStatus[]).map((st) => {
                const active = task.status === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => void onUpdateStatus(st)}
                    className={`min-h-[40px] rounded-lg px-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-zinc-900 text-indigo-700 dark:text-indigo-300 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    {STATUS_LABELS[st]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Specs & Financial Summary */}
          <div className="space-y-3.5 pb-5 border-b border-zinc-200 dark:border-zinc-800">
            {(task.characterName || task.seriesName) && (
              <div className="flex justify-between gap-4 text-sm">
                <span className="text-zinc-500 dark:text-zinc-400">Nhân vật / Series</span>
                <span className="font-medium text-zinc-900 dark:text-zinc-100 text-right">
                  {task.characterName || '—'}
                  {task.seriesName ? ` · ${task.seriesName}` : ''}
                </span>
              </div>
            )}
            {task.wigSpecs && (
              <div className="space-y-1">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Thông số Wig / Kỹ thuật
                </span>
                <p className="text-sm text-zinc-800 dark:text-zinc-200 leading-relaxed">
                  {task.wigSpecs}
                </p>
              </div>
            )}
            {task.makeupSpecs && (
              <div className="space-y-1 rounded-xl bg-rose-50/60 dark:bg-rose-950/25 border border-rose-200/70 dark:border-rose-900/50 p-3">
                <span className="text-xs font-semibold text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                  <Brush className="w-3.5 h-3.5" />
                  Thông số Makeup Cosplay
                </span>
                <p className="text-sm text-zinc-800 dark:text-zinc-200 leading-relaxed">
                  {task.makeupSpecs}
                </p>
              </div>
            )}

            {/* Billing & Payment Confirmation Panel */}
            <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400" />
                  Chi phí &amp; Thanh toán
                </span>
                <span
                  className={`text-xs font-semibold ${
                    paymentStatus === 'paid'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : paymentStatus === 'deposit'
                      ? 'text-amber-600 dark:text-amber-400'
                      : paymentStatus === 'free'
                      ? 'text-zinc-500'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {PAYMENT_STATUS_LABELS[paymentStatus]}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <span className="text-zinc-500 dark:text-zinc-400 block">Giá đơn</span>
                  <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                    {formatCurrencyVN(task.price)}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-500 dark:text-zinc-400 block">Đã nhận</span>
                  <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                    {formatCurrencyVN(paymentStatus === 'paid' ? task.price : task.deposit)}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-500 dark:text-zinc-400 block">Còn thu</span>
                  <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">
                    {formatCurrencyVN(remainingMoney)}
                  </span>
                </div>
              </div>

              {task.paymentNote && (
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Ghi chú phí: {task.paymentNote}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {paymentStatus !== 'paid' && paymentStatus !== 'free' && task.price > 0 && (
                  <button
                    type="button"
                    onClick={() => void onQuickConfirmPaid('paid')}
                    className="min-h-[36px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Xác nhận đã thu đủ
                  </button>
                )}
                {paymentStatus === 'unbilled' && (
                  <button
                    type="button"
                    onClick={() => void onQuickConfirmPaid('free')}
                    className="min-h-[36px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    Đánh dấu miễn phí / nội bộ
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onOpenMessageTemplates(
                      paymentStatus === 'deposit' ? 'final_payment' : 'remind_deposit'
                    )
                  }
                  className="min-h-[36px] px-3 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/30 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-950/60 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageSquareText className="w-3.5 h-3.5" />
                  Nhắc cọc &amp; QR
                </button>
                {task.price > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleShareBill()}
                    className="min-h-[36px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    Sao chép hóa đơn
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Live Work Time Tracker */}
          <div className="pb-5 border-b border-zinc-200 dark:border-zinc-800 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                  Quản lý thời gian làm thực tế
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 font-mono">
                  Đã làm: {formatDuration(task.trackedMinutes)} / Dự kiến:{' '}
                  {formatDuration(task.estimatedMinutes)}
                </p>
              </div>
              <span className="font-mono text-lg font-semibold text-indigo-700 dark:text-indigo-400">
                {liveStopwatch}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTimerRunning((prev) => !prev)}
                className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-4 text-xs font-medium transition-colors cursor-pointer ${
                  timerRunning
                    ? 'bg-amber-600 hover:bg-amber-700 text-white'
                    : 'bg-indigo-700 hover:bg-indigo-800 text-white'
                }`}
              >
                {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {timerRunning ? 'Tạm dừng' : elapsedSeconds > 0 ? 'Tiếp tục bấm giờ' : 'Bắt đầu bấm giờ'}
              </button>

              {elapsedSeconds > 0 && (
                <button
                  type="button"
                  onClick={() => void handleStopAndSaveTimer()}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 px-3.5 text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 text-emerald-600" />
                  Lưu giờ làm
                </button>
              )}
            </div>
          </div>

          {/* Checklist */}
          <div className="pb-5 border-b border-zinc-200 dark:border-zinc-800 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Checklist các bước ({progress.done}/{progress.total})
              </h3>
              <span className="font-mono text-xs font-semibold text-indigo-700 dark:text-indigo-400">
                {progress.percent}%
              </span>
            </div>

            {progress.total > 0 && (
              <div className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-indigo-700 dark:bg-indigo-500 transition-all duration-200"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
            )}

            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {task.checklist.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleToggleStep(item.id)}
                  className="w-full min-h-[44px] py-2 flex items-start gap-3 text-left group cursor-pointer"
                >
                  <span
                    className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                      item.done
                        ? 'bg-indigo-700 border-indigo-700 text-white'
                        : 'border-zinc-300 dark:border-zinc-600 group-hover:border-indigo-500'
                    }`}
                  >
                    {item.done && <Check className="w-3.5 h-3.5" />}
                  </span>
                  <span
                    className={`text-sm leading-snug ${
                      item.done
                        ? 'line-through text-zinc-400 dark:text-zinc-500'
                        : 'text-zinc-800 dark:text-zinc-200'
                    }`}
                  >
                    {item.text}
                  </span>
                </button>
              ))}
            </div>

            {task.checklist.length < 20 && (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  maxLength={160}
                  value={quickStep}
                  onChange={(e) => setQuickStep(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleAddQuickStep();
                    }
                  }}
                  placeholder="Thêm nhanh 1 bước cần làm..."
                  className="flex-1 min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-xs text-zinc-900 dark:text-zinc-100"
                />
                <button
                  type="button"
                  onClick={() => void handleAddQuickStep()}
                  className="min-h-[40px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Thêm
                </button>
              </div>
            )}
          </div>

          {/* Requirement Notes */}
          <div className="pb-5 border-b border-zinc-200 dark:border-zinc-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Note yêu cầu chi tiết
              </h3>
              {!editingNote ? (
                <button
                  type="button"
                  onClick={() => setEditingNote(true)}
                  className="text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  Sửa ghi chú
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNoteDraft(task.notes);
                      setEditingNote(false);
                    }}
                    className="text-xs text-zinc-500 hover:text-zinc-800 cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await onSaveNotes(noteDraft);
                      setEditingNote(false);
                      onToast('Đã lưu ghi chú yêu cầu.');
                    }}
                    className="text-xs font-semibold text-indigo-700 dark:text-indigo-400 cursor-pointer"
                  >
                    Lưu
                  </button>
                </div>
              )}
            </div>

            {editingNote ? (
              <textarea
                rows={4}
                maxLength={2500}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-3 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-600/30"
              />
            ) : (
              <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed whitespace-pre-wrap">
                {task.notes || 'Chưa có ghi chú yêu cầu. Nhấn "Sửa ghi chú" để thêm lưu ý từ khách hàng.'}
              </p>
            )}
          </div>

          {/* Reference Images & WIP Vault */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Hình ảnh mẫu &amp; WIP ({references.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowRefForm((prev) => !prev)}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 px-3 text-xs font-medium text-zinc-800 dark:text-zinc-100 cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                Thêm ảnh mẫu
              </button>
            </div>

            {showRefForm && (
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3 bg-zinc-50/70 dark:bg-zinc-950/60">
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-zinc-200/70 dark:bg-zinc-800">
                  <button
                    type="button"
                    onClick={() => setRefMode('file')}
                    className={`min-h-[36px] rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      refMode === 'file'
                        ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Chọn từ máy / iPhone
                  </button>
                  <button
                    type="button"
                    onClick={() => setRefMode('url')}
                    className={`min-h-[36px] rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      refMode === 'url'
                        ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    <LinkIcon className="w-3.5 h-3.5" />
                    Dán link ảnh
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <select
                    value={refKind}
                    onChange={(e) => setRefKind(e.target.value as ReferenceKind)}
                    className="min-h-[40px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 text-xs text-zinc-800 dark:text-zinc-100"
                  >
                    {Object.entries(REFERENCE_KIND_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    maxLength={240}
                    value={refCaption}
                    onChange={(e) => setRefCaption(e.target.value)}
                    placeholder="Ghi chú góc chụp / lọn tóc..."
                    className="min-h-[40px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 text-xs text-zinc-800 dark:text-zinc-100"
                  />
                </div>

                {refMode === 'file' ? (
                  <div>
                    <div className="flex items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={uploadingRef}
                        onChange={(e) => void handleFileChange(e)}
                        className="block w-full text-xs text-zinc-600 dark:text-zinc-400 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-indigo-700 file:text-white hover:file:bg-indigo-800 cursor-pointer disabled:opacity-60"
                      />
                      {uploadingRef && (
                        <Loader2 className="w-4 h-4 animate-spin text-indigo-600 shrink-0" />
                      )}
                    </div>
                    <p className="mt-1.5 text-[11px] text-zinc-500">
                      Ảnh được lưu trực tiếp trong bộ nhớ máy của bạn (mở cực nhanh, kể cả khi offline).
                    </p>
                  </div>
                ) : (
                  <form onSubmit={(e) => void handleUrlSubmit(e)} className="flex gap-2">
                    <input
                      type="url"
                      required
                      value={refUrl}
                      onChange={(e) => setRefUrl(e.target.value)}
                      placeholder="https://i.pinimg.com/..."
                      className="flex-1 min-h-[40px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 text-xs text-zinc-800 dark:text-zinc-100"
                    />
                    <button
                      type="submit"
                      disabled={uploadingRef}
                      className="min-h-[40px] px-4 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-medium cursor-pointer"
                    >
                      {uploadingRef ? 'Lưu...' : 'Lưu'}
                    </button>
                  </form>
                )}
              </div>
            )}

            {references.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400 py-3">
                Chưa có ảnh mẫu nào gắn với đơn này. Nhấn &ldquo;Thêm ảnh mẫu&rdquo; để lưu ảnh nhân vật hoặc ảnh WIP gửi khách duyệt.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {references.map((img) => {
                  const isLocal = isLocalImageUri(img.imageData);

                  return (
                    <div
                      key={img.id}
                      className="group relative rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950"
                    >
                      <button
                        type="button"
                        onClick={() => onInspectImage(img)}
                        className="block w-full aspect-[4/3] overflow-hidden cursor-pointer relative"
                      >
                        <SafeImage
                          src={img.imageData}
                          alt={img.caption || img.characterName || 'Ảnh mẫu cosplay'}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                        />
                        <span className="absolute bottom-2 right-2 w-7 h-7 rounded-lg bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                          <ZoomIn className="w-3.5 h-3.5" />
                        </span>
                      </button>
                      <div className="p-2.5 flex items-start justify-between gap-1.5">
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium text-indigo-700 dark:text-indigo-400 truncate">
                            {REFERENCE_KIND_LABELS[img.kind]}
                            {isLocal ? ' · Trên máy' : ''}
                          </p>
                          <p className="text-xs text-zinc-700 dark:text-zinc-300 truncate">
                            {img.caption || 'Không có ghi chú'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void onDeleteReference(img)}
                          aria-label="Xóa ảnh mẫu"
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Danger Zone: Delete Task */}
          {canDelete && (
            <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Xóa công việc này
                </button>
              ) : (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 p-3">
                  <span className="text-xs text-red-700 dark:text-red-300">
                    Xác nhận xóa vĩnh viễn công việc này?
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await onDelete();
                        onClose();
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-red-600 hover:bg-red-700 cursor-pointer"
                    >
                      Xóa ngay
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
