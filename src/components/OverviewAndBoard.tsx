import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Brush,
  CalendarDays,
  CheckCircle2,
  Clock,
  Copy,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Plus,
  Scissors,
  Search,
  Sparkles,
  StickyNote,
  Trash2,
  Wallet,
  Wand2,
} from 'lucide-react';
import type {
  ActiveTab,
  CosplayEvent,
  CosplayTask,
  EventType,
  ReferenceImage,
  TaskCategory,
  TaskStatus,
} from '../types';
import {
  CATEGORY_LABELS,
  EVENT_TYPE_LABELS,
  PAYMENT_STATUS_LABELS,
  STATUS_LABELS,
} from '../types';
import {
  formatDateOnlyVN,
  formatDuration,
  formatShortDateVN,
  getChecklistProgress,
  getCountdown,
  getEventDaysMeta,
  resolvePaymentStatus,
  toLocalDateInput,
} from '../lib/utils';
import { SafeImage } from './SafeImage';

interface OverviewViewProps {
  workspaceName: string;
  tasks: CosplayTask[];
  events: CosplayEvent[];
  references: ReferenceImage[];
  nowMs: number;
  urgentCount: number;
  pendingBillingCount: number;
  seeding: boolean;
  onCreateTask: (presetCategory?: TaskCategory) => void;
  onCreateEvent: (presetType?: EventType) => void;
  onSeedStarter: () => Promise<void>;
  onSelectTask: (task: CosplayTask) => void;
  onNavigate: (tab: ActiveTab) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  workspaceName,
  tasks,
  events,
  references,
  nowMs,
  urgentCount,
  pendingBillingCount,
  seeding,
  onCreateTask,
  onCreateEvent,
  onSeedStarter,
  onSelectTask,
  onNavigate,
}) => {
  const todayStr = toLocalDateInput(new Date(nowMs));
  const upcomingEvents = useMemo(
    () =>
      events
        .filter(
          (e) =>
            e.status !== 'cancelled' &&
            e.status !== 'done' &&
            (e.endDate || e.eventDate) >= todayStr
        )
        .sort((a, b) => a.eventDate.localeCompare(b.eventDate)),
    [events, todayStr]
  );

  const activeTasks = useMemo(
    () => tasks.filter((t) => t.status !== 'done' && t.status !== 'archived'),
    [tasks]
  );
  const doneTasks = useMemo(
    () => tasks.filter((t) => t.status === 'done' || t.status === 'archived'),
    [tasks]
  );
  const makeupActiveCount = useMemo(
    () =>
      activeTasks.filter((t) => t.category === 'makeup_test' || t.category === 'wig_makeup')
        .length,
    [activeTasks]
  );
  const totalTracked = useMemo(
    () => tasks.reduce((sum, t) => sum + (t.trackedMinutes || 0), 0),
    [tasks]
  );
  const totalEstimated = useMemo(
    () => activeTasks.reduce((sum, t) => sum + (t.estimatedMinutes || 0), 0),
    [activeTasks]
  );

  const upcomingSorted = useMemo(
    () =>
      [...activeTasks].sort(
        (a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime()
      ),
    [activeTasks]
  );

  const nearestTask = upcomingSorted[0] || null;
  const nearestCd = nearestTask
    ? getCountdown(nearestTask.deadline, nearestTask.status, nowMs)
    : null;

  return (
    <div className="space-y-7">
      {/* Studio Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-400">
            {workspaceName}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 dark:text-white">
            Tổng quan lịch làm việc
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onCreateEvent('fes')}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-zinc-900 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs sm:text-sm font-medium px-3.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <CalendarDays className="w-4 h-4" />
            <span>Thêm Fes / Shoot</span>
          </button>
          <button
            type="button"
            onClick={() => onCreateTask('style_wig')}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs sm:text-sm font-medium px-4 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo đơn hàng</span>
          </button>
        </div>
      </div>

      {/* Quick Service Creation Strip (1-tap jump into 3-step wizard with pre-selected service) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            cat: 'style_wig' as TaskCategory,
            title: 'Đơn Style Wig',
            sub: 'Cắt mái, đánh rối, dựng gai',
            icon: Scissors,
            color: 'text-indigo-700 dark:text-indigo-400',
          },
          {
            cat: 'makeup_test' as TaskCategory,
            title: 'Lịch Makeup Cosplay',
            sub: 'Tone mặt, lens, mi giả, lịch hẹn',
            icon: Brush,
            color: 'text-rose-700 dark:text-rose-400',
          },
          {
            cat: 'wig_makeup' as TaskCategory,
            title: 'Combo Wig + Makeup',
            sub: 'Đồng bộ tóc & layout makeup',
            icon: Sparkles,
            color: 'text-violet-700 dark:text-violet-400',
          },
          {
            cat: 'prop' as TaskCategory,
            title: 'Phụ kiện / Trang phục',
            sub: 'EVA foam, đạo cụ, chỉnh đồ',
            icon: Wand2,
            color: 'text-amber-700 dark:text-amber-400',
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.cat}
              type="button"
              onClick={() => onCreateTask(item.cat)}
              className="group p-4 rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-indigo-400 dark:hover:border-indigo-600 text-left transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <Icon className={`w-4 h-4 ${item.color}`} />
                <Plus className="w-3.5 h-3.5 text-zinc-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors" />
              </div>
              <p className="mt-2.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {item.title}
              </p>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 truncate">
                {item.sub}
              </p>
            </button>
          );
        })}
      </div>

      {/* 4-Column Studio KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 divide-y sm:divide-y-0 divide-x-0 sm:divide-x divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
        <div className="p-5">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Đang thực hiện</p>
          <p className="mt-2 font-mono text-3xl font-bold text-zinc-900 dark:text-white">
            {activeTasks.length}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            gồm {makeupActiveCount} lịch makeup
          </p>
        </div>

        <div className="p-5 border-l border-zinc-200 dark:border-zinc-800 sm:border-l-0">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Sắp đến hạn / Gấp</p>
          <p
            className={`mt-2 font-mono text-3xl font-bold ${
              urgentCount > 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {urgentCount}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            đồng bộ lên badge icon
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('completed')}
          className="p-5 text-left hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40 transition-colors cursor-pointer"
        >
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Hoàn thành &amp; Đối soát</p>
          <p className="mt-2 font-mono text-3xl font-bold text-emerald-600 dark:text-emerald-400">
            {doneTasks.length}
          </p>
          <p
            className={`mt-1 text-xs font-medium ${
              pendingBillingCount > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            {pendingBillingCount > 0
              ? `${pendingBillingCount} đơn chờ xác nhận phí →`
              : 'Đã chốt phí đầy đủ'}
          </p>
        </button>

        <div className="p-5 border-l border-zinc-200 dark:border-zinc-800 sm:border-l-0">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Thời gian làm thực tế</p>
          <p className="mt-2 font-mono text-3xl font-bold text-zinc-900 dark:text-white">
            {formatDuration(totalTracked)}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 font-mono">
            dự kiến còn {formatDuration(totalEstimated)}
          </p>
        </div>
      </div>

      {/* Pending Billing Reminder Banner (actionable, clean) */}
      {pendingBillingCount > 0 && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Wallet className="w-4 h-4 text-amber-700 dark:text-amber-400 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Bạn có {pendingBillingCount} đơn đã hoàn thành nhưng chưa xác nhận thu đủ phí
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                Mở mục Đơn hoàn thành để kiểm tra giá, xác nhận khách đã chuyển khoản hoặc gửi nhanh hóa đơn.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('completed')}
            className="min-h-[40px] px-4 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold whitespace-nowrap shrink-0 hover:opacity-90 cursor-pointer"
          >
            Đối soát phí ngay
          </button>
        </div>
      )}

      {/* Empty Starter State */}
      {tasks.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 sm:p-10 text-center space-y-5">
          <div className="space-y-2 max-w-lg mx-auto">
            <h2 className="font-display text-xl font-semibold text-zinc-900 dark:text-white">
              Bắt đầu sắp xếp lịch style wig, makeup &amp; cosplay
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Tạo đơn đầu tiên theo quy trình 3 bước gọn nhẹ hoặc nạp nhanh 4 đơn mẫu (Combo Wig + Makeup Frieren, Makeup Diluc, Prop Neuvillette và 1 đơn hoàn thành chờ chốt phí).
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onCreateTask('style_wig')}
              className="min-h-[44px] px-5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Tạo đơn đầu tiên
            </button>
            <button
              type="button"
              disabled={seeding}
              onClick={() => void onSeedStarter()}
              className="min-h-[44px] px-5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-sm font-medium text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              {seeding ? 'Đang nạp dữ liệu mẫu...' : 'Nạp 4 đơn mẫu (Wig + Makeup)'}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 8 cols: Focal Countdown + Priority List */}
          <div className="lg:col-span-8 space-y-6">
            {nearestTask && nearestCd && (
              <div
                onClick={() => onSelectTask(nearestTask)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectTask(nearestTask);
                  }
                }}
                className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5 hover:border-indigo-400 dark:hover:border-indigo-700 transition-colors cursor-pointer"
              >
                <div className="space-y-1.5 min-w-0">
                  <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400" />
                    <span>Deadline gần nhất · {CATEGORY_LABELS[nearestTask.category]}</span>
                  </p>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-zinc-900 dark:text-white truncate">
                    {nearestTask.title}
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {nearestTask.characterName || 'Chưa ghi nhân vật'}
                    {nearestTask.clientName ? ` · Khách: ${nearestTask.clientName}` : ''}
                    {' · '}Hạn {formatShortDateVN(nearestTask.deadline)}
                  </p>
                </div>

                <div className="sm:text-right shrink-0">
                  <p
                    className={`font-mono text-2xl sm:text-3xl font-bold tracking-tight ${
                      nearestCd.urgency === 'overdue'
                        ? 'text-red-600 dark:text-red-400'
                        : nearestCd.urgency === 'critical'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-indigo-700 dark:text-indigo-400'
                    }`}
                  >
                    {nearestCd.isOverdue ? `-${nearestCd.detailedClock}` : nearestCd.detailedClock}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    {nearestCd.compactLabel}
                  </p>
                </div>
              </div>
            )}

            {/* Upcoming Tasks Queue */}
            <div className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
              <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Hàng đợi công việc đang xử lý
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('tasks')}
                  className="text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  Xem bảng Kanban
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {upcomingSorted.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto" />
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Không còn đơn nào đang dang dở. Bạn có thể xem lại các đơn hoàn thành ở mục Đối soát.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {upcomingSorted.slice(0, 6).map((task) => {
                    const cd = getCountdown(task.deadline, task.status, nowMs);
                    const prog = getChecklistProgress(task.checklist);
                    const pStatus = resolvePaymentStatus(task);
                    return (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => onSelectTask(task)}
                        className="w-full p-4 sm:px-5 flex items-center justify-between gap-4 text-left hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="w-11 h-11 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 shrink-0 bg-zinc-100 dark:bg-zinc-950">
                            <SafeImage
                              src={task.coverImage}
                              alt={task.title}
                              compact
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                              {task.title}
                            </p>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                              <span
                                className={
                                  task.category === 'makeup_test' || task.category === 'wig_makeup'
                                    ? 'text-rose-700 dark:text-rose-400 font-medium'
                                    : ''
                                }
                              >
                                {CATEGORY_LABELS[task.category]}
                              </span>
                              <span aria-hidden="true"> · </span>
                              {STATUS_LABELS[task.status]}
                              {prog.total > 0 ? ` · ${prog.done}/${prog.total} bước` : ''}
                              {' · '}
                              {PAYMENT_STATUS_LABELS[pStatus]}
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p
                            className={`font-mono text-xs font-semibold ${
                              cd.urgency === 'overdue'
                                ? 'text-red-600 dark:text-red-400'
                                : cd.urgency === 'critical'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-zinc-700 dark:text-zinc-300'
                            }`}
                          >
                            {cd.compactLabel}
                          </p>
                          <p className="text-[11px] font-mono text-zinc-400 mt-0.5">
                            {formatShortDateVN(task.deadline)}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right 4 cols: Personal Fes/Shoot Events + Recent Reference Moodboard */}
          <div className="lg:col-span-4 space-y-6">
            {/* Personal Fes / Shoot & Event Day Notes Panel */}
            <div className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
              <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                  <CalendarDays className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                  Lịch Fes &amp; Shoot cá nhân
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('events')}
                  className="text-xs font-medium text-rose-700 dark:text-rose-400 hover:underline cursor-pointer"
                >
                  Mở lịch
                </button>
              </div>

              {upcomingEvents.length === 0 ? (
                <div className="p-5 text-center space-y-2.5">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Chưa có lịch đi Fes, shoot cá nhân hay note ngày sự kiện nào.
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => onCreateEvent('fes')}
                      className="min-h-[36px] px-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-semibold hover:bg-rose-100 dark:hover:bg-rose-950/70 cursor-pointer"
                    >
                      + Thêm Fes / Shoot
                    </button>
                    <button
                      type="button"
                      onClick={() => onCreateEvent('note_day')}
                      className="min-h-[36px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 text-xs font-medium hover:bg-zinc-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <StickyNote className="w-3.5 h-3.5 text-amber-600" />
                      Note ngày
                    </button>
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {upcomingEvents.slice(0, 3).map((ev) => {
                    const meta = getEventDaysMeta(ev.eventDate, nowMs);
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => onNavigate('events')}
                        className="w-full px-5 py-3.5 text-left hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors cursor-pointer space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-[11px] font-semibold ${
                              ev.eventType === 'note_day'
                                ? 'text-amber-700 dark:text-amber-400'
                                : ev.eventType === 'shoot'
                                ? 'text-violet-700 dark:text-violet-400'
                                : 'text-rose-700 dark:text-rose-400'
                            }`}
                          >
                            {EVENT_TYPE_LABELS[ev.eventType]}
                          </span>
                          <span className="font-mono text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                            {meta.label} · {formatDateOnlyVN(ev.eventDate)}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {ev.title}
                        </p>
                        {(ev.characterName || ev.location || ev.dayNote) && (
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                            {ev.characterName ? `Cos: ${ev.characterName}` : ''}
                            {ev.characterName && ev.location ? ' · ' : ''}
                            {ev.location || ev.dayNote}
                          </p>
                        )}
                      </button>
                    );
                  })}
                  <div className="px-5 py-3 flex items-center justify-between gap-2 bg-zinc-50/50 dark:bg-zinc-950/30">
                    <button
                      type="button"
                      onClick={() => onCreateEvent('note_day')}
                      className="text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <StickyNote className="w-3.5 h-3.5" />
                      Note ngày sự kiện
                    </button>
                    <button
                      type="button"
                      onClick={() => onCreateEvent('fes')}
                      className="text-xs font-semibold text-rose-700 dark:text-rose-400 hover:underline cursor-pointer"
                    >
                      + Thêm Fes/Shoot
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Recent Reference Moodboard */}
            <div className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
              <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                  Ảnh mẫu gần đây
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('gallery')}
                  className="text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  Tất cả
                </button>
              </div>

              {references.length === 0 ? (
                <div className="p-6 text-center space-y-2">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Chưa có ảnh mẫu nào. Lưu ảnh tóc, layout makeup hoặc WIP để đối chiếu nhanh.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('gallery')}
                    className="text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    Mở kho ảnh mẫu
                  </button>
                </div>
              ) : (
                <div className="p-4 grid grid-cols-2 gap-3">
                  {references.slice(0, 4).map((img) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => onNavigate('gallery')}
                      className="group text-left space-y-1.5 cursor-pointer"
                    >
                      <div className="aspect-[4/3] rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-950">
                        <SafeImage
                          src={img.imageData}
                          alt={img.caption || img.characterName}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                        />
                      </div>
                      <p className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
                        {img.characterName || img.caption || 'Ảnh mẫu'}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface TasksBoardViewProps {
  tasks: CosplayTask[];
  nowMs: number;
  currentUserUid: string;
  isOwner: boolean;
  onCreateTask: (presetCategory?: TaskCategory) => void;
  onSelectTask: (task: CosplayTask) => void;
  onQuickStatusChange: (task: CosplayTask, nextStatus: TaskStatus) => Promise<void>;
  onDuplicateTask: (task: CosplayTask) => Promise<void>;
  onDeleteTask: (task: CosplayTask) => Promise<void>;
  onOpenCompleted: () => void;
}

const ACTIVE_BOARD_COLUMNS: { key: TaskStatus; label: string; next?: TaskStatus }[] = [
  { key: 'todo', label: 'Chờ nhận / Lên lịch', next: 'in_progress' },
  { key: 'in_progress', label: 'Đang thực hiện', next: 'review' },
  { key: 'review', label: 'Chờ khách duyệt', next: 'done' },
  { key: 'done', label: 'Hoàn thành (gần đây)' },
];

export const TasksBoardView: React.FC<TasksBoardViewProps> = ({
  tasks,
  nowMs,
  currentUserUid,
  isOwner,
  onCreateTask,
  onSelectTask,
  onQuickStatusChange,
  onDuplicateTask,
  onDeleteTask,
  onOpenCompleted,
}) => {
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [categoryFilter, setCategoryFilter] = useState<'all' | TaskCategory>('all');
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks
      .filter((t) => t.status !== 'archived')
      .filter((t) => {
        if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          t.characterName.toLowerCase().includes(q) ||
          t.seriesName.toLowerCase().includes(q) ||
          t.clientName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime());
  }, [tasks, categoryFilter, search]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-400">
            Công việc &amp; Đơn hàng khách
          </p>
          <h1 className="mt-0.5 font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
            Bảng đơn hàng Wig, Makeup &amp; Cosplay
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Chỉ hiển thị các đơn dịch vụ đang nhận làm — lịch đi Fes/Shoot cá nhân được tách riêng ở mục Lịch Fes &amp; Shoot.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenCompleted}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-100 text-xs sm:text-sm font-medium px-3.5 whitespace-nowrap cursor-pointer"
          >
            <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>Đối soát phí</span>
          </button>

          <button
            type="button"
            onClick={() => onCreateTask(categoryFilter === 'all' ? 'style_wig' : categoryFilter)}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs sm:text-sm font-medium px-4 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo đơn hàng</span>
          </button>
        </div>
      </div>

      {/* Filters & View Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-200/60 dark:bg-zinc-900 overflow-x-auto">
          {(
            ['all', 'style_wig', 'makeup_test', 'wig_makeup', 'costume', 'prop', 'other'] as const
          ).map((cat) => {
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                {cat === 'all' ? 'Tất cả đơn' : CATEGORY_LABELS[cat]}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative flex-1 sm:w-60">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm nhân vật, khách..."
              className="w-full min-h-[40px] pl-10 pr-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-600/30"
            />
          </div>

          <div className="flex items-center p-1 rounded-xl bg-zinc-200/60 dark:bg-zinc-900 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              aria-label="Chế độ bảng Kanban"
              className={`min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center cursor-pointer ${
                viewMode === 'kanban'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                  : 'text-zinc-500'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="Chế độ danh sách"
              className={`min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                  : 'text-zinc-500'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Kanban Mode */}
      {viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 items-start">
          {ACTIVE_BOARD_COLUMNS.map((col) => {
            const colItems = filtered.filter((t) => t.status === col.key);
            return (
              <div key={col.key} className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    {col.label}
                  </h2>
                  <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                    {colItems.length}
                  </span>
                </div>

                <div className="space-y-3">
                  {colItems.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 p-5 text-center text-xs text-zinc-400">
                      Trống
                    </div>
                  ) : (
                    colItems.map((task) => {
                      const cd = getCountdown(task.deadline, task.status, nowMs);
                      const prog = getChecklistProgress(task.checklist);
                      const pStatus = resolvePaymentStatus(task);
                      const isMakeup =
                        task.category === 'makeup_test' || task.category === 'wig_makeup';

                      return (
                        <article
                          key={task.id}
                          onClick={() => onSelectTask(task)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onSelectTask(task);
                            }
                          }}
                          className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-indigo-400 dark:hover:border-indigo-700 transition-colors overflow-hidden cursor-pointer"
                        >
                          {task.coverImage && (
                            <div className="aspect-[16/9] w-full overflow-hidden bg-zinc-100 dark:bg-zinc-950 border-b border-zinc-100 dark:border-zinc-800">
                              <SafeImage
                                src={task.coverImage}
                                alt={task.title}
                                className="w-full h-full object-cover"
                              />
                            </div>
                          )}

                          <div className="p-4 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                <span
                                  className={
                                    isMakeup
                                      ? 'font-medium text-rose-700 dark:text-rose-400'
                                      : 'font-medium text-indigo-700 dark:text-indigo-400'
                                  }
                                >
                                  {CATEGORY_LABELS[task.category]}
                                </span>
                                {task.characterName ? ` · ${task.characterName}` : ''}
                              </p>

                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={duplicatingId === task.id}
                                  title="Nhân bản đơn nhanh (1 chạm)"
                                  aria-label="Nhân bản đơn này"
                                  onClick={async (e) => {
                                    e.stopPropagation();
                                    setDuplicatingId(task.id);
                                    try {
                                      await onDuplicateTask(task);
                                    } finally {
                                      setDuplicatingId(null);
                                    }
                                  }}
                                  className="p-1.5 -m-0.5 rounded-lg text-zinc-400 hover:text-indigo-700 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 disabled:opacity-50 transition-colors cursor-pointer shrink-0"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                {(isOwner || task.createdBy === currentUserUid) && (
                                  <button
                                    type="button"
                                    title="Xóa đơn này"
                                    aria-label="Xóa đơn này"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setConfirmDeleteId(
                                        confirmDeleteId === task.id ? null : task.id
                                      );
                                    }}
                                    className="p-1.5 -m-0.5 rounded-lg text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer shrink-0"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {confirmDeleteId === task.id && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3 py-2 flex items-center justify-between gap-2"
                              >
                                <span className="text-[11px] font-medium text-red-700 dark:text-red-300">
                                  Xóa đơn này?
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1 rounded-lg text-[11px] font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 cursor-pointer"
                                  >
                                    Hủy
                                  </button>
                                  <button
                                    type="button"
                                    disabled={deletingId === task.id}
                                    onClick={async () => {
                                      setDeletingId(task.id);
                                      try {
                                        await onDeleteTask(task);
                                        setConfirmDeleteId(null);
                                      } finally {
                                        setDeletingId(null);
                                      }
                                    }}
                                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                                  >
                                    {deletingId === task.id ? 'Đang xóa...' : 'Xóa'}
                                  </button>
                                </div>
                              </div>
                            )}

                            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 leading-snug line-clamp-2">
                              {task.title}
                            </h3>

                            {(task.makeupSpecs || task.wigSpecs) && (
                              <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1">
                                {task.makeupSpecs || task.wigSpecs}
                              </p>
                            )}

                            {/* Progress bar */}
                            {prog.total > 0 && (
                              <div className="space-y-1 pt-0.5">
                                <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400 font-mono">
                                  <span>
                                    Checklist {prog.done}/{prog.total}
                                  </span>
                                  <span>{prog.percent}%</span>
                                </div>
                                <div className="h-1 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                                  <div
                                    className="h-full bg-indigo-700 dark:bg-indigo-500"
                                    style={{ width: `${prog.percent}%` }}
                                  />
                                </div>
                              </div>
                            )}

                            <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                              <span
                                className={`font-mono text-xs font-semibold ${
                                  col.key === 'done'
                                    ? pStatus === 'paid'
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : pStatus === 'free'
                                      ? 'text-zinc-500'
                                      : 'text-amber-600 dark:text-amber-400'
                                    : cd.urgency === 'overdue'
                                    ? 'text-red-600 dark:text-red-400'
                                    : cd.urgency === 'critical'
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-zinc-600 dark:text-zinc-300'
                                }`}
                              >
                                {col.key === 'done'
                                  ? PAYMENT_STATUS_LABELS[pStatus]
                                  : cd.compactLabel}
                              </span>

                              {col.next ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void onQuickStatusChange(task, col.next!);
                                  }}
                                  className="text-[11px] font-medium text-indigo-700 dark:text-indigo-400 hover:underline whitespace-nowrap cursor-pointer"
                                >
                                  Sang {STATUS_LABELS[col.next]} &rarr;
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenCompleted();
                                  }}
                                  className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap cursor-pointer"
                                >
                                  Đối soát phí &rarr;
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* High-Density List Mode */
        <div className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[740px]">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                <th className="py-3 px-4">Công việc &amp; Nhân vật</th>
                <th className="py-3 px-4">Hạng mục</th>
                <th className="py-3 px-4">Trạng thái</th>
                <th className="py-3 px-4">Tính phí</th>
                <th className="py-3 px-4 text-right">Checklist</th>
                <th className="py-3 px-4 text-right">Đếm ngược</th>
                <th className="py-3 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-zinc-500">
                    Không có công việc nào khớp bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                filtered.map((task) => {
                  const cd = getCountdown(task.deadline, task.status, nowMs);
                  const prog = getChecklistProgress(task.checklist);
                  const pStatus = resolvePaymentStatus(task);
                  const canDelete = isOwner || task.createdBy === currentUserUid;
                  return (
                    <tr
                      key={task.id}
                      onClick={() => onSelectTask(task)}
                      className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {task.title}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          {task.characterName || '—'}
                          {task.clientName ? ` · Khách: ${task.clientName}` : ''}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                        {CATEGORY_LABELS[task.category]}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                        {STATUS_LABELS[task.status]}
                      </td>
                      <td
                        className={`py-3.5 px-4 text-xs font-medium whitespace-nowrap ${
                          pStatus === 'paid'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : pStatus === 'deposit'
                            ? 'text-amber-600 dark:text-amber-400'
                            : pStatus === 'free'
                            ? 'text-zinc-500'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {PAYMENT_STATUS_LABELS[pStatus]}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                        {prog.total > 0 ? `${prog.done}/${prog.total}` : '—'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            cd.urgency === 'overdue'
                              ? 'text-red-600 dark:text-red-400'
                              : cd.urgency === 'critical'
                              ? 'text-amber-600 dark:text-amber-400'
                              : cd.urgency === 'done'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-zinc-800 dark:text-zinc-200'
                          }`}
                        >
                          {cd.compactLabel}
                        </span>
                      </td>
                      <td
                        className="py-3.5 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            disabled={duplicatingId === task.id}
                            title="Nhân bản đơn nhanh (1 chạm)"
                            aria-label="Nhân bản đơn này"
                            onClick={async () => {
                              setDuplicatingId(task.id);
                              try {
                                await onDuplicateTask(task);
                              } finally {
                                setDuplicatingId(null);
                              }
                            }}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-zinc-400 hover:text-indigo-700 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 disabled:opacity-50 cursor-pointer"
                          >
                            <Copy className="w-4 h-4" />
                          </button>

                          {canDelete &&
                            (confirmDeleteId === task.id ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 rounded-lg text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer"
                                >
                                  Hủy
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingId === task.id}
                                  onClick={async () => {
                                    setDeletingId(task.id);
                                    try {
                                      await onDeleteTask(task);
                                      setConfirmDeleteId(null);
                                    } finally {
                                      setDeletingId(null);
                                    }
                                  }}
                                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                                >
                                  {deletingId === task.id ? '...' : 'Xóa'}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                title="Xóa đơn này"
                                aria-label="Xóa đơn này"
                                onClick={() => setConfirmDeleteId(task.id)}
                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            ))}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
