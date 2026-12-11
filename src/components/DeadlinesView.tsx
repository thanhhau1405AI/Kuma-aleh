import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Share2,
  Trash2,
} from 'lucide-react';
import type { CosplayTask } from '../types';
import { CATEGORY_LABELS, STATUS_LABELS } from '../types';
import {
  buildProgressShareText,
  downloadTaskICS,
  formatDateTimeVN,
  getChecklistProgress,
  getCountdown,
} from '../lib/utils';

interface DeadlinesViewProps {
  tasks: CosplayTask[];
  nowMs: number;
  currentUserUid: string;
  isOwner: boolean;
  onSelectTask: (task: CosplayTask) => void;
  onDeleteTask: (task: CosplayTask) => Promise<void>;
  onToast: (msg: string) => void;
}

export const DeadlinesView: React.FC<DeadlinesViewProps> = ({
  tasks,
  nowMs,
  currentUserUid,
  isOwner,
  onSelectTask,
  onDeleteTask,
  onToast,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const activeSorted = useMemo(() => {
    return tasks
      .filter((t) => t.status !== 'done' && t.status !== 'archived')
      .sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime());
  }, [tasks]);

  const nextSpotlight = activeSorted[0] || null;
  const spotlightCountdown = nextSpotlight
    ? getCountdown(nextSpotlight.deadline, nextSpotlight.status, nowMs)
    : null;

  const groups = useMemo(() => {
    const overdue: CosplayTask[] = [];
    const critical: CosplayTask[] = [];
    const soon: CosplayTask[] = [];
    const later: CosplayTask[] = [];

    activeSorted.forEach((task) => {
      const cd = getCountdown(task.deadline, task.status, nowMs);
      if (cd.urgency === 'overdue') overdue.push(task);
      else if (cd.urgency === 'critical') critical.push(task);
      else if (cd.urgency === 'soon') soon.push(task);
      else later.push(task);
    });

    return [
      { key: 'overdue', title: 'Đã quá hạn — Cần xử lý ngay', tone: 'text-red-600 dark:text-red-400', items: overdue },
      { key: 'critical', title: 'Sắp đến hạn trong 24 giờ', tone: 'text-amber-600 dark:text-amber-400', items: critical },
      { key: 'soon', title: 'Trong 3 ngày tới', tone: 'text-indigo-700 dark:text-indigo-400', items: soon },
      { key: 'later', title: 'Lịch dài hạn', tone: 'text-zinc-700 dark:text-zinc-300', items: later },
    ];
  }, [activeSorted, nowMs]);

  const handleShare = async (e: React.MouseEvent, task: CosplayTask) => {
    e.stopPropagation();
    const text = buildProgressShareText(task, nowMs);
    try {
      if (navigator.share) {
        await navigator.share({ title: task.title, text });
        return;
      }
      await navigator.clipboard.writeText(text);
      onToast('Đã sao chép tiến độ đơn để gửi team/khách.');
    } catch {
      onToast('Không thể chia sẻ tự động.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
          Đếm ngược Deadline
        </h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Theo dõi thời gian còn lại theo từng giây và xuất lịch báo thức trực tiếp sang iPhone Calendar.
        </p>
      </div>

      {/* Focal Anchor: Nearest Deadline Countdown */}
      {nextSpotlight && spotlightCountdown ? (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <p
              className={`text-xs font-semibold flex items-center gap-1.5 ${
                spotlightCountdown.isOverdue
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-indigo-700 dark:text-indigo-400'
              }`}
            >
              {spotlightCountdown.isOverdue ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : (
                <Clock className="w-4 h-4 shrink-0" />
              )}
              <span>
                {spotlightCountdown.isOverdue
                  ? 'Đơn đang quá hạn gần nhất'
                  : 'Deadline kế tiếp cần ưu tiên'}
              </span>
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-zinc-900 dark:text-white leading-snug">
              {nextSpotlight.title}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {CATEGORY_LABELS[nextSpotlight.category]}
              {nextSpotlight.characterName ? ` · ${nextSpotlight.characterName}` : ''}
              {nextSpotlight.clientName ? ` · Khách: ${nextSpotlight.clientName}` : ''}
              {' · '}Hạn: {formatDateTimeVN(nextSpotlight.deadline)}
            </p>
          </div>

          <div className="flex flex-col sm:items-end gap-4">
            <div className="grid grid-cols-4 gap-2 sm:gap-3 text-center">
              {[
                { label: 'Ngày', value: spotlightCountdown.days },
                { label: 'Giờ', value: spotlightCountdown.hours },
                { label: 'Phút', value: spotlightCountdown.minutes },
                { label: 'Giây', value: spotlightCountdown.seconds },
              ].map((unit) => (
                <div
                  key={unit.label}
                  className="min-w-[64px] rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 py-2.5"
                >
                  <div
                    className={`font-mono text-2xl sm:text-3xl font-bold leading-none ${
                      spotlightCountdown.isOverdue
                        ? 'text-red-600 dark:text-red-400'
                        : spotlightCountdown.urgency === 'critical'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-zinc-900 dark:text-white'
                    }`}
                  >
                    {String(unit.value).padStart(2, '0')}
                  </div>
                  <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                    {unit.label}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onSelectTask(nextSpotlight)}
                className="min-h-[40px] px-4 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-medium cursor-pointer"
              >
                Mở chi tiết &amp; checklist
              </button>
              <button
                type="button"
                onClick={() => {
                  downloadTaskICS(nextSpotlight);
                  onToast('Đã tải tệp lịch .ics cho Apple Calendar / Google Calendar.');
                }}
                className="min-h-[40px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                Lịch iPhone
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-10 text-center space-y-2">
          <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
          <p className="text-sm font-semibold text-zinc-900 dark:text-white">
            Không có deadline nào đang chờ xử lý
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Tất cả đơn style wig và dự án cosplay của bạn đều đã hoàn tất.
          </p>
        </div>
      )}

      {/* Grouped Timeline List */}
      <div className="space-y-6">
        {groups
          .filter((g) => g.items.length > 0)
          .map((group) => (
            <section key={group.key} className="space-y-3">
              <h3 className={`text-sm font-semibold ${group.tone}`}>
                {group.title} ({group.items.length})
              </h3>

              <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 divide-y divide-zinc-100 dark:divide-zinc-800">
                {group.items.map((task) => {
                  const cd = getCountdown(task.deadline, task.status, nowMs);
                  const prog = getChecklistProgress(task.checklist);
                  return (
                    <div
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
                      className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {task.title}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          {CATEGORY_LABELS[task.category]}
                          <span aria-hidden="true"> · </span>
                          {STATUS_LABELS[task.status]}
                          {task.characterName ? ` · ${task.characterName}` : ''}
                          {prog.total > 0 ? ` · Checklist ${prog.done}/${prog.total}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                        <div className="sm:text-right">
                          <p
                            className={`font-mono text-sm font-semibold ${
                              cd.urgency === 'overdue'
                                ? 'text-red-600 dark:text-red-400'
                                : cd.urgency === 'critical'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-zinc-900 dark:text-zinc-100'
                            }`}
                          >
                            {cd.isOverdue ? `Trễ ${cd.detailedClock}` : cd.detailedClock}
                          </p>
                          <p className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                            {formatDateTimeVN(task.deadline)}
                          </p>
                        </div>

                        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => {
                              downloadTaskICS(task);
                              onToast('Đã tải tệp lịch .ics.');
                            }}
                            title="Thêm vào Lịch iPhone"
                            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-zinc-500 hover:text-indigo-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                          >
                            <CalendarPlus className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => void handleShare(e, task)}
                            title="Chia sẻ tiến độ"
                            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-zinc-500 hover:text-indigo-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                          >
                            <Share2 className="w-4 h-4" />
                          </button>
                          {(isOwner || task.createdBy === currentUserUid) &&
                            (confirmDeleteId === task.id ? (
                              <div className="inline-flex items-center gap-1 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-2 py-1">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-0.5 rounded-md text-[11px] font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 cursor-pointer"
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
                                  className="px-2 py-0.5 rounded-md text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                                >
                                  {deletingId === task.id ? '...' : 'Xóa'}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(task.id)}
                                title="Xóa đơn này"
                                aria-label="Xóa đơn này"
                                className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
      </div>
    </div>
  );
};
