import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  MessageSquareText,
  RotateCcw,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import type { CosplayTask, PaymentStatus } from '../types';
import { CATEGORY_LABELS, PAYMENT_STATUS_LABELS } from '../types';
import {
  exportTasksToCSV,
  formatCurrencyVN,
  formatDateTimeVN,
  formatDuration,
  getRemainingBalance,
  resolvePaymentStatus,
  type OrderMessageTemplateKey,
} from '../lib/utils';
import { SafeImage } from './SafeImage';

interface CompletedOrdersViewProps {
  tasks: CosplayTask[];
  currentUserUid: string;
  isOwner: boolean;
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
  onDuplicateTask: (task: CosplayTask) => Promise<void>;
  onDeleteTask: (task: CosplayTask) => Promise<void>;
  onOpenMessageTemplates: (task: CosplayTask, initialTab?: OrderMessageTemplateKey) => void;
  onToast: (msg: string) => void;
}

type BillingFilter = 'all' | 'needs_action' | 'unbilled' | 'pending_money' | 'paid' | 'free';
type ServiceBucket = 'all' | 'wig' | 'makeup' | 'combo' | 'other';

function getMonthKey(iso: string): string {
  if (!iso || iso.length < 7) return 'unknown';
  return iso.slice(0, 7); // YYYY-MM
}

function formatMonthLabel(monthKey: string): string {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return 'Khác';
  const [y, m] = monthKey.split('-');
  return `T${parseInt(m, 10)}/${y}`;
}

function matchServiceBucket(task: CosplayTask, bucket: ServiceBucket): boolean {
  if (bucket === 'all') return true;
  if (bucket === 'wig') return task.category === 'style_wig';
  if (bucket === 'makeup') return task.category === 'makeup_test';
  if (bucket === 'combo') return task.category === 'wig_makeup';
  return (
    task.category !== 'style_wig' &&
    task.category !== 'makeup_test' &&
    task.category !== 'wig_makeup'
  );
}

function getCollectedAmount(t: CosplayTask): number {
  const st = resolvePaymentStatus(t);
  if (st === 'paid') return t.price || 0;
  if (st === 'deposit') return t.deposit || 0;
  return 0;
}

export const CompletedOrdersView: React.FC<CompletedOrdersViewProps> = ({
  tasks,
  currentUserUid,
  isOwner,
  onSelectTask,
  onConfirmPayment,
  onReopenTask,
  onDuplicateTask,
  onDeleteTask,
  onOpenMessageTemplates,
  onToast,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [serviceBucket, setServiceBucket] = useState<ServiceBucket>('all');
  const [filter, setFilter] = useState<BillingFilter>('all');
  const [search, setSearch] = useState('');
  const [editingBillingId, setEditingBillingId] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState('');
  const [editDeposit, setEditDeposit] = useState('');
  const [editStatus, setEditStatus] = useState<PaymentStatus>('paid');
  const [editNote, setEditNote] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // All tasks sorted newest first (used for monthly revenue analytics across completed + active deposits)
  const allMonths = useMemo(() => {
    const set = new Set<string>();
    tasks.forEach((t) => {
      const k = getMonthKey(t.deadline);
      if (k !== 'unknown') set.add(k);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [tasks]);

  // Monthly revenue chart data (last 6 months that have orders, ascending chronologically)
  const monthlySeries = useMemo(() => {
    const bucket = new Map<
      string,
      { month: string; collected: number; remaining: number; count: number }
    >();

    tasks
      .filter((t) => matchServiceBucket(t, serviceBucket))
      .forEach((t) => {
        const m = getMonthKey(t.deadline);
        if (m === 'unknown') return;
        const cur = bucket.get(m) || { month: m, collected: 0, remaining: 0, count: 0 };
        cur.collected += getCollectedAmount(t);
        cur.remaining += getRemainingBalance(t);
        cur.count += 1;
        bucket.set(m, cur);
      });

    return Array.from(bucket.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-6);
  }, [tasks, serviceBucket]);

  const maxMonthlyTotal = useMemo(() => {
    return Math.max(
      1,
      ...monthlySeries.map((m) => m.collected + m.remaining)
    );
  }, [monthlySeries]);

  // Category revenue split for the selected month (across all tasks so deposits count too)
  const categoryBreakdown = useMemo(() => {
    const scoped = tasks.filter(
      (t) => selectedMonth === 'all' || getMonthKey(t.deadline) === selectedMonth
    );
    const sumBy = (b: ServiceBucket) =>
      scoped
        .filter((t) => matchServiceBucket(t, b))
        .reduce((acc, t) => acc + getCollectedAmount(t), 0);

    return {
      wig: sumBy('wig'),
      makeup: sumBy('makeup'),
      combo: sumBy('combo'),
      other: sumBy('other'),
      totalAllCollected: scoped.reduce((acc, t) => acc + getCollectedAmount(t), 0),
      totalAllRemaining: scoped.reduce((acc, t) => acc + getRemainingBalance(t), 0),
      totalOrderCount: scoped.length,
    };
  }, [tasks, selectedMonth]);

  const completedTasks = useMemo(() => {
    return tasks
      .filter((t) => t.status === 'done' || t.status === 'archived')
      .filter((t) => selectedMonth === 'all' || getMonthKey(t.deadline) === selectedMonth)
      .filter((t) => matchServiceBucket(t, serviceBucket))
      .sort((a, b) => new Date(b.deadline).getTime() - new Date(a.deadline).getTime());
  }, [tasks, selectedMonth, serviceBucket]);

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

  const handleExportCSV = (scope: 'filtered' | 'all_month') => {
    const target =
      scope === 'filtered'
        ? filtered
        : tasks.filter(
            (t) =>
              (selectedMonth === 'all' || getMonthKey(t.deadline) === selectedMonth) &&
              matchServiceBucket(t, serviceBucket)
          );
    if (target.length === 0) {
      onToast('Không có đơn nào trong bộ lọc hiện tại để xuất file.');
      return;
    }
    const label = selectedMonth === 'all' ? 'tat-ca' : selectedMonth;
    exportTasksToCSV(target, label);
    onToast(`Đã xuất file Excel/CSV gồm ${target.length} đơn hàng!`);
  };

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
      {/* Header + Month Picker + Excel/CSV Export */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
            Doanh thu, Đối soát phí &amp; Đơn hoàn thành
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Theo dõi tổng tiền thu thực tế theo tháng, lọc riêng mảng Wig / Makeup và xuất file Excel/CSV đối soát trong 1 chạm.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            aria-label="Lọc theo tháng"
            className="min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100"
          >
            <option value="all">Tất cả các tháng</option>
            {allMonths.map((m) => (
              <option key={m} value={m}>
                Tháng {m.slice(5)}/{m.slice(0, 4)}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => handleExportCSV('all_month')}
            className="min-h-[42px] px-4 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Xuất Excel / CSV</span>
          </button>
        </div>
      </div>

      {/* Monthly Revenue Analytics & Service Split */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Thống kê doanh thu theo tháng ({selectedMonth === 'all' ? 'Toàn thời gian' : formatMonthLabel(selectedMonth)})
            </h2>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-800 overflow-x-auto">
            {(
              [
                { key: 'all', label: 'Tất cả mảng' },
                { key: 'wig', label: 'Mảng Wig' },
                { key: 'makeup', label: 'Mảng Makeup' },
                { key: 'combo', label: 'Combo' },
                { key: 'other', label: 'Đồ / Prop' },
              ] as { key: ServiceBucket; label: string }[]
            ).map((item) => {
              const active = serviceBucket === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setServiceBucket(item.key)}
                  className={`min-h-[32px] px-2.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Service Revenue Breakdown Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200/80 dark:border-zinc-800 p-3.5">
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Thực thu mảng Wig</p>
            <p className="mt-1 font-mono text-base sm:text-lg font-bold text-indigo-700 dark:text-indigo-400">
              {formatCurrencyVN(categoryBreakdown.wig)}
            </p>
          </div>
          <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200/80 dark:border-zinc-800 p-3.5">
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Thực thu mảng Makeup</p>
            <p className="mt-1 font-mono text-base sm:text-lg font-bold text-rose-600 dark:text-rose-400">
              {formatCurrencyVN(categoryBreakdown.makeup)}
            </p>
          </div>
          <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200/80 dark:border-zinc-800 p-3.5">
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Combo Wig + Makeup</p>
            <p className="mt-1 font-mono text-base sm:text-lg font-bold text-violet-700 dark:text-violet-400">
              {formatCurrencyVN(categoryBreakdown.combo)}
            </p>
          </div>
          <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200/80 dark:border-zinc-800 p-3.5">
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Tổng đã thu (gồm cọc)
            </p>
            <p className="mt-1 font-mono text-base sm:text-lg font-bold text-emerald-600 dark:text-emerald-400">
              {formatCurrencyVN(categoryBreakdown.totalAllCollected)}
            </p>
          </div>
        </div>

        {/* Clean 6-Month Bar Comparison */}
        {monthlySeries.length > 0 && (
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
              <span>Biểu đồ 6 tháng gần nhất (bấm vào từng tháng để lọc nhanh)</span>
              <span className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                  Đã thu
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-amber-400 inline-block" />
                  Còn thu
                </span>
              </span>
            </div>

            <div className="space-y-2">
              {monthlySeries.map((m) => {
                const collectedPct = Math.round((m.collected / maxMonthlyTotal) * 100);
                const remainingPct = Math.round((m.remaining / maxMonthlyTotal) * 100);
                const isSelected = selectedMonth === m.month;

                return (
                  <button
                    key={m.month}
                    type="button"
                    onClick={() =>
                      setSelectedMonth(isSelected ? 'all' : m.month)
                    }
                    className={`w-full rounded-xl px-3 py-2 text-left transition-colors cursor-pointer flex items-center gap-3 ${
                      isSelected
                        ? 'bg-indigo-50/80 dark:bg-indigo-950/40 ring-1 ring-indigo-500/40'
                        : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                    }`}
                  >
                    <span className="w-16 shrink-0 font-mono text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      {formatMonthLabel(m.month)}
                    </span>

                    <div className="flex-1 h-3 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden flex">
                      {collectedPct > 0 && (
                        <div
                          className="h-full bg-emerald-600 dark:bg-emerald-500 transition-all"
                          style={{ width: `${collectedPct}%` }}
                        />
                      )}
                      {remainingPct > 0 && (
                        <div
                          className="h-full bg-amber-400 dark:bg-amber-500 transition-all"
                          style={{ width: `${remainingPct}%` }}
                        />
                      )}
                    </div>

                    <div className="w-36 sm:w-44 text-right shrink-0 font-mono text-xs">
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {formatCurrencyVN(m.collected)}
                      </span>
                      <span className="text-[10px] text-zinc-400 ml-1.5">({m.count} đơn)</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 4-Column Financial Reconciliation Strip for Completed Orders */}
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
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Đã thu đơn hoàn thành</p>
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
                        <span>Sửa giá / phí</span>
                      </button>

                      {pStatus === 'unbilled' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleMarkFree(task)}
                          className="min-h-[38px] px-3 rounded-xl text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                          Nội bộ / Miễn phí
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenMessageTemplates(task, 'final_payment')}
                        className="min-h-[38px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <MessageSquareText className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                        <span>Tin nhắn &amp; QR</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setSavingId(task.id);
                          try {
                            await onDuplicateTask(task);
                          } finally {
                            setSavingId(null);
                          }
                        }}
                        title="Nhân bản thành đơn mới (1 chạm)"
                        className="min-h-[38px] px-2.5 rounded-xl text-xs font-medium text-zinc-500 hover:text-indigo-700 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Nhân bản</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void onReopenTask(task)}
                        title="Mở lại đơn sang Đang làm"
                        className="min-h-[38px] px-2.5 rounded-xl text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Mở lại</span>
                      </button>

                      {(isOwner || task.createdBy === currentUserUid) &&
                        (confirmDeleteId === task.id ? (
                          <div className="inline-flex items-center gap-1.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-2.5 py-1">
                            <span className="text-[11px] font-medium text-red-700 dark:text-red-300">
                              Xóa đơn?
                            </span>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-0.5 rounded-md text-[11px] font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 cursor-pointer"
                            >
                              Hủy
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={async () => {
                                setSavingId(task.id);
                                try {
                                  await onDeleteTask(task);
                                  setConfirmDeleteId(null);
                                } finally {
                                  setSavingId(null);
                                }
                              }}
                              className="px-2 py-0.5 rounded-md text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                            >
                              {isBusy ? '...' : 'Xóa'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(task.id)}
                            title="Xóa đơn này"
                            className="min-h-[38px] px-2.5 rounded-xl text-xs font-medium text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Xóa</span>
                          </button>
                        ))}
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
