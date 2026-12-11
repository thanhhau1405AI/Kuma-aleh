import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  CalendarPlus,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  MapPin,
  Pencil,
  Plus,
  Share2,
  Sparkles,
  StickyNote,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  ChecklistItem,
  CosplayEvent,
  CosplayTask,
  EventStatus,
  EventType,
} from '../types';
import {
  CATEGORY_LABELS,
  EVENT_PACKING_TEMPLATES,
  EVENT_STATUS_LABELS,
  EVENT_TYPE_DESCRIPTIONS,
  EVENT_TYPE_LABELS,
} from '../types';
import type { CreateEventInput } from '../lib/firestoreService';
import {
  buildEventShareText,
  downloadEventICS,
  formatDateOnlyVN,
  formatWeekdayDateVN,
  generateSafeId,
  getChecklistProgress,
  getEventDaysMeta,
  toLocalDateInput,
} from '../lib/utils';

interface EventsCalendarViewProps {
  events: CosplayEvent[];
  tasks: CosplayTask[];
  nowMs: number;
  currentUserUid: string;
  isOwner: boolean;
  defaultReminderHours: number;
  initialOpenFormType?: EventType | null;
  onClearInitialForm?: () => void;
  onCreateEvent: (input: CreateEventInput) => Promise<void>;
  onUpdateEvent: (
    eventId: string,
    updates: Partial<
      Omit<CosplayEvent, 'id' | 'workspaceId' | 'createdBy' | 'createdAt' | 'updatedAt'>
    >
  ) => Promise<void>;
  onDeleteEvent: (eventId: string) => Promise<void>;
  onSelectTask: (task: CosplayTask) => void;
  onToast: (msg: string) => void;
}

const WEEKDAY_HEADERS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const EVENT_TYPE_OPTIONS: {
  key: EventType;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}[] = [
  { key: 'fes', icon: Sparkles, accent: 'text-rose-700 dark:text-rose-400' },
  { key: 'shoot', icon: Camera, accent: 'text-violet-700 dark:text-violet-400' },
  { key: 'meetup', icon: Users, accent: 'text-sky-700 dark:text-sky-400' },
  { key: 'note_day', icon: StickyNote, accent: 'text-amber-700 dark:text-amber-400' },
];

function isEventOnDate(ev: CosplayEvent, dateStr: string): boolean {
  if (ev.eventDate === dateStr) return true;
  if (ev.endDate && ev.endDate >= ev.eventDate) {
    return dateStr >= ev.eventDate && dateStr <= ev.endDate;
  }
  return false;
}

function getTaskDateStr(task: CosplayTask): string {
  return task.deadline ? task.deadline.slice(0, 10) : '';
}

export const EventsCalendarView: React.FC<EventsCalendarViewProps> = ({
  events,
  tasks,
  nowMs,
  currentUserUid,
  isOwner,
  defaultReminderHours,
  initialOpenFormType,
  onClearInitialForm,
  onCreateEvent,
  onUpdateEvent,
  onDeleteEvent,
  onSelectTask,
  onToast,
}) => {
  const todayStr = toLocalDateInput(new Date(nowMs));
  const [viewYear, setViewYear] = useState(() => new Date(nowMs).getFullYear());
  const [viewMonth, setViewMonth] = useState(() => new Date(nowMs).getMonth()); // 0-indexed
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [listFilter, setListFilter] = useState<'all' | EventType | 'past'>('all');

  // Quick day note inline composer
  const [quickNoteTitle, setQuickNoteTitle] = useState('');
  const [quickNoteBody, setQuickNoteBody] = useState('');
  const [savingQuickNote, setSavingQuickNote] = useState(false);

  // Separate Personal Event Modal/Drawer Editor
  const [formOpen, setFormOpen] = useState(Boolean(initialOpenFormType));
  const [editingEvent, setEditingEvent] = useState<CosplayEvent | null>(null);
  const [eventType, setEventType] = useState<EventType>(initialOpenFormType || 'fes');
  const [title, setTitle] = useState('');
  const [eventDate, setEventDate] = useState(todayStr);
  const [endDate, setEndDate] = useState('');
  const [startTime, setStartTime] = useState('08:30');
  const [location, setLocation] = useState('');
  const [characterName, setCharacterName] = useState('');
  const [seriesName, setSeriesName] = useState('');
  const [roleOrPlan, setRoleOrPlan] = useState('');
  const [companions, setCompanions] = useState('');
  const [dayNote, setDayNote] = useState('');
  const [status, setStatus] = useState<EventStatus>('planned');
  const [reminderHoursBefore, setReminderHoursBefore] = useState(defaultReminderHours || 24);
  const [packingChecklist, setPackingChecklist] = useState<ChecklistItem[]>(() =>
    EVENT_PACKING_TEMPLATES[initialOpenFormType || 'fes'].map((text, idx) => ({
      id: `pk_${idx}`,
      text,
      done: false,
    }))
  );
  const [packingTouched, setPackingTouched] = useState(false);
  const [newPackingText, setNewPackingText] = useState('');
  const [savingForm, setSavingForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteEventId, setConfirmDeleteEventId] = useState<string | null>(null);
  const [deletingEventId, setDeletingEventId] = useState<string | null>(null);
  const [duplicatingEventId, setDuplicatingEventId] = useState<string | null>(null);
  const [confirmDeleteInModal, setConfirmDeleteInModal] = useState(false);

  const openCreateForm = (type: EventType, targetDate?: string) => {
    const dt = targetDate || selectedDate || todayStr;
    setEditingEvent(null);
    setEventType(type);
    setTitle('');
    setEventDate(dt);
    setEndDate('');
    setStartTime(type === 'note_day' ? '' : '08:30');
    setLocation('');
    setCharacterName('');
    setSeriesName('');
    setRoleOrPlan('');
    setCompanions('');
    setDayNote('');
    setStatus(type === 'note_day' ? 'confirmed' : 'planned');
    setReminderHoursBefore(defaultReminderHours || 24);
    setPackingChecklist(
      EVENT_PACKING_TEMPLATES[type].map((text, idx) => ({
        id: generateSafeId(`pk${idx}`),
        text,
        done: false,
      }))
    );
    setPackingTouched(false);
    setNewPackingText('');
    setFormError(null);
    setFormOpen(true);
  };

  const openEditForm = (ev: CosplayEvent) => {
    setEditingEvent(ev);
    setEventType(ev.eventType);
    setTitle(ev.title);
    setEventDate(ev.eventDate);
    setEndDate(ev.endDate || '');
    setStartTime(ev.startTime || '');
    setLocation(ev.location || '');
    setCharacterName(ev.characterName || '');
    setSeriesName(ev.seriesName || '');
    setRoleOrPlan(ev.roleOrPlan || '');
    setCompanions(ev.companions || '');
    setDayNote(ev.dayNote || '');
    setStatus(ev.status);
    setReminderHoursBefore(ev.reminderHoursBefore || 24);
    setPackingChecklist(ev.packingChecklist || []);
    setPackingTouched(true);
    setNewPackingText('');
    setFormError(null);
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingEvent(null);
    setFormError(null);
    setConfirmDeleteInModal(false);
    if (onClearInitialForm) onClearInitialForm();
  };

  // Active work orders (for subtle calendar conflict indicator)
  const activeWorkTasks = useMemo(
    () => tasks.filter((t) => t.status !== 'done' && t.status !== 'archived'),
    [tasks]
  );

  // Calendar grid days (Monday-first 6-week or 5-week grid)
  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const lastDay = new Date(viewYear, viewMonth + 1, 0);
    // JS getDay(): 0 = Sun, 1 = Mon ... 6 = Sat -> convert to Mon=0 .. Sun=6
    const startOffset = (firstDay.getDay() + 6) % 7;
    const totalDays = lastDay.getDate();
    const cells: { dateStr: string; dayNum: number; inMonth: boolean }[] = [];

    // Leading days from previous month
    const prevMonthLast = new Date(viewYear, viewMonth, 0).getDate();
    for (let i = startOffset - 1; i >= 0; i--) {
      const d = new Date(viewYear, viewMonth - 1, prevMonthLast - i);
      cells.push({
        dateStr: toLocalDateInput(d),
        dayNum: d.getDate(),
        inMonth: false,
      });
    }

    // Current month days
    for (let day = 1; day <= totalDays; day++) {
      const d = new Date(viewYear, viewMonth, day);
      cells.push({
        dateStr: toLocalDateInput(d),
        dayNum: day,
        inMonth: true,
      });
    }

    // Trailing days to complete row
    const remainder = cells.length % 7;
    if (remainder > 0) {
      const fill = 7 - remainder;
      for (let i = 1; i <= fill; i++) {
        const d = new Date(viewYear, viewMonth + 1, i);
        cells.push({
          dateStr: toLocalDateInput(d),
          dayNum: d.getDate(),
          inMonth: false,
        });
      }
    }

    return cells;
  }, [viewYear, viewMonth]);

  // Metrics
  const upcomingPersonalEvents = useMemo(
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

  const upcomingFesShootCount = useMemo(
    () => upcomingPersonalEvents.filter((e) => e.eventType !== 'note_day').length,
    [upcomingPersonalEvents]
  );

  const noteDaysCount = useMemo(
    () => events.filter((e) => e.eventType === 'note_day' || Boolean(e.dayNote.trim())).length,
    [events]
  );

  const conflictDaysCount = useMemo(() => {
    const taskDates = new Set(activeWorkTasks.map(getTaskDateStr).filter(Boolean));
    const conflictingEventDates = new Set<string>();
    upcomingPersonalEvents.forEach((ev) => {
      if (taskDates.has(ev.eventDate)) {
        conflictingEventDates.add(ev.eventDate);
      }
    });
    return conflictingEventDates.size;
  }, [activeWorkTasks, upcomingPersonalEvents]);

  const nearestEvent = upcomingPersonalEvents[0] || null;

  // Selected day data
  const selectedDayEvents = useMemo(
    () =>
      events
        .filter((ev) => isEventOnDate(ev, selectedDate))
        .sort((a, b) => (a.startTime || '99:99').localeCompare(b.startTime || '99:99')),
    [events, selectedDate]
  );

  const selectedDayTasks = useMemo(
    () => activeWorkTasks.filter((t) => getTaskDateStr(t) === selectedDate),
    [activeWorkTasks, selectedDate]
  );

  const selectedDayMeta = getEventDaysMeta(selectedDate, nowMs);

  // Filtered list below calendar
  const filteredEventsList = useMemo(() => {
    return [...events]
      .filter((ev) => {
        const isPastOrDone =
          ev.status === 'done' ||
          ev.status === 'cancelled' ||
          (ev.endDate || ev.eventDate) < todayStr;
        if (listFilter === 'past') return isPastOrDone;
        if (isPastOrDone) return false;
        if (listFilter === 'all') return true;
        return ev.eventType === listFilter;
      })
      .sort((a, b) =>
        listFilter === 'past'
          ? b.eventDate.localeCompare(a.eventDate)
          : a.eventDate.localeCompare(b.eventDate)
      );
  }, [events, listFilter, todayStr]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    const now = new Date(nowMs);
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedDate(todayStr);
  };

  const handleQuickSaveDayNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickNoteTitle.trim() && !quickNoteBody.trim()) return;
    setSavingQuickNote(true);
    try {
      await onCreateEvent({
        eventType: 'note_day',
        title: quickNoteTitle.trim() || `Note ngày ${formatDateOnlyVN(selectedDate)}`,
        eventDate: selectedDate,
        endDate: '',
        startTime: '',
        location: '',
        characterName: '',
        seriesName: '',
        roleOrPlan: '',
        companions: '',
        dayNote: quickNoteBody.trim(),
        status: 'confirmed',
        reminderHoursBefore: 24,
        packingChecklist: [],
      });
      setQuickNoteTitle('');
      setQuickNoteBody('');
      onToast(`Đã lưu note cho ngày ${formatDateOnlyVN(selectedDate)}.`);
    } finally {
      setSavingQuickNote(false);
    }
  };

  const handleSelectEventTypeInForm = (nextType: EventType) => {
    setEventType(nextType);
    if (!packingTouched) {
      setPackingChecklist(
        EVENT_PACKING_TEMPLATES[nextType].map((text, idx) => ({
          id: generateSafeId(`pk${idx}`),
          text,
          done: false,
        }))
      );
    }
    if (nextType === 'note_day' && !editingEvent) {
      setStartTime('');
    } else if (!startTime && !editingEvent) {
      setStartTime('08:30');
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Vui lòng nhập tên sự kiện hoặc tiêu đề note.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
      setFormError('Vui lòng chọn ngày sự kiện hợp lệ.');
      return;
    }
    if (endDate && endDate < eventDate) {
      setFormError('Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.');
      return;
    }

    setSavingForm(true);
    setFormError(null);
    try {
      const payload: CreateEventInput = {
        eventType,
        title: title.trim(),
        eventDate,
        endDate: endDate || '',
        startTime: startTime || '',
        location: location.trim(),
        characterName: characterName.trim(),
        seriesName: seriesName.trim(),
        roleOrPlan: roleOrPlan.trim(),
        companions: companions.trim(),
        dayNote: dayNote.trim(),
        status,
        reminderHoursBefore,
        packingChecklist: eventType === 'note_day' ? [] : packingChecklist,
      };

      if (editingEvent) {
        await onUpdateEvent(editingEvent.id, payload);
        onToast('Đã cập nhật lịch sự kiện cá nhân.');
      } else {
        await onCreateEvent(payload);
        onToast(
          eventType === 'note_day'
            ? `Đã lưu note sự kiện ngày ${formatDateOnlyVN(eventDate)}.`
            : 'Đã thêm vào Lịch Fes & Shoot cá nhân.'
        );
      }

      // Jump calendar view to the saved date
      const [sy, sm] = eventDate.split('-').map(Number);
      if (sy && sm) {
        setViewYear(sy);
        setViewMonth(sm - 1);
      }
      setSelectedDate(eventDate);
      closeForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu lịch sự kiện.');
    } finally {
      setSavingForm(false);
    }
  };

  const handleTogglePackingItem = async (ev: CosplayEvent, itemId: string) => {
    const nextList = ev.packingChecklist.map((item) =>
      item.id === itemId ? { ...item, done: !item.done } : item
    );
    await onUpdateEvent(ev.id, { packingChecklist: nextList });
  };

  const handleDuplicateEvent = async (ev: CosplayEvent) => {
    setDuplicatingEventId(ev.id);
    try {
      const shiftPlusOneDay = (dateStr: string): string => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
        const [y, m, d] = dateStr.split('-').map(Number);
        const next = new Date(y, m - 1, d + 1);
        return toLocalDateInput(next);
      };
      const nextDate = shiftPlusOneDay(ev.eventDate);
      const nextEndDate = ev.endDate ? shiftPlusOneDay(ev.endDate) : '';
      await onCreateEvent({
        eventType: ev.eventType,
        title: `${ev.title} (Ngày tiếp)`,
        eventDate: nextDate,
        endDate: nextEndDate,
        startTime: ev.startTime || '',
        location: ev.location || '',
        characterName: ev.characterName || '',
        seriesName: ev.seriesName || '',
        roleOrPlan: ev.roleOrPlan || '',
        companions: ev.companions || '',
        dayNote: ev.dayNote || '',
        status: ev.eventType === 'note_day' ? 'confirmed' : 'planned',
        reminderHoursBefore: ev.reminderHoursBefore || 24,
        packingChecklist: (ev.packingChecklist || []).map((item, idx) => ({
          id: generateSafeId(`pkd${idx}`),
          text: item.text,
          done: false,
        })),
      });
      const [sy, sm] = nextDate.split('-').map(Number);
      if (sy && sm) {
        setViewYear(sy);
        setViewMonth(sm - 1);
      }
      setSelectedDate(nextDate);
      onToast(`Đã nhân bản lịch sang ngày ${formatDateOnlyVN(nextDate)}!`);
    } finally {
      setDuplicatingEventId(null);
    }
  };

  const handleShareEvent = async (ev: CosplayEvent) => {
    const text = buildEventShareText(ev);
    try {
      if (navigator.share) {
        await navigator.share({ title: ev.title, text });
        return;
      }
      await navigator.clipboard.writeText(text);
      onToast('Đã sao chép lịch sự kiện để gửi bạn bè / photographer.');
    } catch {
      onToast('Không thể chia sẻ tự động.');
    }
  };

  const monthLabel = new Intl.DateTimeFormat('vi-VN', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(viewYear, viewMonth, 1));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-rose-700 dark:text-rose-400">
            Sự kiện cá nhân · Tách riêng khỏi đơn hàng khách
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
            Lịch Fes, Shoot &amp; Note ngày sự kiện
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Quản lý lịch đi Fes, buổi shoot cá nhân, ghi chú các ngày quan trọng và phát hiện ngày trùng deadline đơn hàng.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openCreateForm('note_day', selectedDate)}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-100 text-xs sm:text-sm font-medium px-3.5 whitespace-nowrap cursor-pointer"
          >
            <StickyNote className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>Note ngày sự kiện</span>
          </button>
          <button
            type="button"
            onClick={() => openCreateForm('fes', selectedDate)}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-medium px-4 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm Fes / Shoot</span>
          </button>
        </div>
      </div>

      {/* 4-Column Personal Event Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 divide-y sm:divide-y-0 divide-x-0 sm:divide-x divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
        <div className="p-4 sm:p-5">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Lịch Fes / Shoot sắp tới</p>
          <p className="mt-1.5 font-mono text-2xl sm:text-3xl font-bold text-rose-700 dark:text-rose-400">
            {upcomingFesShootCount}
          </p>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            sự kiện bạn dự định đi
          </p>
        </div>

        <div className="p-4 sm:p-5 border-l border-zinc-200 dark:border-zinc-800 sm:border-l-0">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Ngày đã ghi note</p>
          <p className="mt-1.5 font-mono text-2xl sm:text-3xl font-bold text-amber-600 dark:text-amber-400">
            {noteDaysCount}
          </p>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            ngày có ghi chú dặn dò
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Sự kiện gần nhất</p>
          <p className="mt-1.5 font-mono text-lg sm:text-xl font-bold text-zinc-900 dark:text-white truncate">
            {nearestEvent ? getEventDaysMeta(nearestEvent.eventDate, nowMs).label : 'Trống'}
          </p>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 truncate">
            {nearestEvent
              ? `${formatDateOnlyVN(nearestEvent.eventDate)} · ${nearestEvent.title}`
              : 'Chưa có lịch nào'}
          </p>
        </div>

        <div className="p-4 sm:p-5 border-l border-zinc-200 dark:border-zinc-800 sm:border-l-0">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Ngày trùng hạn đơn hàng</p>
          <p
            className={`mt-1.5 font-mono text-2xl sm:text-3xl font-bold ${
              conflictDaysCount > 0
                ? 'text-indigo-700 dark:text-indigo-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {conflictDaysCount}
          </p>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            {conflictDaysCount > 0 ? 'cần sắp xếp lịch giao đồ' : 'không trùng ngày đi chơi'}
          </p>
        </div>
      </div>

      {/* Main Split: Interactive Monthly Calendar (Left 7 cols) + Selected Day Notebook (Right 5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Monthly Calendar */}
        <div className="lg:col-span-7 rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              <h2 className="font-display text-base font-bold text-zinc-900 dark:text-white capitalize">
                {monthLabel}
              </h2>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleJumpToday}
                className="min-h-[36px] px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Hôm nay
              </button>
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Tháng trước"
                className="min-w-[36px] min-h-[36px] rounded-lg border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Tháng sau"
                className="min-w-[36px] min-h-[36px] rounded-lg border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Weekday Row */}
          <div className="grid grid-cols-7 border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50">
            {WEEKDAY_HEADERS.map((day) => (
              <div
                key={day}
                className="py-2 text-center text-[11px] font-semibold text-zinc-500 dark:text-zinc-400"
              >
                {day}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 divide-x divide-y divide-zinc-100 dark:divide-zinc-800/80">
            {calendarCells.map((cell) => {
              const dayEvents = events.filter(
                (ev) => ev.status !== 'cancelled' && isEventOnDate(ev, cell.dateStr)
              );
              const dayTasks = activeWorkTasks.filter((t) => getTaskDateStr(t) === cell.dateStr);
              const isSelected = cell.dateStr === selectedDate;
              const isToday = cell.dateStr === todayStr;

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => setSelectedDate(cell.dateStr)}
                  className={`min-h-[68px] sm:min-h-[86px] p-1.5 sm:p-2 text-left flex flex-col justify-between transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-rose-50/80 dark:bg-rose-950/35 ring-1 ring-inset ring-rose-500/70'
                      : cell.inMonth
                      ? 'bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                      : 'bg-zinc-50/60 dark:bg-zinc-950/60 text-zinc-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`font-mono text-xs font-semibold ${
                        isToday
                          ? 'text-rose-700 dark:text-rose-400 underline underline-offset-4'
                          : cell.inMonth
                          ? 'text-zinc-800 dark:text-zinc-200'
                          : 'text-zinc-400 dark:text-zinc-600'
                      }`}
                    >
                      {cell.dayNum}
                    </span>
                    {dayEvents.length + dayTasks.length > 0 && (
                      <span className="font-mono text-[10px] text-zinc-400">
                        {dayEvents.length > 0 ? `${dayEvents.length}sk` : ''}
                      </span>
                    )}
                  </div>

                  <div className="space-y-0.5 mt-1 overflow-hidden">
                    {dayEvents.slice(0, 2).map((ev) => (
                      <p
                        key={ev.id}
                        className={`text-[10px] leading-tight truncate font-medium ${
                          ev.eventType === 'note_day'
                            ? 'text-amber-700 dark:text-amber-400'
                            : ev.eventType === 'shoot'
                            ? 'text-violet-700 dark:text-violet-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {ev.eventType === 'note_day' ? '✎ ' : ''}
                        {ev.title}
                      </p>
                    ))}
                    {dayTasks.length > 0 && (
                      <p className="text-[10px] leading-tight truncate font-medium text-indigo-700 dark:text-indigo-400">
                        Đơn ({dayTasks.length})
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Quiet Legend */}
          <div className="px-4 py-2.5 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-zinc-500 dark:text-zinc-400">
            <span className="text-rose-700 dark:text-rose-400 font-medium">■ Đi Fes / Meetup</span>
            <span className="text-violet-700 dark:text-violet-400 font-medium">■ Shoot cá nhân</span>
            <span className="text-amber-700 dark:text-amber-400 font-medium">✎ Note ngày sự kiện</span>
            <span className="text-indigo-700 dark:text-indigo-400 font-medium">■ Hạn đơn khách</span>
          </div>
        </div>

        {/* Selected Day Notebook & Events Panel */}
        <div className="lg:col-span-5 rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-rose-700 dark:text-rose-400">
                {selectedDayMeta.label}
              </p>
              <h2 className="font-display text-base sm:text-lg font-bold text-zinc-900 dark:text-white capitalize">
                {formatWeekdayDateVN(selectedDate)}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => openCreateForm('fes', selectedDate)}
              className="min-h-[36px] px-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Thêm lịch
            </button>
          </div>

          <div className="p-5 space-y-5">
            {/* Personal Events & Notes on Selected Day */}
            {selectedDayEvents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 p-4 text-center space-y-1">
                <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Ngày này chưa có lịch Fes, Shoot hay note nào
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Bạn có thể ghi nhanh một note ngày bên dưới hoặc bấm &ldquo;Thêm lịch&rdquo;.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {selectedDayEvents.map((ev) => {
                  const canManage = isOwner || ev.createdBy === currentUserUid;
                  const prog = getChecklistProgress(ev.packingChecklist);
                  return (
                    <div
                      key={ev.id}
                      className="pb-4 border-b border-zinc-100 dark:border-zinc-800 last:border-b-0 last:pb-0 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            <span
                              className={
                                ev.eventType === 'note_day'
                                  ? 'font-semibold text-amber-700 dark:text-amber-400'
                                  : ev.eventType === 'shoot'
                                  ? 'font-semibold text-violet-700 dark:text-violet-400'
                                  : 'font-semibold text-rose-700 dark:text-rose-400'
                              }
                            >
                              {EVENT_TYPE_LABELS[ev.eventType]}
                            </span>
                            <span aria-hidden="true"> · </span>
                            <span>{EVENT_STATUS_LABELS[ev.status]}</span>
                            {ev.startTime ? ` · ${ev.startTime}` : ''}
                          </p>
                          <h3 className="mt-0.5 text-sm font-semibold text-zinc-900 dark:text-white leading-snug">
                            {ev.title}
                          </h3>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={duplicatingEventId === ev.id}
                            onClick={() => void handleDuplicateEvent(ev)}
                            title="Nhân bản sang ngày hôm sau (+1 ngày)"
                            aria-label="Nhân bản sự kiện sang ngày hôm sau"
                            className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-zinc-500 hover:text-indigo-700 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditForm(ev)}
                            aria-label="Sửa sự kiện"
                            className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              downloadEventICS(ev);
                              onToast('Đã tải tệp lịch .ics cho iPhone Calendar.');
                            }}
                            aria-label="Xuất lịch iPhone"
                            className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-zinc-500 hover:text-indigo-700 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                          >
                            <CalendarPlus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Event Details */}
                      <div className="space-y-1 text-xs text-zinc-600 dark:text-zinc-300">
                        {ev.location && (
                          <p className="flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                            <span>{ev.location}</span>
                          </p>
                        )}
                        {ev.characterName && (
                          <p>
                            Cos nhân vật:{' '}
                            <strong className="text-zinc-900 dark:text-zinc-100">
                              {ev.characterName}
                            </strong>
                            {ev.seriesName ? ` (${ev.seriesName})` : ''}
                          </p>
                        )}
                        {ev.companions && <p>Đi cùng / Photo: {ev.companions}</p>}
                        {ev.roleOrPlan && <p>Kế hoạch: {ev.roleOrPlan}</p>}
                      </div>

                      {ev.dayNote && (
                        <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/70 dark:border-amber-900/50 px-3 py-2.5 text-xs text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed">
                          {ev.dayNote}
                        </div>
                      )}

                      {/* Inline Packing Checklist */}
                      {ev.packingChecklist.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          <p className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 font-mono">
                            Đồ mang theo ({prog.done}/{prog.total})
                          </p>
                          <div className="space-y-1">
                            {ev.packingChecklist.map((item) => (
                              <label
                                key={item.id}
                                className="flex items-start gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={item.done}
                                  onChange={() => void handleTogglePackingItem(ev, item.id)}
                                  className="mt-0.5 w-3.5 h-3.5 rounded border-zinc-300 dark:border-zinc-700 text-rose-600"
                                />
                                <span
                                  className={
                                    item.done ? 'line-through text-zinc-400' : ''
                                  }
                                >
                                  {item.text}
                                </span>
                              </label>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px]">
                        {ev.status !== 'done' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await onUpdateEvent(ev.id, { status: 'done' });
                              onToast('Đã đánh dấu hoàn tất sự kiện.');
                            }}
                            className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Đánh dấu đã đi
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleShareEvent(ev)}
                          className="font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          Chia sẻ
                        </button>
                        {canManage &&
                          (confirmDeleteEventId === ev.id ? (
                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-2 py-0.5">
                              <span className="text-red-700 dark:text-red-300 font-medium">
                                Xóa lịch này?
                              </span>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteEventId(null)}
                                className="px-1.5 py-0.5 rounded bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 cursor-pointer"
                              >
                                Hủy
                              </button>
                              <button
                                type="button"
                                disabled={deletingEventId === ev.id}
                                onClick={async () => {
                                  setDeletingEventId(ev.id);
                                  try {
                                    await onDeleteEvent(ev.id);
                                    setConfirmDeleteEventId(null);
                                    onToast('Đã xóa sự kiện khỏi lịch.');
                                  } finally {
                                    setDeletingEventId(null);
                                  }
                                }}
                                className="px-2 py-0.5 rounded bg-red-600 hover:bg-red-700 text-white font-semibold disabled:opacity-60 cursor-pointer"
                              >
                                {deletingEventId === ev.id ? '...' : 'Xóa'}
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteEventId(ev.id)}
                              className="font-medium text-red-600 dark:text-red-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Xóa lịch
                            </button>
                          ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Cross-reference: Work Orders due on this exact day */}
            {selectedDayTasks.length > 0 && (
              <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-400 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  Đơn hàng đến hạn ngày này ({selectedDayTasks.length})
                </p>
                <div className="space-y-1.5">
                  {selectedDayTasks.map((task) => (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => onSelectTask(task)}
                      className="w-full p-2.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 hover:bg-indigo-100/80 dark:hover:bg-indigo-950/50 text-left transition-colors cursor-pointer"
                    >
                      <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {task.title}
                      </p>
                      <p className="text-[11px] text-zinc-600 dark:text-zinc-400 truncate">
                        {CATEGORY_LABELS[task.category]}
                        {task.clientName ? ` · Khách: ${task.clientName}` : ''}
                        {' · '}Giờ hạn {task.deadline.slice(11, 16)}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Ultra-fast Quick Note Form for the Selected Day */}
            <form
              onSubmit={(e) => void handleQuickSaveDayNote(e)}
              className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5"
            >
              <label className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                <StickyNote className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                Ghi nhanh note cho ngày {formatDateOnlyVN(selectedDate)}
              </label>
              <input
                type="text"
                maxLength={140}
                value={quickNoteTitle}
                onChange={(e) => setQuickNoteTitle(e.target.value)}
                placeholder="VD: Ngày mở bán vé Fes / Hẹn lấy đồ / Đi phụ chụp..."
                className="w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
              />
              <textarea
                rows={2}
                maxLength={2000}
                value={quickNoteBody}
                onChange={(e) => setQuickNoteBody(e.target.value)}
                placeholder="Chi tiết cần nhớ (giờ mở link, địa chỉ, lưu ý thời tiết...)"
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 p-2.5 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30 resize-none"
              />
              <button
                type="submit"
                disabled={savingQuickNote || (!quickNoteTitle.trim() && !quickNoteBody.trim())}
                className="w-full min-h-[40px] rounded-xl bg-zinc-900 dark:bg-zinc-100 hover:opacity-90 disabled:opacity-40 text-white dark:text-zinc-900 text-xs font-semibold cursor-pointer"
              >
                {savingQuickNote ? 'Đang lưu note...' : `Lưu note ngày ${formatDateOnlyVN(selectedDate)}`}
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Upcoming Personal Events & Notes List */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-white">
            Danh sách sự kiện &amp; ngày đã note
          </h2>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-200/60 dark:bg-zinc-900 overflow-x-auto">
            {(
              [
                { key: 'all', label: 'Sắp tới' },
                { key: 'fes', label: 'Đi Fes' },
                { key: 'shoot', label: 'Shoot cá nhân' },
                { key: 'meetup', label: 'Off / Meetup' },
                { key: 'note_day', label: 'Note ngày' },
                { key: 'past', label: 'Đã qua / Xong' },
              ] as const
            ).map((tab) => {
              const active = listFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setListFilter(tab.key)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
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
        </div>

        {filteredEventsList.length === 0 ? (
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center space-y-2">
            <CalendarDays className="w-6 h-6 text-zinc-400 mx-auto" />
            <p className="text-sm font-semibold text-zinc-900 dark:text-white">
              Chưa có sự kiện nào trong mục này
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Bấm &ldquo;Thêm Fes / Shoot&rdquo; hoặc chọn một ngày trên lịch để ghi note sự kiện.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 divide-y divide-zinc-100 dark:divide-zinc-800">
            {filteredEventsList.map((ev) => {
              const daysMeta = getEventDaysMeta(ev.eventDate, nowMs);
              const prog = getChecklistProgress(ev.packingChecklist);
              const conflictTasks = activeWorkTasks.filter(
                (t) => getTaskDateStr(t) === ev.eventDate
              );

              return (
                <div
                  key={ev.id}
                  onClick={() => {
                    const [sy, sm] = ev.eventDate.split('-').map(Number);
                    if (sy && sm) {
                      setViewYear(sy);
                      setViewMonth(sm - 1);
                    }
                    setSelectedDate(ev.eventDate);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedDate(ev.eventDate);
                    }
                  }}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors cursor-pointer"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      <span
                        className={
                          ev.eventType === 'note_day'
                            ? 'font-semibold text-amber-700 dark:text-amber-400'
                            : ev.eventType === 'shoot'
                            ? 'font-semibold text-violet-700 dark:text-violet-400'
                            : 'font-semibold text-rose-700 dark:text-rose-400'
                        }
                      >
                        {EVENT_TYPE_LABELS[ev.eventType]}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span>{EVENT_STATUS_LABELS[ev.status]}</span>
                      {ev.characterName ? ` · Cos: ${ev.characterName}` : ''}
                      {prog.total > 0 ? ` · Đồ mang: ${prog.done}/${prog.total}` : ''}
                    </p>

                    <h3 className="text-sm sm:text-base font-semibold text-zinc-900 dark:text-white truncate">
                      {ev.title}
                    </h3>

                    <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1">
                      {ev.location ? `${ev.location}` : ''}
                      {ev.location && ev.dayNote ? ' · ' : ''}
                      {ev.dayNote || ev.roleOrPlan || 'Chưa có ghi chú thêm'}
                    </p>

                    {conflictTasks.length > 0 && (
                      <p className="text-[11px] font-medium text-indigo-700 dark:text-indigo-400">
                        Lưu ý: Có {conflictTasks.length} đơn hàng khách đến hạn cùng ngày này
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                    <div className="sm:text-right">
                      <p
                        className={`font-mono text-xs sm:text-sm font-semibold ${
                          daysMeta.isToday
                            ? 'text-rose-600 dark:text-rose-400'
                            : daysMeta.isSoon
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-zinc-800 dark:text-zinc-200'
                        }`}
                      >
                        {daysMeta.label}
                      </p>
                      <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                        {formatDateOnlyVN(ev.eventDate)}
                        {ev.endDate ? ` → ${formatDateOnlyVN(ev.endDate)}` : ''}
                        {ev.startTime ? ` · ${ev.startTime}` : ''}
                      </p>
                    </div>

                    <div
                      className="flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={duplicatingEventId === ev.id}
                        onClick={() => void handleDuplicateEvent(ev)}
                        title="Nhân bản sang ngày hôm sau (+1 ngày)"
                        aria-label="Nhân bản sự kiện sang ngày hôm sau"
                        className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-zinc-500 hover:text-indigo-700 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditForm(ev)}
                        title="Chỉnh sửa"
                        className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          downloadEventICS(ev);
                          onToast('Đã tải tệp lịch .ics.');
                        }}
                        title="Thêm vào Lịch iPhone"
                        className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-zinc-500 hover:text-indigo-700 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <CalendarPlus className="w-4 h-4" />
                      </button>
                      {(isOwner || ev.createdBy === currentUserUid) &&
                        (confirmDeleteEventId === ev.id ? (
                          <div className="inline-flex items-center gap-1 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-2 py-1">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteEventId(null)}
                              className="px-2 py-0.5 rounded-md text-[11px] font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 cursor-pointer"
                            >
                              Hủy
                            </button>
                            <button
                              type="button"
                              disabled={deletingEventId === ev.id}
                              onClick={async () => {
                                setDeletingEventId(ev.id);
                                try {
                                  await onDeleteEvent(ev.id);
                                  setConfirmDeleteEventId(null);
                                  onToast('Đã xóa sự kiện khỏi lịch.');
                                } finally {
                                  setDeletingEventId(null);
                                }
                              }}
                              className="px-2 py-0.5 rounded-md text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                            >
                              {deletingEventId === ev.id ? '...' : 'Xóa'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteEventId(ev.id)}
                            title="Xóa lịch này (đổi lịch / không đi nữa)"
                            aria-label="Xóa lịch này"
                            className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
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
        )}
      </div>

      {/* Dedicated Personal Event / Day Note Modal Drawer (Separated completely from Work Orders) */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex justify-end"
          onClick={closeForm}
        >
          <div
            className="w-full max-w-xl h-full bg-white dark:bg-zinc-900 border-l border-zinc-200 dark:border-zinc-800 flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-400">
                  Lịch cá nhân · Không trộn với đơn hàng
                </p>
                <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-white">
                  {editingEvent
                    ? 'Chỉnh sửa lịch sự kiện / note ngày'
                    : eventType === 'note_day'
                    ? 'Thêm Note ngày sự kiện'
                    : 'Thêm lịch Fes / Shoot cá nhân'}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeForm}
                aria-label="Đóng"
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSubmitForm(e)}
              className="flex-1 overflow-y-auto p-5 space-y-5"
            >
              {formError && (
                <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
                  {formError}
                </div>
              )}

              {/* Event Type Selector */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Loại sự kiện cá nhân
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {EVENT_TYPE_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = eventType === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => handleSelectEventTypeInForm(opt.key)}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'border-rose-600 bg-rose-50/70 dark:bg-rose-950/35 dark:border-rose-500'
                            : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Icon className={`w-4 h-4 ${opt.accent}`} />
                          {active && (
                            <CheckCircle2 className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                          )}
                        </div>
                        <p className="mt-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {EVENT_TYPE_LABELS[opt.key]}
                        </p>
                        <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-2">
                          {EVENT_TYPE_DESCRIPTIONS[opt.key]}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Core Title & Dates */}
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    {eventType === 'note_day' ? 'Tiêu đề note ngày *' : 'Tên sự kiện / Buổi shoot *'}
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      eventType === 'fes'
                        ? 'VD: Color Fiesta 14 — Ngày 1'
                        : eventType === 'shoot'
                        ? 'VD: Shoot ngoại cảnh vườn cổ tích'
                        : eventType === 'note_day'
                        ? 'VD: Mở bán vé Early Bird / Ngày nghỉ đi Fes'
                        : 'VD: Cafe off team cosplay'
                    }
                    className="w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                      Ngày sự kiện *
                    </label>
                    <input
                      type="date"
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-xs font-mono text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                      Đến ngày (nếu nhiều ngày)
                    </label>
                    <input
                      type="date"
                      value={endDate}
                      min={eventDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-xs font-mono text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                      Giờ bắt đầu (tùy chọn)
                    </label>
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-xs font-mono text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Địa điểm / Studio / Link sự kiện
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="VD: SECC Quận 7 / Phim trường L'amour"
                    className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-sm text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </div>

              {/* Cosplay-specific fields for Fes / Shoot / Meetup */}
              {eventType !== 'note_day' && (
                <div className="space-y-4 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                        Nhân vật bạn sẽ cos
                      </label>
                      <input
                        type="text"
                        maxLength={100}
                        value={characterName}
                        onChange={(e) => setCharacterName(e.target.value)}
                        placeholder="VD: Raiden Shogun"
                        className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-sm text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                        Series / Game
                      </label>
                      <input
                        type="text"
                        maxLength={100}
                        value={seriesName}
                        onChange={(e) => setSeriesName(e.target.value)}
                        placeholder="VD: Genshin Impact"
                        className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-sm text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                        Đi cùng ai / Photo / Support
                      </label>
                      <input
                        type="text"
                        maxLength={160}
                        value={companions}
                        onChange={(e) => setCompanions(e.target.value)}
                        placeholder="VD: Photo Minh Anh, Support Ngọc"
                        className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-sm text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                        Trạng thái tham gia
                      </label>
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value as EventStatus)}
                        className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-sm text-zinc-900 dark:text-zinc-100"
                      >
                        <option value="planned">Dự định đi</option>
                        <option value="confirmed">Đã chốt lịch</option>
                        <option value="done">Đã tham gia</option>
                        <option value="cancelled">Đã hủy</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                      Kế hoạch / Vai trò hôm đó
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      value={roleOrPlan}
                      onChange={(e) => setRoleOrPlan(e.target.value)}
                      placeholder="VD: Cos full set đi dạo Fes, chụp góc sân khấu lúc 14h"
                      className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-sm text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                </div>
              )}

              {/* Day Note */}
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Note ghi nhớ cho ngày sự kiện
                </label>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={dayNote}
                  onChange={(e) => setDayNote(e.target.value)}
                  placeholder="Ghi chú giờ tập trung, cổng vào, tiền vé, đồ cần mượn, lịch nghỉ không nhận đơn wig..."
                  className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-3 text-sm text-zinc-900 dark:text-zinc-100 resize-y"
                />
              </div>

              {/* Packing Checklist (for non-note events) */}
              {eventType !== 'note_day' && (
                <div className="space-y-2.5 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      Checklist đồ mang đi ({packingChecklist.length}/20)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setPackingTouched(false);
                        setPackingChecklist(
                          EVENT_PACKING_TEMPLATES[eventType].map((text, idx) => ({
                            id: generateSafeId(`pk${idx}`),
                            text,
                            done: false,
                          }))
                        );
                      }}
                      className="text-[11px] font-medium text-rose-700 dark:text-rose-400 hover:underline cursor-pointer"
                    >
                      Dùng mẫu mặc định
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    {packingChecklist.map((item, idx) => (
                      <div key={item.id} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={item.done}
                          onChange={() => {
                            setPackingTouched(true);
                            setPackingChecklist((prev) =>
                              prev.map((c, i) => (i === idx ? { ...c, done: !c.done } : c))
                            );
                          }}
                          className="w-4 h-4 rounded border-zinc-300 text-rose-600"
                        />
                        <input
                          type="text"
                          maxLength={160}
                          value={item.text}
                          onChange={(e) => {
                            setPackingTouched(true);
                            setPackingChecklist((prev) =>
                              prev.map((c, i) =>
                                i === idx ? { ...c, text: e.target.value } : c
                              )
                            );
                          }}
                          className="flex-1 min-h-[36px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 text-xs text-zinc-800 dark:text-zinc-200"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setPackingTouched(true);
                            setPackingChecklist((prev) => prev.filter((_, i) => i !== idx));
                          }}
                          aria-label="Xóa món đồ"
                          className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {packingChecklist.length < 20 && (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={160}
                        value={newPackingText}
                        onChange={(e) => setNewPackingText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (!newPackingText.trim()) return;
                            setPackingTouched(true);
                            setPackingChecklist((prev) => [
                              ...prev,
                              {
                                id: generateSafeId('pk'),
                                text: newPackingText.trim().slice(0, 160),
                                done: false,
                              },
                            ]);
                            setNewPackingText('');
                          }
                        }}
                        placeholder="Thêm món đồ cần mang..."
                        className="flex-1 min-h-[38px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-xs text-zinc-900 dark:text-zinc-100"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newPackingText.trim()) return;
                          setPackingTouched(true);
                          setPackingChecklist((prev) => [
                            ...prev,
                            {
                              id: generateSafeId('pk'),
                              text: newPackingText.trim().slice(0, 160),
                              done: false,
                            },
                          ]);
                          setNewPackingText('');
                        }}
                        className="min-h-[38px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer"
                      >
                        + Thêm
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Footer */}
              <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2.5">
                <div>
                  {editingEvent &&
                    (isOwner || editingEvent.createdBy === currentUserUid) &&
                    (confirmDeleteInModal ? (
                      <div className="inline-flex items-center gap-1.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-2.5 py-1.5">
                        <span className="text-xs font-medium text-red-700 dark:text-red-300">
                          Xóa lịch này?
                        </span>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteInModal(false)}
                          className="px-2 py-0.5 rounded-md text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 cursor-pointer"
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          disabled={deletingEventId === editingEvent.id}
                          onClick={async () => {
                            setDeletingEventId(editingEvent.id);
                            try {
                              await onDeleteEvent(editingEvent.id);
                              onToast('Đã xóa sự kiện khỏi lịch.');
                              closeForm();
                            } finally {
                              setDeletingEventId(null);
                            }
                          }}
                          className="px-2.5 py-0.5 rounded-md text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                        >
                          {deletingEventId === editingEvent.id ? '...' : 'Xóa ngay'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteInModal(true)}
                        className="min-h-[42px] px-3 rounded-xl text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Xóa lịch này</span>
                      </button>
                    ))}
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={closeForm}
                    className="min-h-[42px] px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={savingForm}
                    className="min-h-[42px] px-5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>
                      {savingForm
                        ? 'Đang lưu...'
                        : editingEvent
                        ? 'Lưu thay đổi'
                        : 'Lưu vào Lịch cá nhân'}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
