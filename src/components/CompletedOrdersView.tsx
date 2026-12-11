import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  RotateCcw,
  Search,
  Share2,
  Wallet,
} from 'lucide-react';
import type { CosplayTask, PaymentStatus } from '../types';
import { CATEGORY_LABELS, PAYMENT_STATUS_LABELS } from '../types';
import {
  buildBillingSummaryText,
  formatCurrencyVN,
  formatDateTimeVN,
  formatDuration,
  getRemainingBalance,
  resolvePaymentStatus,
} from '../lib/utils';
import { SafeImage } from './SafeImage';

interface CompletedOrdersViewProps {
  tasks: CosplayTask[];
  onSelectTask: (task: CosplayTask) => void;
  onConfirmPayment: (
    task: CosplayTask,
    updates: {
      price: number;
      deposit: number;
      paymentStatus: PaymentStatus;
      paymentNote: string;
    }
  ) => Promise<void>;
  onReopenTask: (task: CosplayTask) => Promise<void>;
  onToast: (msg: string) => void;
}

type BillingFilter = 'all' | 'needs_action' | 'unbilled' | 'pending_money' | 'paid' | 'free';

export const CompletedOrdersView: React.FC<CompletedOrdersViewProps> = ({
  tasks,
  onSelectTask,
  onConfirmPayment,
  onReopenTask,
  onToast,
}) => {
  const [filter, setFilter] = useState<BillingFilter>('all');
  const [search, setSearch] = useState('');
  const [editingBillingId, setEditingBillingId] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState('');
  const [editDeposit, setEditDeposit] = useState('');
  const [editStatus, setEditStatus] = useState<PaymentStatus>('paid');
  const [editNote, setEditNote] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);

  const completedTasks = useMemo(() => {
    return tasks
      .filter((t) => t.status === 'done' || t.status === 'archived')
      .sort((a, b) => new Date(b.deadline).getTime() - new Date(a.deadline).getTime());
  }, [tasks]);

  const metrics = useMemo(() => {
    let collected = 0;
    let remainingTotal = 0;
    let needsActionCount = 0;
    let paidCount = 0;

    completedTasks.forEach((t) => {
      const st = resolvePaymentStatus(t);
      const rem = getRemainingBalance(t);
      if (st === 'paid') {
        collected += t.price || 0;
        paidCount += 1;
      } else if (st === 'deposit') {
        collected += t.deposit || 0;
        remainingTotal += rem;
        needsActionCount += 1;
      } else if (st === 'unpaid') {
        remainingTotal += rem;
        needsActionCount += 1;
      } else if (st === 'unbilled') {
        needsActionCount += 1;
      }
    });

    return {
      totalCount: completedTasks.length,
      collected,
      remainingTotal,
      needsActionCount,
      paidCount,
    };
  }, [completedTasks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return completedTasks.filter((t) => {
      const st = resolvePaymentStatus(t);
      if (filter === 'needs_action' && (st === 'paid' || st === 'free')) return false;
      if (filter === 'unbilled' && st !== 'unbilled') return false;
      if (filter === 'pending_money' && st !== 'unpaid' && st !== 'deposit') return false;
      if (filter === 'paid' && st !== 'paid') return false;
      if (filter === 'free' && st !== 'free') return false;

      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.characterName.toLowerCase().includes(q) ||
        t.clientName.toLowerCase().includes(q)
      );
    });
  }, [completedTasks, filter, search]);

  const openBillingEditor = (task: CosplayTask) => {
    setEditingBillingId(task.id);
    setEditPrice(task.price ? String(task.price) : '');
    setEditDeposit(task.deposit ? String(task.deposit) : '');
    setEditStatus(resolvePaymentStatus(task));
    setEditNote(task.paymentNote || '');
  };

  const handleQuickConfirmPaid = async (task: CosplayTask) => {
    if (!task.price || task.price <= 0) {
      openBillingEditor(task);
      setEditStatus('paid');
      onToast('Đơn này chưa có giá — hãy nhập tổng tiền để xác nhận thu phí.');
      return;
    }
    setSavingId(task.id);
    try {
      await onConfirmPayment(task, {
        price: task.price,
        deposit: task.price,
        paymentStatus: 'paid',
        paymentNote: task.paymentNote || 'Đã xác nhận thanh toán đủ',
      });
      onToast(`Đã xác nhận thu đủ ${formatCurrencyVN(task.price)} cho "${task.title}".`);
    } finally {
      setSavingId(null);
    }
  };

  const handleMarkFree = async (task: CosplayTask) => {
    setSavingId(task.id);
    try {
      await onConfirmPayment(task, {
        price: 0,
        deposit: 0,
        paymentStatus: 'free',
        paymentNote: task.paymentNote || 'Đơn cá nhân / nội bộ team',
      });
      onToast('Đã đánh dấu đơn nội bộ / miễn phí.');
    } finally {
      setSavingId(null);
    }
  };

  const handleSaveBillingEdit = async (task: CosplayTask) => {
    const p = Math.max(0, parseInt(editPrice.replace(/\D/g, ''), 10) || 0);
    const dep = Math.max(0, parseInt(editDeposit.replace(/\D/g, ''), 10) || 0);
    const finalDeposit = editStatus === 'paid' && p > 0 ? p : editStatus === 'free' ? 0 : dep;
    const finalPrice = editStatus === 'free' ? 0 : p;

    setSavingId(task.id);
    try {
      await onConfirmPayment(task, {
        price: finalPrice,
        deposit: finalDeposit,
        paymentStatus: editStatus,
        paymentNote: editNote.trim(),
      });
      setEditingBillingId(null);
      onToast('Đã lưu đối soát thanh toán cho đơn.');
    } finally {
      setSavingId(null);
    }
  };

  const handleShareBill = async (task: CosplayTask) => {
    const text = buildBillingSummaryText(task);
    try {
      if (navigator.share) {
        await navigator.share({ title: `Chi phí: ${task.title}`, text });
        return;
      }
      await navigator.clipboard.writeText(text);
      onToast('Đã sao chép tóm tắt chi phí để gửi khách qua Zalo/Messenger!');
    } catch {
      onToast('Không thể sao chép tự động.');
    }
  };

  const statusTone = (st: PaymentStatus) => {
    switch (st) {
      case 'paid':
        return 'text-emerald-700 dark:text-emerald-400';
      case 'deposit':
        return 'text-amber-600 dark:text-amber-400';
      case 'unpaid':
      case 'unbilled':
        return 'text-red-600 dark:text-red-400';
      case 'free':
        return 'text-zinc-500 dark:text-zinc-400';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
          Đơn đã hoàn thành &amp; Đối soát phí
        </h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Kiểm tra lại toàn bộ đơn style wig, makeup, phụ kiện đã giao để chắc chắn không bỏ sót đơn nào chưa tính phí hoặc chưa thu đủ tiền.
        </p>
      </div>

      {/* 4-Column Financial Reconciliation Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 divide-y sm:divide-y-0 divide-x-0 sm:divide-x divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
        <div className="p-5">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Đơn đã hoàn thành</p>
          <p className="mt-2 font-mono text-3xl font-bold text-zinc-900 dark:text-white">
            {metrics.totalCount}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            đã bàn giao / xong
          </p>
        </div>

        <div className="p-5 border-l border-zinc-200 dark:border-zinc-800 sm:border-l-0">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Cần đối soát / Chưa thu</p>
          <p
            className={`mt-2 font-mono text-3xl font-bold ${
              metrics.needsActionCount > 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {metrics.needsActionCount}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            đơn chưa chốt hoặc còn thiếu
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Còn phải thu thêm</p>
          <p className="mt-2 font-mono text-2xl sm:text-3xl font-bold text-amber-600 dark:text-amber-400">
            {formatCurrencyVN(metrics.remainingTotal)}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            tổng số dư chưa thu
          </p>
        </div>

        <div className="p-5 border-l border-zinc-200 dark:border-zinc-800 sm:border-l-0">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Doanh thu đã thu</p>
          <p className="mt-2 font-mono text-2xl sm:text-3xl font-bold text-emerald-600 dark:text-emerald-400">
            {formatCurrencyVN(metrics.collected)}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 font-mono">
            {metrics.paidCount}/{metrics.totalCount} đơn thu đủ
          </p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 overflow-x-auto">
          {(
            [
              { key: 'all', label: 'Tất cả' },
              { key: 'needs_action', label: `Cần đối soát (${metrics.needsActionCount})` },
              { key: 'unbilled', label: 'Chưa tính phí' },
              { key: 'pending_money', label: 'Còn thiếu / Chờ thu' },
              { key: 'paid', label: 'Đã thu đủ' },
              { key: 'free', label: 'Nội bộ / Miễn phí' },
            ] as { key: BillingFilter; label: string }[]
          ).map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative sm:w-64">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm đơn, khách, nhân vật..."
            className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-600/30"
          />
        </div>
      </div>

      {/* Completed Orders List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-12 text-center space-y-2">
          <Wallet className="w-7 h-7 text-zinc-400 mx-auto" />
          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Chưa có đơn hoàn thành nào trong mục này
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
            Khi bạn chuyển một đơn style wig hoặc makeup sang trạng thái <strong>Hoàn thành</strong>, đơn sẽ xuất hiện tại đây để bạn kiểm tra phí và xác nhận thanh toán.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((task) => {
            const pStatus = resolvePaymentStatus(task);
            const remaining = getRemainingBalance(task);
            const isEditing = editingBillingId === task.id;
            const isBusy = savingId === task.id;

            return (
              <article
                key={task.id}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Left: Order Identity */}
                  <div className="flex items-start gap-3.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => onSelectTask(task)}
                      className="w-14 h-14 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 shrink-0 bg-zinc-100 dark:bg-zinc-950 cursor-pointer"
                    >
                      <SafeImage
                        src={task.coverImage}
                        alt={task.title}
                        compact
                        className="w-full h-full object-cover"
                      />
                    </button>

                    <div className="min-w-0 space-y-1">
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {CATEGORY_LABELS[task.category]}
                        {task.characterName ? ` · ${task.characterName}` : ''}
                        {task.clientName ? ` · Khách: ${task.clientName}` : ''}
                      </p>
                      <button
                        type="button"
                        onClick={() => onSelectTask(task)}
                        className="text-left font-display text-base font-semibold text-zinc-900 dark:text-white hover:text-indigo-700 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                      >
                        {task.title}
                      </button>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">
                        Hạn giao: {formatDateTimeVN(task.deadline)}
                        {task.trackedMinutes > 0
                          ? ` · Thời gian làm: ${formatDuration(task.trackedMinutes)}`
                          : ''}
                      </p>
                    </div>
                  </div>

                  {/* Right: Financial Summary */}
                  <div className="flex flex-col sm:flex-row lg:flex-col sm:items-center lg:items-end justify-between gap-1.5 shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-zinc-100 dark:border-zinc-800">
                    <span className={`text-xs font-semibold ${statusTone(pStatus)}`}>
                      {PAYMENT_STATUS_LABELS[pStatus]}
                    </span>
                    <div className="font-mono text-sm text-zinc-900 dark:text-zinc-100 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span>Tổng: {formatCurrencyVN(task.price)}</span>
                      {pStatus === 'deposit' && (
                        <span className="text-amber-600 dark:text-amber-400 font-semibold">
                          Còn thu: {formatCurrencyVN(remaining)}
                        </span>
                      )}
                      {pStatus === 'unpaid' && task.price > 0 && (
                        <span className="text-red-600 dark:text-red-400 font-semibold">
                          Chưa thu: {formatCurrencyVN(task.price)}
                        </span>
                      )}
                    </div>
                    {task.paymentNote && (
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 max-w-xs lg:text-right truncate">
                        {task.paymentNote}
                      </p>
                    )}
                  </div>
                </div>

                {/* Inline Billing Editor */}
                {isEditing ? (
                  <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                          Tổng giá đơn (VNĐ)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="10000"
                          value={editPrice}
                          onChange={(e) => setEditPrice(e.target.value)}
                          placeholder="VD: 500000"
                          className="w-full min-h-[40px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 text-xs font-mono text-zinc-900 dark:text-zinc-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                          Đã nhận / Cọc (VNĐ)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="10000"
                          value={editDeposit}
                          onChange={(e) => setEditDeposit(e.target.value)}
                          placeholder="VD: 200000"
                          className="w-full min-h-[40px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 text-xs font-mono text-zinc-900 dark:text-zinc-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                          Trạng thái phí
                        </label>
                        <select
                          value={editStatus}
                          onChange={(e) => setEditStatus(e.target.value as PaymentStatus)}
                          className="w-full min-h-[40px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 text-xs text-zinc-900 dark:text-zinc-100"
                        >
                          {Object.entries(PAYMENT_STATUS_LABELS).map(([k, label]) => (
                            <option key={k} value={k}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <input
                      type="text"
                      maxLength={200}
                      value={editNote}
                      onChange={(e) => setEditNote(e.target.value)}
                      placeholder="Ghi chú xác nhận (VD: Khách đã ck Techcombank đủ 100%)"
                      className="w-full min-h-[40px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 text-xs text-zinc-900 dark:text-zinc-100"
                    />

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingBillingId(null)}
                        className="min-h-[38px] px-3.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSaveBillingEdit(task)}
                        className="min-h-[38px] px-4 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-medium cursor-pointer"
                      >
                        {isBusy ? 'Đang lưu...' : 'Lưu xác nhận'}
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Action Row */
                  <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {pStatus !== 'paid' && pStatus !== 'free' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleQuickConfirmPaid(task)}
                          className="min-h-[38px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            {task.price > 0
                              ? 'Xác nhận đã thu đủ'
                              : 'Nhập giá & xác nhận thu'}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => openBillingEditor(task)}
                        className="min-h-[38px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Sửa giá / trạng thái phí</span>
                      </button>

                      {pStatus === 'unbilled' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleMarkFree(task)}
                          className="min-h-[38px] px-3 rounded-xl text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                          Đánh dấu nội bộ / miễn phí
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleShareBill(task)}
                        className="min-h-[38px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                        <span>Gửi hóa đơn</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void onReopenTask(task)}
                        title="Mở lại đơn sang Đang làm"
                        className="min-h-[38px] px-3 rounded-xl text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Mở lại</span>
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
